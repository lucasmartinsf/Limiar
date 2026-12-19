'use strict'

// Caixa da NÚCLEO.BENCH.01: limites por chamada, por candidato e por rodada, com diário em disco. Cada reserva é
// gravada antes do envio e cada liquidação depois do recibo. Reabrir a mesma pasta refaz o estado pelo diário:
// operação já registrada nunca é reenviada, e reserva sem liquidação vira ausência de recibo, que bloqueia. Não há
// retry, fallback, aumento de limite nem gasto automático. Valores em picodólares inteiros.
//
// BENCH.01.1 e BENCH.01.2 (aprovadas pelo mantenedor em 19/12/2026, 00:24 e 01:16 UTC): falha operacional sem recibo,
// já classificada pelo executor (tempo esgotado comprovado, HTTP 429 explícito ou HTTP 5xx com erro estruturado e sem
// uso), suspende só o candidato. A reserva inteira fica comprometida, à parte do gasto confirmado, e o candidato não
// recebe nova reserva na rodada. Qualquer outra ausência de recibo, custo acima da reserva e três falhas operacionais
// seguidas, de qualquer tipo (provável falha sistêmica), seguem bloqueando a rodada inteira.
const fs = require('node:fs')
const path = require('node:path')
const { exigir } = require('../nucleo/integridade')

const escala = 1e12
const pico = usd => Math.ceil(usd * escala)
const usd = n => n / escala
const limitesNomes = ['porChamada', 'porCandidato', 'porRodada']
// Status de liquidação sem recibo que a caixa aceita como falha operacional do candidato, e a situação gravada.
const operacionais = { TIMEOUT: 'tempo_esgotado', RATE_LIMIT: 'limite_taxa', PROVIDER_5XX: 'erro_provedor' }
// Tantas falhas operacionais seguidas, de candidatos e tipos quaisquer, apontam para rede ou provedor, não para o
// modelo: bloqueiam a rodada.
const falhasSeguidasMaximo = 3

class Caixa {
  #pasta
  #diario
  #trava
  #limites
  #aberta = false
  #ativa = null
  #bloqueio = null
  #reservas = new Map()
  #liquidadas = new Map()
  #candidatos = new Map()
  #suspensos = new Map()
  #seguidos = 0
  #importacao = null

  // Nenhum limite é presumido: os três são obrigatórios, positivos e fixos para a pasta inteira.
  constructor(pasta, limites) {
    exigir(typeof pasta === 'string' && pasta.trim(), 'Informe a pasta da caixa')
    exigir(limites && limitesNomes.every(k => Number.isFinite(limites[k]) && limites[k] > 0) &&
      Object.keys(limites).length === limitesNomes.length, 'Limites por chamada, candidato e rodada obrigatórios')
    this.#pasta = path.resolve(pasta)
    this.#diario = path.join(this.#pasta, 'diario.jsonl')
    this.#trava = path.join(this.#pasta, 'trava')
    this.#limites = Object.fromEntries(limitesNomes.map(k => [k, Math.floor(limites[k] * escala)]))
  }

  // A trava impede dois processos na mesma pasta. Trava órfã, de um processo encerrado à força, é removida por uma
  // pessoa depois de conferir o diário.
  abrir() {
    exigir(!this.#aberta, 'Caixa já aberta')
    fs.mkdirSync(this.#pasta, { recursive: true })
    try {
      fs.writeFileSync(this.#trava, String(process.pid), { flag: 'wx' })
    } catch {
      throw new Error('Execução concorrente ou trava órfã nesta pasta')
    }
    this.#aberta = true
    try {
      const linhas = fs.existsSync(this.#diario)
        ? fs.readFileSync(this.#diario, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
      const abertura = linhas.find(l => l.tipo === 'abertura')
      if (abertura) {
        exigir(limitesNomes.every(k => abertura.limites[k] === this.#limites[k]),
          'Limites diferentes dos registrados nesta pasta: nova autorização exige nova pasta')
      } else this.#gravar({ tipo: 'abertura', limites: this.#limites })
      for (const l of linhas) this.#aplicar(l)
      for (const [operacao, r] of this.#reservas) {
        if (this.#liquidadas.has(operacao)) continue
        // Interrompida entre envio e recibo: a cobrança é desconhecida. A reserva fica retida e nada é reenviado.
        this.#registrar({ tipo: 'liquidacao', operacao, candidato: r.candidato, status: 'INTERROMPIDA', custo: null })
      }
      if (linhas.length) this.#gravar({ tipo: 'retomada', bloqueio: this.#bloqueio })
    } catch (erro) {
      this.fechar()
      throw erro
    }
    return this
  }

  fechar() {
    if (!this.#aberta) return
    this.#aberta = false
    fs.rmSync(this.#trava, { force: true })
  }

  #gravar(evento) {
    fs.appendFileSync(this.#diario, JSON.stringify({ em: new Date().toISOString(), ...evento }) + '\n')
  }

  #registrar(evento) {
    this.#gravar(evento)
    this.#aplicar(evento)
  }

  #conta(candidato) {
    if (!this.#candidatos.has(candidato)) {
      this.#candidatos.set(candidato, { confirmado: 0, retido: 0, semRecibo: 0, chamadas: 0 })
    }
    return this.#candidatos.get(candidato)
  }

  // O mesmo cálculo na execução e na releitura do diário.
  #aplicar(e) {
    if (e.tipo === 'importacao') {
      exigir(!this.#importacao && !this.#reservas.size, 'Diário incoerente')
      this.#importacao = { origem: e.origem, hash: e.hash }
      return
    }
    if (e.tipo === 'reserva') {
      this.#reservas.set(e.operacao, { candidato: e.candidato, reserva: e.reserva })
      const conta = this.#conta(e.candidato)
      conta.retido += e.reserva
      conta.chamadas++
      return
    }
    if (e.tipo !== 'liquidacao') return
    const r = this.#reservas.get(e.operacao)
    exigir(r && !this.#liquidadas.has(e.operacao), 'Diário incoerente')
    const conta = this.#conta(r.candidato)
    const valor = Number.isFinite(e.custo) && e.custo >= 0 ? pico(e.custo) : null
    let situacao = 'confirmada'
    if (valor === null && Object.hasOwn(operacionais, e.status)) {
      // A reserva segue inteira em `retido` e é contada também em `semRecibo`, separada do confirmado.
      situacao = operacionais[e.status]
      conta.semRecibo += r.reserva
      this.#suspensos.set(r.candidato, { operacao: e.operacao, falha: situacao })
      if (++this.#seguidos >= falhasSeguidasMaximo) {
        this.#bloqueio ??= 'Falha operacional em ' + this.#seguidos +
          ' chamadas seguidas (provável falha sistêmica) até ' + e.operacao
      }
    } else if (valor === null) {
      situacao = 'sem_recibo'
      this.#bloqueio ??= 'Ausência de recibo em ' + e.operacao
    } else if (valor > r.reserva) {
      situacao = 'excesso'
      conta.retido += valor - r.reserva
      this.#bloqueio ??= 'Custo acima da reserva em ' + e.operacao
    } else {
      conta.retido -= r.reserva
      conta.confirmado += valor
    }
    if (!Object.values(operacionais).includes(situacao)) this.#seguidos = 0
    this.#liquidadas.set(e.operacao, situacao)
  }

  // Leva para uma pasta nova o diário de uma rodada anterior da mesma fase e do mesmo plano: as reservas e liquidações
  // entram como importadas e contam nos mesmos limites, sem novo envio. Só numa caixa recém-aberta e uma vez.
  // `falhas` lista as operações sem recibo que o executor classificou na origem como falha operacional, com o status
  // (TIMEOUT, RATE_LIMIT ou PROVIDER_5XX) e a evidência; a liquidação delas é registrada com esse status, e o original
  // ao lado. Tudo o mais é copiado como está.
  importar(linhas, { origem, hash, falhas = {} }) {
    exigir(this.#aberta && !this.#ativa, 'Caixa fechada')
    exigir(!this.#importacao && !this.#reservas.size, 'Importação só numa caixa nova e uma vez')
    exigir(typeof origem === 'string' && /^[a-f0-9]{64}$/.test(hash ?? ''), 'Origem da importação incompleta')
    const abertura = linhas.find(l => l.tipo === 'abertura')
    exigir(abertura && limitesNomes.every(k => abertura.limites[k] === this.#limites[k]),
      'Limites da origem diferentes dos desta pasta')
    this.#registrar({ tipo: 'importacao', origem, hash })
    for (const l of linhas) {
      // Uma origem que já era continuação traz a própria importação: os eventos dela vêm logo depois, como estão.
      if (['abertura', 'retomada', 'importacao'].includes(l.tipo)) continue
      exigir(['reserva', 'liquidacao'].includes(l.tipo), 'Evento desconhecido no diário de origem')
      const { em, ...evento } = l
      const falha = l.tipo === 'liquidacao' ? falhas[l.operacao] : undefined
      if (falha) {
        exigir(l.custo === null && Object.hasOwn(operacionais, falha.status),
          'Falha operacional incoerente na origem: ' + l.operacao)
        this.#registrar({ ...evento, status: falha.status, importado: em, statusOriginal: l.status,
          evidencia: falha.evidencia })
      } else this.#registrar({ ...evento, importado: em })
    }
    exigir(!this.#bloqueio, 'Diário de origem bloqueado: ' + this.#bloqueio)
    return this.resumo()
  }

  importacao() {
    return this.#importacao
  }

  #comprometido(candidato) {
    const somar = lista => lista.reduce((n, c) => n + c.confirmado + c.retido, 0)
    return candidato === undefined ? somar([...this.#candidatos.values()]) : somar([this.#conta(candidato)])
  }

  registrada(operacao) {
    return this.#reservas.has(operacao)
  }

  // Recusa sem efeito colateral. A mensagem começa com "Orçamento" para o intérprete classificar a recusa.
  reservar(operacao, candidato, reservaUsd) {
    exigir(this.#aberta, 'Caixa fechada')
    const reserva = pico(reservaUsd)
    const recusa = this.#bloqueio ? 'bloqueio'
      : this.#ativa ? 'pendente'
        : this.#reservas.has(operacao) ? 'duplicada'
          : this.#suspensos.has(candidato) ? 'suspenso'
          : !Number.isSafeInteger(reserva) || reserva <= 0 ? 'reserva'
            : reserva > this.#limites.porChamada ? 'chamada'
              : this.#comprometido() + reserva > this.#limites.porRodada ? 'rodada'
                : this.#comprometido(candidato) + reserva > this.#limites.porCandidato ? 'candidato' : null
    if (recusa) return { ok: false, recusa, bloqueio: this.#bloqueio }
    this.#registrar({ tipo: 'reserva', operacao, candidato, reserva })
    this.#ativa = operacao
    return { ok: true }
  }

  liquidar(operacao, { status, custo }) {
    exigir(this.#ativa === operacao, 'Liquidação sem reserva ativa')
    this.#ativa = null
    this.#registrar({ tipo: 'liquidacao', operacao, status, custo: Number.isFinite(custo) ? custo : null })
    return { situacao: this.#liquidadas.get(operacao), ...this.resumo() }
  }

  // Candidatos sem nova reserva nesta rodada por falha operacional, com a operação e a falha que os suspenderam.
  suspensos() {
    return Object.fromEntries(this.#suspensos)
  }

  // `retido` inclui as reservas sem recibo; `semRecibo` mostra só elas, separadas do gasto `confirmado`.
  resumo() {
    const porCandidato = Object.fromEntries([...this.#candidatos].map(([id, c]) =>
      [id, { confirmado: usd(c.confirmado), retido: usd(c.retido), semRecibo: usd(c.semRecibo), chamadas: c.chamadas }]))
    const somar = k => usd([...this.#candidatos.values()].reduce((n, c) => n + c[k], 0))
    return { limites: Object.fromEntries(limitesNomes.map(k => [k, usd(this.#limites[k])])),
      comprometido: usd(this.#comprometido()), confirmado: somar('confirmado'), semRecibo: somar('semRecibo'),
      bloqueio: this.#bloqueio, suspensos: this.suspensos(), importacao: this.#importacao, porCandidato,
      liquidacoes: Object.fromEntries(this.#liquidadas) }
  }
}

module.exports = { Caixa, escala, pico, usd, operacionais, falhasSeguidasMaximo }
