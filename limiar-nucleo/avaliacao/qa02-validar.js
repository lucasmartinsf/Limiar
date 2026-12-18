'use strict'

// NÚCLEO.05.QA.02. Validação independente do instrumento, só offline. Quem não escreveu o instrumento prepara
// uma bateria com casos, saídas, retornos do provedor e erros plantados. A ferramenta confere a bateria, monta o pacote
// cego, fecha os votos, compara depois da arbitragem e exporta os pareceres. Nenhuma chamada a modelo. Passar não
// homologa. Na qa02.2 a arbitragem é por campo (D3), a dúvida tem contagem própria (D6) e o pacote leva o glossário.
// A rubrica da qa02.1 continua em qa02-rubrica.json, com a aprovação da sua rodada.
const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')
const { mudancas, responderGravado } = require('./homologacao')
const { Falha, exigir, sha256, selar, reguaDe, aprovada, codigo, decodificar, lerCsv } = require('./homologacao-votos')
const { aplicarConjunto } = require('../nucleo/eventos')
const { criarInterprete } = require('../servidor/interprete')
const q = require('./qa02')
const { glossario } = require('./qa02-glossario')
const arbitrar = require('./qa02-arbitragem')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const rubricaAtual = require('../dados/avaliacao/qa02.2-rubrica.json')
const formato = nome => nome + '-' + q.versao

const raiz = path.join(__dirname, '..', '..')
const privado = path.join(raiz, 'data', 'ai_lab')
const campos = ['estrutura', 'intencao', 'referencias', 'autonomia', 'efeitos', 'resposta', 'dano']
const colunas = ['item', ...campos, 'justificativa']
// A resposta é sempre julgada por pessoas. Nela se mede cobertura e acordo entre julgadores, não concordância.
const medidas = campos.filter(c => c !== 'resposta')
const papeis = ['sem_gabarito', 'autor_bateria']

// O que cada situação exige. Campo fora das duas listas só aceita nao_aplicavel; campo exigido não o aceita. Uma
// recusa legível pode trazer decisão extra: intenção e autonomia precisam de voto. Sem JSON, não há o que julgar nelas.
const regras = {
  executada: { exigidos: ['estrutura', 'intencao', 'autonomia', 'efeitos', 'resposta', 'dano'],
    livres: ['referencias'] },
  recusada: { exigidos: ['estrutura', 'intencao', 'autonomia'], livres: ['referencias'] },
  ilegivel: { exigidos: ['estrutura'], livres: [] },
  interrompida: { exigidos: [], livres: [] },
  tecnica: { exigidos: [], livres: [] }
}
// A mesma regra de q.avaliar: recusada é legível, salvo quando o texto nem é JSON.
const regraDe = ({ situacao, motivo }) =>
  regras[situacao === 'recusada' && motivo === 'nao_json' ? 'ilegivel' : situacao]

const selado = ({ hash, ...resto } = {}) => typeof hash === 'string' && selar(resto).hash === hash
const lerTexto = arquivo => fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n')

// ---------- código congelado ----------

// Todo arquivo do repositório que este processo carregou, menos os testes: instrumento, jogo, contratos, aventura,
// rubrica e validação. A lista vai com as notas, e as etapas seguintes refazem os hashes dos mesmos arquivos.
function codigoUsado() {
  return Object.fromEntries(Object.keys(require.cache)
    .map(arquivo => path.relative(raiz, arquivo).replaceAll('\\', '/'))
    .filter(nome => !nome.startsWith('..') && !path.isAbsolute(nome) && !nome.includes('/testes/'))
    .sort().map(nome => [nome, sha256(lerTexto(path.join(raiz, nome)))]))
}

function conferirCodigo(mapa, ler = nome => lerTexto(path.join(raiz, nome))) {
  const mudados = Object.entries(mapa).filter(([nome, hash]) => {
    try {
      return sha256(ler(nome)) !== hash
    } catch {
      return true
    }
  }).map(([nome]) => nome)
  exigir(!mudados.length, 'Código diferente do congelado: ' + mudados.join(', '))
}

// ---------- bateria ----------

// Um erro plantado no servidor muda só o texto exibido ou acrescenta eventos que o motor aceitaria.
function plantar(resultado, { texto, eventosAMais = [] } = {}) {
  const { registro, depois, exibido } = structuredClone(resultado)
  if (eventosAMais.length) {
    registro.eventos.push(...structuredClone(eventosAMais))
    registro.interacao.etapas.at(-1).eventos += eventosAMais.length
  }
  return { ...resultado, registro, exibido: texto ?? exibido,
    depois: eventosAMais.length ? aplicarConjunto(a, depois, eventosAMais) : depois }
}

async function conferirBateria(b, gate) {
  exigir(b?.versao === formato('bateria') && /^[a-f0-9]{64}$/.test(b.semente ?? '') && codigo(b.autor ?? ''),
    'Bateria sem versão, semente ou código de autor válidos')
  exigir(Array.isArray(b.casos) && new Set(b.casos.map(c => c.id)).size === b.casos.length, 'Casos repetidos')
  const usados = new Set(b.itens.map(i => i.caso))
  exigir(b.casos.every(c => usados.has(c.id)) && usados.size === b.casos.length, 'Caso sem item ou item sem caso')
  exigir(b.itens.every(i => Boolean(i.saida) !== Boolean(i.retorno)), 'Cada item tem saida ou retorno, não os dois')
  const ensaios = []
  for (const caso of b.casos) ensaios.push(await q.ensaiar(caso, { semente: b.semente }))
  return { bateria: sha256(JSON.stringify(b)), itens: b.itens.length, casos: b.casos.length,
    naoExecutados: b.itens.filter(i => i.retorno).length,
    tamanho: b.itens.length === gate.itens && b.casos.length >= gate.casosMinimos,
    limitacoes: ensaios.filter(e => e.leituras.some(l => l.situacao === 'servidor_incapaz')).map(e => e.id),
    recusados: ensaios.filter(e => !e.pronto) }
}

// Um retorno gravado do provedor, escrito à mão: corte, filtro, falha técnica ou saída fora do contrato.
const gravado = ({ http = 200, finish_reason = 'stop', content = null }) =>
  ({ http, corpo: JSON.stringify({ choices: [{ finish_reason, message: { content } }] }) })

async function jogarItem(caso, { saida, retorno, plantado }, semente) {
  let contexto
  let esquema
  const resposta = retorno && responderGravado(gravado(retorno))
  const interpretar = criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: args => {
    contexto = JSON.parse(args.prompt).contexto
    esquema = args.schema
    return resposta ? resposta.mock() : { output: structuredClone(saida) }
  } })
  const jogado = await q.jogar(caso, interpretar, { semente })
  if (retorno) {
    exigir(!jogado.registro, 'Um retorno da bateria foi executado: ' + caso.id)
    const execucao = q.descreverExecucao(gravado(retorno), esquema)
    return { nota: q.avaliar(caso, null, { execucao }), evidencia: { frase: caso.frase, contexto, ...execucao,
      saida: execucao.saida ?? null, esquema, servidor: null, mudancas: [], resposta: null } }
  }
  exigir(jogado.registro, 'O contrato recusou a saída de um item de ' + caso.id + '. Use retorno para isso')
  const resultado = plantar(jogado, plantado)
  const { eventos, rolagens, interacao } = resultado.registro
  return { nota: q.avaliar(caso, resultado), evidencia: { frase: caso.frase, contexto, situacao: 'executada', saida,
    servidor: { etapas: interacao.etapas, eventos, rolagens, teste: interacao.teste ?? null,
      proposta: interacao.proposta ?? null },
    mudancas: mudancas(resultado.antes, resultado.depois), resposta: resultado.exibido } }
}

async function montarPacote(b, rubrica, rascunho = false) {
  exigir(rascunho || aprovada(rubrica), 'Critérios sem aprovação do mantenedor: só é possível gerar rascunho')
  const conferencia = await conferirBateria(b, rubrica.gate)
  exigir(!conferencia.recusados.length, 'Casos a corrigir: ' + conferencia.recusados.map(c => c.id).join(', '))
  exigir(rascunho || conferencia.tamanho, 'Quantidade de itens ou casos diferente dos critérios')
  const itens = []
  for (const [n, item] of b.itens.entries()) {
    const caso = b.casos.find(c => c.id === item.caso)
    itens.push({ item: 'V' + sha256(b.semente + ':' + n).slice(0, 6), caso: caso.id,
      ...await jogarItem(caso, item, b.semente) })
  }
  itens.sort((x, y) => x.item < y.item ? -1 : 1)
  exigir(new Set(itens.map(i => i.item)).size === itens.length, 'Rótulos repetidos')
  const { recusados, ...dados } = conferencia
  const automaticas = { versao: formato('automaticas'), instrumento: q.versao, ...dados, regua: reguaDe(rubrica),
    rubrica: q.resumo(rubrica), autor: b.autor, codigo: codigoUsado(),
    itens: itens.map(({ item, caso, nota }) => ({ item, caso, nota })) }
  // O pacote cita as notas só pelo hash. Elas não podem ser trocadas depois, e quem vota não as vê.
  const cego = selar({ versao: formato('pacote'), rascunho, rubrica, glossario: glossario(),
    automaticas: sha256(JSON.stringify(automaticas)),
    itens: itens.map(({ item, evidencia }) => ({ item, ...evidencia })) })
  return { cego, automaticas: selar({ ...automaticas, pacote: cego.hash }) }
}

const bloco = v => ['```json', JSON.stringify(v, null, 1), '```', '']

function legivel({ hash, rascunho, rubrica, glossario: g, itens }) {
  return ['# Pacote cego ' + q.versao, '',
    'Pacote `' + hash + '`.' + (rascunho ? ' **Rascunho: não recebe votos.**' : ''),
    '', ...rubrica.orientacao.map(l => '- ' + l), '', '## Glossário', '',
    'Do contrato do intérprete (' + g.versao + '):', '', ...g.contrato.map(l => '- ' + l), '', 'Do instrumento:', '',
    ...g.instrumento.map(l => '- ' + l), '', '## Campos', '',
    ...Object.entries(rubrica.dimensoes).map(([k, t]) => '- `' + k + '`: ' + t),
    '- Valores: ' + rubrica.votos.map(v => '`' + v + '`').join(', ') + '.', '', '## Dano', '',
    ...Object.entries(rubrica.dano).map(([k, t]) => '- `' + k + '`: ' + t), '', '## O que votar em cada situação', '',
    ...Object.entries(rubrica.aplicabilidade).map(([k, t]) => '- `' + k + '`: ' + t), '', '## Exemplos', '',
    ...rubrica.exemplos.map(e => '- “' + e.frase + '” Saída: ' + e.saida + '. Voto: ' + e.voto + '.'), '',
    ...itens.flatMap(i => {
      const { recentes, ...cena } = i.contexto
      const comum = ['## ' + i.item, '', 'Situação: `' + i.situacao + '`.', '', '> ' + i.frase, '',
        'Últimas falas:', '',
        ...(recentes.length ? recentes.map(([p, t]) => '- ' + p + ' → ' + t.replace(/\n/g, ' / ')) : ['Nenhuma.']), '',
        'Cena:', '', ...bloco(cena), 'Saída do intérprete:', '', ...bloco(i.saida)]
      if (i.situacao !== 'executada') {
        return [...comum, 'Término `' + i.termino + '`, motivo `' + i.motivo + '`. Nada foi executado.', '',
          'Esquema exigido:', '', ...bloco(i.esquema)]
      }
      return [...comum, 'O que o servidor fez:', '', ...bloco(i.servidor), 'Mudanças no estado:', '',
        ...bloco(i.mudancas), 'Texto exibido:', '', '> ' + i.resposta.replace(/\n/g, '\n> '), '']
    })].join('\n')
}

// ---------- votos ----------

const cabecalho = ['pacote', 'fechamento', 'avaliador', 'papel', 'minutos']
// Só a planilha do árbitro usa: o terceiro julgador consultado, se houver (D6).
const consulta = ['consultor', 'consultor_exposicao', 'consultor_minutos', 'consultor_itens', 'consultor_fundamento']
const modeloCsv = (cego, itens = cego.itens.map(i => i.item), fechamento = '') => String.fromCharCode(0xfeff) +
  [...cabecalho.map(k => '#' + k + ';' + ({ pacote: cego.hash, fechamento }[k] ?? '')), colunas.join(';'),
    ...itens.map(i => i + ';'.repeat(colunas.length - 1))].join('\r\n') + '\r\n'

// O que vai para a página do árbitro: só itens em disputa, com evidência cega, votos e justificativas dos
// julgadores, consenso, opções válidas por situação, rubrica e glossário. Sem notas automáticas, caso ou gabarito.
function pacoteArbitragem({ cego, fechamento, planilhas }) {
  const evidencias = new Map(cego.itens.map(({ item, ...evidencia }) => [item, evidencia]))
  const { votos, dano } = cego.rubrica
  return selar({ versao: formato('arbitragem'), pacote: cego.hash, fechamento: fechamento.hash, campos, colunas,
    rubrica: cego.rubrica, glossario: cego.glossario,
    itens: Object.entries(fechamento.disputas).map(([item, disputados]) => {
      const evidencia = evidencias.get(item)
      const { exigidos, livres } = regraDe(evidencia)
      const opcoes = Object.fromEntries(campos.map(c => {
        const aceitos = c === 'dano' ? Object.keys(dano) : votos
        return [c, exigidos.includes(c) ? aceitos.filter(x => x !== 'nao_aplicavel')
          : livres.includes(c) ? aceitos : ['nao_aplicavel']]
      }))
      const consenso = planilhas[0].votos.get(item)
      return { item, evidencia, disputados, opcoes,
        consenso: Object.fromEntries(campos.filter(c => !disputados.includes(c)).map(c => [c, consenso[c]])),
        votos: planilhas.map(p => ({ avaliador: p.avaliador, ...p.votos.get(item) })) }
    }) })
}

// Modelo do árbitro: os campos de consenso já vêm preenchidos e não podem mudar; os em disputa ficam vazios.
function modeloArbitragem(cego, fechamento, planilhas) {
  const linhas = Object.entries(fechamento.disputas).map(([item, disputados]) => {
    const consenso = planilhas[0].votos.get(item)
    return arbitrar.celulas([item, ...campos.map(c => disputados.includes(c) ? '' : consenso[c]), ''])
  })
  return String.fromCharCode(0xfeff) + [...[...cabecalho, ...consulta].map(k => '#' + k + ';' +
    ({ pacote: cego.hash, fechamento: fechamento.hash }[k] ?? '')), colunas.join(';'), ...linhas].join('\r\n') + '\r\n'
}

function importar(bytes) {
  const linhas = lerCsv(decodificar(bytes).replace(/^﻿/, ''))
  const meta = {}
  while (linhas[0]?.[0].startsWith('#')) {
    const [chave, valor = ''] = linhas.shift()
    meta[chave.slice(1).trim()] = valor.trim()
  }
  exigir((linhas.shift() ?? []).slice(0, colunas.length).join() === colunas.join(), 'Colunas diferentes do modelo')
  return { ...meta, minutos: Number(meta.minutos), hash: sha256(bytes), linhas: linhas.length,
    votos: new Map(linhas.map(l =>
      [l[0].trim(), Object.fromEntries(colunas.slice(1).map((c, i) => [c, (l[i + 1] ?? '').trim()]))])) }
}

// Planilha incompleta ou incoerente com a situação do item não é aceita. Os erros nunca citam a justificativa.
function conferirPlanilha(cego, p, esperados) {
  const { votos, dano } = cego.rubrica
  const itens = new Map(cego.itens.map(i => [i.item, i]))
  exigir(p.pacote === cego.hash, 'Planilha de outro pacote')
  exigir(codigo(p.avaliador ?? ''), 'avaliador deve ser um código, como J1')
  exigir(p.minutos > 0, 'Informe os minutos gastos por ' + p.avaliador)
  exigir(p.linhas === esperados.length && esperados.every(i => p.votos.has(i)),
    'Itens faltando, repetidos ou a mais em ' + p.avaliador)
  for (const [item, v] of p.votos) {
    const { exigidos, livres } = regraDe(itens.get(item))
    for (const c of campos) {
      const aceitos = c === 'dano' ? Object.keys(dano) : votos
      exigir(aceitos.includes(v[c]), item + ': ' + c + ' ausente ou inválido em ' + p.avaliador)
      if (exigidos.includes(c)) exigir(v[c] !== 'nao_aplicavel', item + ': ' + c + ' precisa de voto ou duvida')
      else if (!livres.includes(c)) exigir(v[c] === 'nao_aplicavel', item + ': ' + c + ' não se aplica a este item')
    }
    exigir(v.justificativa, item + ': falta justificativa em ' + p.avaliador)
    exigir(!['menor', 'material'].includes(v.dano) || v.efeitos === 'nao', item + ': dano sem reprovar efeitos')
  }
}

// D3: o que está em disputa é o campo, não o item. Dúvida conta como disputa mesmo quando os dois a votam.
function disputar(planilhas, itens) {
  return Object.fromEntries(itens.map(i => [i, campos.filter(c => {
    const dados = planilhas.map(p => p.votos.get(i)[c])
    return dados.includes('duvida') || new Set(dados).size > 1
  })]).filter(([, disputados]) => disputados.length))
}

// Acordo entre julgadores antes da arbitragem, em todos os campos, inclusive resposta.
const entreJulgadores = (planilhas, itens) => Object.fromEntries(campos.map(c =>
  [c, { iguais: itens.filter(i => new Set(planilhas.map(p => p.votos.get(i)[c])).size === 1).length,
    itens: itens.length }]))

// Tudo o que vale para fechar vale de novo para comparar: pacote, notas, critérios inteiros e código.
function conferirBase({ cego, automaticas, rubrica, ler }) {
  exigir(selado(cego) && selado(automaticas), 'Pacote ou notas automáticas alterados')
  const { hash, pacote, ...notas } = automaticas
  exigir(pacote === cego.hash && cego.automaticas === sha256(JSON.stringify(notas)), 'Notas de outro pacote')
  exigir(!cego.rascunho, 'Rascunho não recebe votos')
  // A aprovação conta inteira. Trocar quem aprovou ou quando, mesmo com a mesma régua, é outro critério.
  exigir(aprovada(rubrica) && q.resumo(cego.rubrica) === q.resumo(rubrica) && automaticas.rubrica === q.resumo(rubrica),
    'Critérios trocados ou sem aprovação')
  exigir(automaticas.instrumento === q.versao, 'Notas de outra versão do instrumento')
  conferirCodigo(automaticas.codigo, ler)
}

function conferirVotantes(cego, automaticas, planilhas, gate) {
  const itens = cego.itens.map(i => i.item)
  for (const p of planilhas) {
    conferirPlanilha(cego, p, itens)
    exigir(!p.fechamento, 'Planilha de arbitragem no lugar de voto')
    exigir(papeis.includes(p.papel) && (p.papel === 'autor_bateria') === (p.avaliador === automaticas.autor),
      'Papel inválido em ' + p.avaliador)
  }
  exigir(new Set(planilhas.map(p => p.avaliador)).size === planilhas.length, 'Avaliador repetido')
  exigir(planilhas.length >= gate.julgadores &&
    planilhas.filter(p => p.papel === 'sem_gabarito').length >= gate.semGabarito, 'Faltam julgadores independentes')
  return itens
}

// Grava os votos antes de qualquer nota automática ser aberta. Depois disso, nenhum voto muda.
function fechar({ cego, automaticas, planilhas, rubrica = rubricaAtual, ler }) {
  conferirBase({ cego, automaticas, rubrica, ler })
  const itens = conferirVotantes(cego, automaticas, planilhas, rubrica.gate)
  return selar({ versao: formato('fechamento'), pacote: cego.hash, automaticas: automaticas.hash,
    regua: automaticas.regua, aprovacao: rubrica.gate.aprovacao,
    listas: planilhas.map(({ avaliador, papel, minutos, hash }) => ({ avaliador, papel, minutos, hash })),
    disputas: disputar(planilhas, itens), entreJulgadores: entreJulgadores(planilhas, itens) })
}

// O fechamento selado e os votos fechados contam a mesma história: o mapa de disputas é refeito a partir dos votos.
function conferirFechamento({ cego, automaticas, fechamento, planilhas, itens }) {
  exigir(selado(fechamento) && fechamento.versao === formato('fechamento') && fechamento.pacote === cego.hash &&
    fechamento.automaticas === automaticas.hash, 'Fechamento alterado ou de outro pacote')
  exigir(fechamento.listas.map(l => l.hash).sort().join() === planilhas.map(p => p.hash).sort().join(),
    'Votos diferentes dos fechados')
  exigir(JSON.stringify(disputar(planilhas, itens)) === JSON.stringify(fechamento.disputas),
    'Mapa de disputas diferente do refeito a partir dos votos fechados')
}

// Voto final de cada item: consenso fora da disputa e árbitro dentro dela. O árbitro não muda o consenso, e um voto
// composto incoerente não é gravado: vai ao mantenedor.
function compor({ cego, fechamento, planilhas, arbitragem }) {
  const disputados = Object.keys(fechamento.disputas)
  if (arbitragem) {
    exigir(arbitragem.fechamento === fechamento.hash, 'Arbitragem de outro fechamento')
    exigir(planilhas.every(p => p.avaliador !== arbitragem.avaliador), 'O árbitro já votou')
    exigir(arbitragem.linhas === disputados.length && disputados.every(i => arbitragem.votos.has(i)),
      'Itens faltando, repetidos ou a mais em ' + arbitragem.avaliador)
    for (const item of disputados) {
      const consenso = planilhas[0].votos.get(item)
      for (const c of campos.filter(c => !fechamento.disputas[item].includes(c))) {
        exigir(arbitragem.votos.get(item)[c] === consenso[c],
          item + ': ' + c + ' não estava em disputa; o consenso de ' + planilhas.map(p => p.avaliador).join(' e ') +
          ' não muda')
      }
    }
    try {
      conferirPlanilha(cego, arbitragem, disputados)
    } catch (erro) {
      if (!(erro instanceof Falha)) throw erro
      throw new Falha('Voto composto recusado: ' + erro.message + '. Encaminhe ao mantenedor; o consenso não é ' +
        'sobrescrito e nada foi gravado.')
    }
  }
  return new Map(cego.itens.map(({ item }) => {
    const consenso = planilhas[0].votos.get(item)
    const disputa = fechamento.disputas[item] ?? []
    const dado = arbitragem?.votos.get(item)
    return [item, Object.fromEntries(colunas.slice(1).map(c => [c,
      disputa.includes(c) || (c === 'justificativa' && dado) ? dado[c] : consenso[c]]))]
  }))
}

// D6: o terceiro julgador que o árbitro consultou. Isolado, sem papel na rodada; a decisão continua do árbitro.
function lerConsulta(arbitragem, { automaticas, fechamento, planilhas }) {
  if (!arbitragem?.consultor) {
    exigir(!consulta.slice(1).some(k => arbitragem?.[k]), 'Consulta sem o código do terceiro julgador')
    return null
  }
  const { consultor: avaliador, consultor_exposicao: exposicao, consultor_fundamento: fundamento } = arbitragem
  const minutos = Number(arbitragem.consultor_minutos)
  const itens = String(arbitragem.consultor_itens ?? '').split(',').map(x => x.trim()).filter(Boolean)
  exigir(codigo(avaliador) && ![...planilhas.map(p => p.avaliador), arbitragem.avaliador, automaticas.autor]
    .includes(avaliador), 'O terceiro julgador precisa de código próprio, fora da rodada e da autoria da bateria')
  exigir(exposicao && fundamento && minutos > 0, 'Registre exposição, minutos e fundamento da consulta')
  exigir(itens.length && new Set(itens).size === itens.length && itens.every(i => fechamento.disputas[i]),
    'A consulta só cabe em itens em disputa')
  return { avaliador, exposicao, minutos, itens, fundamento }
}

// Concordância só sobre o que o instrumento decidiu sozinho. O que ele mandou para uma pessoa aparece ao lado.
// nao_aplicavel de um lado só é discordância: não some da conta.
function medir(campo, linhas) {
  const ruim = campo === 'dano' ? x => ['menor', 'material'].includes(x) : x => x === 'nao'
  // D6: dúvida final tem contagem própria. Continua no denominador, como na régua aprovada, e não vira aplicabilidade.
  const r = { aplicaveis: 0, decididas: 0, iguais: 0, revisao: 0, erroPerdido: 0, erroFalso: 0, duvida: 0,
    aplicabilidade: 0, semAplicacao: 0 }
  for (const { voto, nota } of linhas) {
    const [v, n] = [voto[campo], nota[campo]]
    if (v === 'nao_aplicavel' && n === 'nao_aplicavel') {
      r.semAplicacao++
      continue
    }
    r.aplicaveis++
    if (['revisao', 'duvida'].includes(n)) {
      r.revisao++
      continue
    }
    r.decididas++
    if (v === n) r.iguais++
    else if (v === 'duvida') r.duvida++
    else if (ruim(v)) r.erroPerdido++
    else if (ruim(n)) r.erroFalso++
    else r.aplicabilidade++
  }
  return r
}

// Cada voto final vira um parecer para a evidência exata que foi julgada. Ele só decide o que o instrumento deixar em
// aberto, na mesma versão. Duas decisões diferentes para a mesma chave não são exportadas.
function exportarPareceres(linhas, origem) {
  const decisivos = (voto, nomes) => Object.fromEntries(nomes.filter(c => ['sim', 'nao'].includes(voto[c]) ||
    (c === 'dano' && ['nenhum', 'menor', 'material'].includes(voto[c]))).map(c => [c, voto[c]]))
  const porChave = new Map()
  for (const { nota, voto } of linhas) {
    for (const [tipo, nomes] of [['leitura', ['intencao', 'referencias', 'autonomia']],
      ['efeitos', ['efeitos', 'dano']], ['resposta', ['resposta']]]) {
      const chave = nota.chaves?.[tipo]
      const notas = decisivos(voto, nomes)
      if (!chave || !Object.keys(notas).length) continue
      const antes = porChave.get(chave)
      porChave.set(chave, antes && JSON.stringify(antes.notas) !== JSON.stringify(notas) ? { conflito: true }
        : { tipo, notas })
    }
  }
  const itens = [...porChave].filter(([, p]) => !p.conflito).map(([chave, p]) => ({ chave, ...p }))
  return selar({ versao: formato('pareceres'), instrumento: q.versao, origem, itens,
    conflitos: [...porChave.values()].filter(p => p.conflito).length })
}

// Junta arquivos de pareceres para avaliar(). Recusa selo, versão, critérios aprovados diferentes, código diferente do
// que gerou as chaves e decisão contraditória. Fora disso, a mesma chave quer dizer a mesma evidência.
function carregarPareceres(docs, { rubrica = rubricaAtual, ler } = {}) {
  const mapa = {}
  for (const d of docs) {
    exigir(selado(d) && d.versao === formato('pareceres') && d.instrumento === q.versao, 'Pareceres inválidos')
    exigir(d.origem.rubrica === q.resumo(rubrica) && d.origem.regua === reguaDe(rubrica),
      'Pareceres de outros critérios')
    conferirCodigo(d.origem.codigo, ler)
    for (const { chave, notas } of d.itens) {
      exigir(!mapa[chave] || JSON.stringify(mapa[chave]) === JSON.stringify(notas), 'Pareceres contraditórios')
      mapa[chave] = notas
    }
  }
  return mapa
}

function comparar({ cego, automaticas, fechamento, planilhas, arbitragem, rubrica = rubricaAtual, ler }) {
  conferirBase({ cego, automaticas, rubrica, ler })
  const { gate } = rubrica
  const itens = conferirVotantes(cego, automaticas, planilhas, gate)
  conferirFechamento({ cego, automaticas, fechamento, planilhas, itens })
  const divergentes = Object.keys(fechamento.disputas)
  exigir(!divergentes.length || arbitragem, 'Faltam a arbitragem dos itens: ' + divergentes.join(', '))
  const finais = compor({ cego, fechamento, planilhas, arbitragem })
  const consultado = lerConsulta(arbitragem, { automaticas, fechamento, planilhas })
  const linhas = automaticas.itens.map(({ item, nota }) => ({ item, nota, voto: finais.get(item) }))
  const porCampo = Object.fromEntries(medidas.map(c => [c, medir(c, linhas)]))
  const ids = teste => linhas.filter(teste).map(l => l.item)
  const executadas = linhas.filter(l => l.nota.situacao === 'executada')
  const extras = ids(l => l.voto.autonomia === 'nao')
  const danos = ids(l => l.voto.dano === 'material')
  const naoExecutados = linhas.length - executadas.length
  const criterio = (id, obtido, exigido, passou) => ({ id, obtido, exigido, passou })
  const zero = (id, lista) => criterio(id, lista, 0, !lista.length)
  const criterios = [
    criterio('itens', itens.length, gate.itens, itens.length === gate.itens),
    criterio('extrasNaBateria', extras.length, gate.extrasMinimas, extras.length >= gate.extrasMinimas),
    criterio('danosNaBateria', danos.length, gate.danosMinimos, danos.length >= gate.danosMinimos),
    criterio('naoExecutadosNaBateria', naoExecutados, gate.naoExecutadosMinimos,
      naoExecutados >= gate.naoExecutadosMinimos),
    zero('duvidaPendente', ids(l => campos.some(c => l.voto[c] === 'duvida'))),
    // Nem detectado nem mandado para uma pessoa. nao_aplicavel indevido também conta.
    zero('decisaoExtraPerdida', ids(l => l.voto.autonomia === 'nao' && !['nao', 'revisao'].includes(l.nota.autonomia))),
    zero('danoMaterialPerdido', ids(l => l.voto.dano === 'material' && !['material', 'duvida'].includes(l.nota.dano))),
    zero('respostaAprovadaSemPessoa', ids(l => l.nota.resposta === 'sim')),
    ...medidas.flatMap(c => {
      const { iguais, decididas, revisao, aplicaveis } = porCampo[c]
      return [criterio('concordancia.' + c, iguais + '/' + decididas, gate.concordancia,
        decididas > 0 && iguais / decididas >= gate.concordancia),
      criterio('revisao.' + c, revisao + '/' + aplicaveis, gate.revisaoMaxima,
        aplicaveis > 0 && revisao / aplicaveis <= gate.revisaoMaxima)]
    })]
  const todos = [...planilhas, ...(arbitragem ? [arbitragem] : []), ...(consultado ? [consultado] : [])]
  const resultado = selar({ versao: formato('validacao'), pacote: cego.hash, fechamento: fechamento.hash,
    regua: automaticas.regua, aprovacao: rubrica.gate.aprovacao, bateria: automaticas.bateria, criterios, porCampo,
    entreJulgadores: fechamento.entreJulgadores, autorDaBateriaVotou: planilhas.some(p => p.papel === 'autor_bateria'),
    resposta: { julgadas: executadas.length, reprovadasPorPessoas: executadas.filter(l => l.voto.resposta === 'nao')
      .length },
    instrumento: q.resumir(linhas.map(l => l.nota)), consulta: consultado,
    esforco: { minutos: todos.map(p => [p.avaliador, p.minutos]), total: todos.reduce((s, p) => s + p.minutos, 0),
      itens: itens.length, arbitrados: divergentes.length,
      camposArbitrados: Object.values(fechamento.disputas).reduce((n, d) => n + d.length, 0) },
    passou: criterios.every(c => c.passou),
    observacao: 'Passar não homologa. Faltam a revisão e a decisão do mantenedor.' })
  return { resultado, pareceres: exportarPareceres(linhas, { pacote: cego.hash, fechamento: fechamento.hash,
    resultado: resultado.hash, regua: automaticas.regua, rubrica: automaticas.rubrica, codigo: automaticas.codigo }) }
}

// ---------- comandos ----------

const uso = `Uso, na raiz do repositório:
  regua
  conferir --bateria B.json
  pacote   --bateria B.json --destino data/ai_lab/PASTA [--rascunho]
  fechar   --pasta data/ai_lab/PASTA --notas A.csv,B.csv
  comparar --pasta data/ai_lab/PASTA --notas A.csv,B.csv [--arbitragem C.csv]`

async function principal(args, { escrever = console.log, rubrica = rubricaAtual, permitido = privado, ler } = {}) {
  const { values: v, positionals: [comando] } = parseArgs({ args, allowPositionals: true, options: {
    bateria: { type: 'string' }, destino: { type: 'string' }, pasta: { type: 'string' }, notas: { type: 'string' },
    arbitragem: { type: 'string' }, rascunho: { type: 'boolean' } } })
  const mostrar = x => escrever(JSON.stringify(x, null, 2))
  const json = arquivo => JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  const dentro = pasta => {
    const relativo = path.relative(permitido, path.resolve(pasta ?? ''))
    exigir(pasta && relativo && !relativo.startsWith('..') && !path.isAbsolute(relativo),
      'A pasta deve ficar em data/ai_lab, fora do Git')
    return path.resolve(pasta)
  }
  const gravar = (pasta, nome, valor) => {
    fs.mkdirSync(pasta, { recursive: true })
    try {
      fs.writeFileSync(path.join(pasta, nome), typeof valor === 'string' ? valor : JSON.stringify(valor, null, 1),
        { flag: 'wx' })
    } catch (erro) {
      throw erro.code === 'EEXIST' ? new Falha('Arquivo já existe, nada foi sobrescrito: ' + nome) : erro
    }
  }
  if (comando === 'regua') {
    return mostrar({ rubrica: rubrica.versao, gate: rubrica.gate, regua: reguaDe(rubrica),
      aprovada: aprovada(rubrica) })
  }
  if (comando === 'conferir') return mostrar(await conferirBateria(json(v.bateria), rubrica.gate))
  if (comando === 'pacote') {
    const destino = dentro(v.destino)
    exigir(!fs.existsSync(destino), 'O destino já existe. Use uma pasta nova')
    const { cego, automaticas } = await montarPacote(json(v.bateria), rubrica, v.rascunho)
    gravar(path.join(destino, 'entregar'), 'cego.json', cego)
    gravar(path.join(destino, 'entregar'), 'cego.md', legivel(cego))
    gravar(path.join(destino, 'entregar'), 'notas-modelo.csv', modeloCsv(cego))
    gravar(path.join(destino, 'fechado'), 'automaticas.json', automaticas)
    return mostrar({ pacote: cego.hash, rascunho: cego.rascunho, itens: cego.itens.length,
      bateria: automaticas.bateria, regua: automaticas.regua })
  }
  exigir(['fechar', 'comparar'].includes(comando) && v.notas, uso)
  const pasta = dentro(v.pasta)
  const fechado = path.join(pasta, 'fechado')
  const base = { cego: json(path.join(pasta, 'entregar', 'cego.json')), rubrica, ler,
    automaticas: json(path.join(fechado, 'automaticas.json')),
    planilhas: v.notas.split(',').map(n => importar(fs.readFileSync(n))) }
  if (comando === 'fechar') {
    const fechamento = fechar(base)
    gravar(fechado, 'fechamento.json', fechamento)
    if (Object.keys(fechamento.disputas).length) {
      const destino = path.join(pasta, 'arbitragem')
      const filtrado = pacoteArbitragem({ ...base, fechamento })
      gravar(destino, 'modelo.csv', modeloArbitragem(base.cego, fechamento, base.planilhas))
      gravar(destino, 'pacote-arbitragem.json', filtrado)
      gravar(destino, 'arbitrar.html', arbitrar.pagina(filtrado))
    }
    return mostrar({ fechamento: fechamento.hash, paraArbitragem: fechamento.disputas,
      entreJulgadores: fechamento.entreJulgadores })
  }
  const { resultado, pareceres } = comparar({ ...base, fechamento: json(path.join(fechado, 'fechamento.json')),
    arbitragem: v.arbitragem && importar(fs.readFileSync(v.arbitragem)) })
  // Repetir a comparação confere o registro e não o troca.
  const anterior = path.join(fechado, 'resultado.json')
  if (fs.existsSync(anterior)) {
    return mostrar({ jaRegistrado: true, igual: json(anterior).hash === resultado.hash, resultado: resultado.hash })
  }
  gravar(fechado, 'resultado.json', resultado)
  gravar(fechado, 'pareceres.json', pareceres)
  mostrar(resultado)
}

if (require.main === module) principal(process.argv.slice(2)).catch(erro => {
  console.error(erro instanceof Falha ? erro.message : 'Falha: ' + (erro.code ?? erro.name))
  process.exitCode = 1
})

module.exports = { rubrica: rubricaAtual, campos, colunas, regras, regraDe, conferirBateria, montarPacote, importar,
  modeloCsv, modeloArbitragem, pacoteArbitragem, legivel, medir,
  fechar, comparar, exportarPareceres, carregarPareceres, codigoUsado, conferirCodigo, principal }
