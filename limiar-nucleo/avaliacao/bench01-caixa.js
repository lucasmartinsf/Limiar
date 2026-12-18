'use strict'

// Caixa da NÚCLEO.BENCH.01: limites por chamada, por candidato e por rodada, com diário em disco. Cada reserva é
// gravada antes do envio e cada liquidação depois do recibo. Reabrir a mesma pasta refaz o estado pelo diário:
// operação já registrada nunca é reenviada, e reserva sem liquidação vira ausência de recibo, que bloqueia. Não há
// retry, fallback, aumento de limite nem gasto automático. Valores em picodólares inteiros.
const fs = require('node:fs')
const path = require('node:path')
const { exigir } = require('../nucleo/integridade')

const escala = 1e12
const pico = usd => Math.ceil(usd * escala)
const usd = n => n / escala
const limitesNomes = ['porChamada', 'porCandidato', 'porRodada']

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
    if (!this.#candidatos.has(candidato)) this.#candidatos.set(candidato, { confirmado: 0, retido: 0, chamadas: 0 })
    return this.#candidatos.get(candidato)
  }

  // O mesmo cálculo na execução e na releitura do diário.
  #aplicar(e) {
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
    if (valor === null) {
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
    this.#liquidadas.set(e.operacao, situacao)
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

  resumo() {
    const porCandidato = Object.fromEntries([...this.#candidatos].map(([id, c]) =>
      [id, { confirmado: usd(c.confirmado), retido: usd(c.retido), chamadas: c.chamadas }]))
    return { limites: Object.fromEntries(limitesNomes.map(k => [k, usd(this.#limites[k])])),
      comprometido: usd(this.#comprometido()), bloqueio: this.#bloqueio, porCandidato,
      liquidacoes: Object.fromEntries(this.#liquidadas) }
  }
}

module.exports = { Caixa, escala, pico, usd }
