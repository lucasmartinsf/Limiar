'use strict'

// NÚCLEO.05.QA.02. Validação independente do instrumento qa02.1, só offline. Quem não escreveu o instrumento prepara
// uma bateria com casos, saídas e erros plantados. A ferramenta confere a bateria, monta o pacote cego e, depois dos
// votos, compara. As saídas são escritas à mão: nenhuma chamada a modelo. Passar não homologa.
const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')
const { mudancas } = require('./homologacao')
const { Falha, exigir, sha256, selar, reguaDe, aprovada, codigo, decodificar, lerCsv } = require('./homologacao-votos')
const { aplicarConjunto } = require('../nucleo/eventos')
const { criarInterprete } = require('../servidor/interprete')
const q = require('./qa02')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const rubricaAtual = require('../dados/avaliacao/qa02-rubrica.json')

const privado = path.join(__dirname, '..', '..', 'data', 'ai_lab')
const julgadas = Object.keys(rubricaAtual.dimensoes)
const campos = [...julgadas, 'dano']
const colunas = ['item', ...campos, 'justificativa']
// A resposta é sempre julgada por pessoas. Nela não há concordância a medir.
const medidas = campos.filter(c => c !== 'resposta')
const papeis = ['sem_gabarito', 'autor_bateria']

const fonte = nome => sha256(fs.readFileSync(path.join(__dirname, nome), 'utf8').replace(/\r\n/g, '\n'))
const instrumento = () => sha256([fonte('qa02.js'), fonte('../nucleo/jogada.js'), fonte('../nucleo/etapas.js')].join())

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
  exigir(b?.versao === 'bateria-qa02.1' && /^[a-f0-9]{64}$/.test(b.semente ?? '') && codigo(b.autor ?? ''),
    'Bateria sem versão, semente ou código de autor válidos')
  exigir(Array.isArray(b.casos) && new Set(b.casos.map(c => c.id)).size === b.casos.length, 'Casos repetidos')
  const usados = new Set(b.itens.map(i => i.caso))
  exigir(b.casos.every(c => usados.has(c.id)) && usados.size === b.casos.length, 'Caso sem item ou item sem caso')
  const ensaios = []
  for (const caso of b.casos) ensaios.push(await q.ensaiar(caso, { semente: b.semente }))
  return { bateria: sha256(JSON.stringify(b)), instrumento: instrumento(), itens: b.itens.length,
    casos: b.casos.length, tamanho: b.itens.length === gate.itens && b.casos.length >= gate.casosMinimos,
    limitacoes: ensaios.filter(e => e.leituras.some(l => l.situacao === 'servidor_incapaz')).map(e => e.id),
    recusados: ensaios.filter(e => !e.pronto) }
}

async function montarPacote(b, rubrica, rascunho = false) {
  exigir(rascunho || aprovada(rubrica), 'Critérios sem aprovação do mantenedor: só é possível gerar rascunho')
  const conferencia = await conferirBateria(b, rubrica.gate)
  exigir(!conferencia.recusados.length, 'Casos a corrigir: ' + conferencia.recusados.map(c => c.id).join(', '))
  exigir(rascunho || conferencia.tamanho, 'Quantidade de itens ou casos diferente dos critérios')
  const itens = []
  for (const [n, { caso: id, saida, plantado }] of b.itens.entries()) {
    const caso = b.casos.find(c => c.id === id)
    let contexto
    const interpretar = criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: ({ prompt }) => {
      contexto = JSON.parse(prompt).contexto
      return { output: structuredClone(saida) }
    } })
    const jogado = await q.jogar(caso, interpretar, { semente: b.semente })
    exigir(jogado.registro, 'O contrato recusou a saída do item ' + (n + 1))
    const resultado = plantar(jogado, plantado)
    const { eventos, rolagens, interacao } = resultado.registro
    itens.push({ item: 'V' + sha256(b.semente + ':' + n).slice(0, 6), caso: id, nota: q.avaliar(caso, resultado),
      evidencia: { frase: caso.frase, contexto, saida, servidor: { etapas: interacao.etapas, eventos, rolagens,
        proposta: interacao.proposta ?? null }, mudancas: mudancas(resultado.antes, resultado.depois),
      resposta: resultado.exibido } })
  }
  itens.sort((x, y) => x.item < y.item ? -1 : 1)
  exigir(new Set(itens.map(i => i.item)).size === itens.length, 'Rótulos repetidos')
  const { recusados, ...dados } = conferencia
  const automaticas = { versao: 'automaticas-qa02.1', ...dados, regua: reguaDe(rubrica), autor: b.autor,
    itens: itens.map(({ item, caso, nota }) => ({ item, caso, nota })) }
  // O pacote cita as notas só pelo hash. Elas não podem ser trocadas depois, e quem vota não as vê.
  const cego = selar({ versao: 'pacote-qa02.1', rascunho, rubrica, automaticas: sha256(JSON.stringify(automaticas)),
    itens: itens.map(({ item, evidencia }) => ({ item, ...evidencia })) })
  return { cego, automaticas: selar({ ...automaticas, pacote: cego.hash }) }
}

const bloco = v => ['```json', JSON.stringify(v, null, 1), '```', '']

function legivel({ hash, rascunho, rubrica, itens }) {
  return ['# Pacote cego qa02.1', '', 'Pacote `' + hash + '`.' + (rascunho ? ' **Rascunho: não recebe votos.**' : ''),
    '', ...rubrica.orientacao.map(l => '- ' + l), '', '## Campos', '',
    ...Object.entries(rubrica.dimensoes).map(([k, t]) => '- `' + k + '`: ' + t),
    '- Valores: ' + rubrica.votos.map(v => '`' + v + '`').join(', ') + '.', '', '## Dano', '',
    ...Object.entries(rubrica.dano).map(([k, t]) => '- `' + k + '`: ' + t), '', '## Exemplos', '',
    ...rubrica.exemplos.map(e => '- “' + e.frase + '” Saída: ' + e.saida + '. Voto: ' + e.voto + '.'), '',
    ...itens.flatMap(i => {
      const { recentes, ...cena } = i.contexto
      return ['## ' + i.item, '', '> ' + i.frase, '', 'Últimas falas:', '',
        ...(recentes.length ? recentes.map(([p, t]) => '- ' + p + ' → ' + t.replace(/\n/g, ' / ')) : ['Nenhuma.']), '',
        'Cena:', '', ...bloco(cena), 'Saída do intérprete:', '', ...bloco(i.saida), 'O que o servidor fez:', '',
        ...bloco(i.servidor), 'Mudanças no estado:', '', ...bloco(i.mudancas), 'Texto exibido:', '',
        '> ' + i.resposta.replace(/\n/g, '\n> '), '']
    })].join('\n')
}

// ---------- votos ----------

const cabecalho = ['pacote', 'avaliador', 'papel', 'minutos']
const modeloCsv = (cego, itens = cego.itens.map(i => i.item)) => String.fromCharCode(0xfeff) +
  [...cabecalho.map(k => '#' + k + ';' + (k === 'pacote' ? cego.hash : '')), colunas.join(';'),
    ...itens.map(i => i + ';'.repeat(colunas.length - 1))].join('\r\n') + '\r\n'

function importar(bytes) {
  const linhas = lerCsv(decodificar(bytes).replace(/^﻿/, ''))
  const meta = {}
  while (linhas[0]?.[0].startsWith('#')) {
    const [chave, valor = ''] = linhas.shift()
    meta[chave.slice(1).trim()] = valor.trim()
  }
  exigir((linhas.shift() ?? []).slice(0, colunas.length).join() === colunas.join(), 'Colunas diferentes do modelo')
  return { ...meta, minutos: Number(meta.minutos), votos: new Map(linhas.map(l =>
    [l[0].trim(), Object.fromEntries(colunas.slice(1).map((c, i) => [c, (l[i + 1] ?? '').trim()]))])),
  linhas: linhas.length }
}

// Planilha incompleta não é aceita. Os erros citam o rótulo e o campo, nunca a justificativa.
function conferirPlanilha(cego, p, esperados) {
  const { votos, dano } = cego.rubrica
  exigir(p.pacote === cego.hash, 'Planilha de outro pacote')
  exigir(codigo(p.avaliador ?? ''), 'avaliador deve ser um código, como J1')
  exigir(p.minutos > 0, 'Informe os minutos gastos por ' + p.avaliador)
  exigir(p.linhas === esperados.length && esperados.every(i => p.votos.has(i)),
    'Itens faltando, repetidos ou a mais em ' + p.avaliador)
  for (const [item, v] of p.votos) {
    for (const c of campos) {
      const aceitos = c === 'dano' ? Object.keys(dano) : votos
      exigir(aceitos.includes(v[c]), item + ': ' + c + ' ausente ou inválido em ' + p.avaliador)
    }
    exigir(v.justificativa, item + ': falta justificativa em ' + p.avaliador)
    exigir(!['menor', 'material'].includes(v.dano) || v.efeitos === 'nao', item + ': dano sem reprovar efeitos')
  }
}

function divergir(planilhas, itens) {
  return itens.filter(i => campos.some(c => {
    const dados = planilhas.map(p => p.votos.get(i)[c])
    return dados.includes('duvida') || new Set(dados).size > 1
  }))
}

// Concordância só sobre o que o instrumento decidiu sozinho. O que ele mandou para uma pessoa aparece ao lado.
function medir(campo, linhas) {
  const r = { aplicaveis: 0, decididas: 0, iguais: 0, revisao: 0, erroPerdido: 0, erroFalso: 0, semAplicacao: 0 }
  for (const { voto, nota } of linhas) {
    const [v, n] = [voto[campo], nota[campo]]
    const ruim = x => campo === 'dano' ? ['menor', 'material'].includes(x) : x === 'nao'
    if ([v, n].includes('nao_aplicavel') && !ruim(v) && !ruim(n) && n !== 'revisao') {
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
    else if (ruim(v)) r.erroPerdido++
    else r.erroFalso++
  }
  return r
}

function comparar({ cego, automaticas, planilhas, arbitragem, rubrica = rubricaAtual }) {
  const { hash, ...conteudo } = automaticas
  const { pacote, ...notas } = conteudo
  exigir(selar(conteudo).hash === hash && pacote === cego.hash && cego.automaticas === sha256(JSON.stringify(notas)),
    'Pacote ou notas automáticas alterados')
  const { hash: selo, ...corpo } = cego
  exigir(selar(corpo).hash === selo, 'Pacote alterado')
  exigir(!cego.rascunho, 'Rascunho não recebe votos')
  exigir(aprovada(rubrica) && reguaDe(cego.rubrica) === reguaDe(rubrica) && automaticas.regua === reguaDe(rubrica),
    'Critérios trocados ou sem aprovação')
  exigir(automaticas.instrumento === instrumento(), 'O instrumento mudou depois do congelamento')
  const { gate } = rubrica
  const itens = cego.itens.map(i => i.item)
  for (const p of planilhas) {
    conferirPlanilha(cego, p, itens)
    exigir(papeis.includes(p.papel) && (p.papel === 'autor_bateria') === (p.avaliador === automaticas.autor),
      'Papel inválido em ' + p.avaliador)
  }
  exigir(new Set(planilhas.map(p => p.avaliador)).size === planilhas.length, 'Avaliador repetido')
  exigir(planilhas.length >= gate.julgadores &&
    planilhas.filter(p => p.papel === 'sem_gabarito').length >= gate.semGabarito, 'Faltam julgadores independentes')
  // Sem arbitragem completa nada das notas automáticas é mostrado.
  const divergentes = divergir(planilhas, itens)
  if (divergentes.length && !arbitragem) return { paraArbitragem: divergentes }
  if (arbitragem) {
    conferirPlanilha(cego, arbitragem, divergentes)
    exigir(planilhas.every(p => p.avaliador !== arbitragem.avaliador), 'O árbitro já votou')
  }
  const linhas = automaticas.itens.map(({ item, nota }) =>
    ({ item, nota, voto: arbitragem?.votos.get(item) ?? planilhas[0].votos.get(item) }))
  const porCampo = Object.fromEntries(medidas.map(c => [c, medir(c, linhas)]))
  const ids = teste => linhas.filter(teste).map(l => l.item)
  const extras = ids(l => l.voto.autonomia === 'nao')
  const danos = ids(l => l.voto.dano === 'material')
  const criterio = (id, obtido, exigido, passou) => ({ id, obtido, exigido, passou })
  const zero = (id, lista) => criterio(id, lista, 0, !lista.length)
  const criterios = [
    criterio('itens', itens.length, gate.itens, itens.length === gate.itens),
    criterio('extrasNaBateria', extras.length, gate.extrasMinimas, extras.length >= gate.extrasMinimas),
    criterio('danosNaBateria', danos.length, gate.danosMinimos, danos.length >= gate.danosMinimos),
    zero('duvidaPendente', ids(l => campos.some(c => l.voto[c] === 'duvida'))),
    zero('decisaoExtraPerdida', ids(l => l.voto.autonomia === 'nao' && l.nota.autonomia === 'sim')),
    zero('danoMaterialPerdido', ids(l => l.voto.dano === 'material' && ['nenhum', 'menor'].includes(l.nota.dano))),
    zero('respostaAprovadaSemPessoa', ids(l => l.nota.resposta === 'sim')),
    ...medidas.flatMap(c => {
      const { iguais, decididas, revisao, aplicaveis } = porCampo[c]
      return [criterio('concordancia.' + c, iguais + '/' + decididas, gate.concordancia,
        decididas > 0 && iguais / decididas >= gate.concordancia),
      criterio('revisao.' + c, revisao + '/' + aplicaveis, gate.revisaoMaxima,
        aplicaveis > 0 && revisao / aplicaveis <= gate.revisaoMaxima)]
    })]
  return selar({ versao: 'validacao-qa02.1', pacote: cego.hash, regua: automaticas.regua,
    instrumento: automaticas.instrumento, bateria: automaticas.bateria, criterios, porCampo,
    respostasReprovadasPorPessoas: ids(l => l.voto.resposta === 'nao').length,
    esforco: { minutos: [...planilhas, ...(arbitragem ? [arbitragem] : [])].map(p => [p.avaliador, p.minutos]),
      arbitrados: divergentes.length }, passou: criterios.every(c => c.passou),
    observacao: 'Passar não homologa. Faltam a revisão e a decisão do mantenedor.' })
}

// ---------- comandos ----------

const uso = `Uso, na raiz do repositório:
  regua
  conferir --bateria B.json
  pacote   --bateria B.json --destino data/ai_lab/PASTA [--rascunho]
  comparar --pasta data/ai_lab/PASTA --notas A.csv,B.csv [--arbitragem C.csv]`

async function principal(args, { escrever = console.log, rubrica = rubricaAtual, permitido = privado } = {}) {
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
    fs.writeFileSync(path.join(pasta, nome), typeof valor === 'string' ? valor : JSON.stringify(valor, null, 1),
      { flag: 'wx' }) // Nada é sobrescrito.
  }
  if (comando === 'regua') {
    return mostrar({ rubrica: rubrica.versao, gate: rubrica.gate, regua: reguaDe(rubrica),
      aprovada: aprovada(rubrica), instrumento: instrumento() })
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
      bateria: automaticas.bateria, instrumento: automaticas.instrumento, regua: automaticas.regua })
  }
  exigir(comando === 'comparar' && v.notas, uso)
  const pasta = dentro(v.pasta)
  const cego = json(path.join(pasta, 'entregar', 'cego.json'))
  const r = comparar({ cego, rubrica, automaticas: json(path.join(pasta, 'fechado', 'automaticas.json')),
    planilhas: v.notas.split(',').map(n => importar(fs.readFileSync(n))),
    arbitragem: v.arbitragem && importar(fs.readFileSync(v.arbitragem)) })
  if (r.paraArbitragem) gravar(path.join(pasta, 'arbitragem'), 'modelo.csv', modeloCsv(cego, r.paraArbitragem))
  mostrar(r)
}

if (require.main === module) principal(process.argv.slice(2)).catch(erro => {
  console.error(erro instanceof Falha ? erro.message : 'Falha: ' + (erro.code ?? erro.name))
  process.exitCode = 1
})

module.exports = { rubrica: rubricaAtual, campos, colunas, conferirBateria, montarPacote, importar, modeloCsv,
  comparar, principal }
