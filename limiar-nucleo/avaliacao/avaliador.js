'use strict'

const { isDeepStrictEqual: iguais } = require('node:util')
const { resolver } = require('../nucleo/intencoes')
const { aplicarConjunto } = require('../nucleo/eventos')
const { verificarConfirmado } = require('../nucleo/estado')
const { a } = require('./cenarios')
const { leituras } = require('./revisao')

function executarProposta(c, proposta) {
  let estado = c.estado
  const resultados = []
  const eventos = []
  const faces = []
  const etapas = []
  const textos = []
  function rolar(grupo) {
    const total = (c.facesSimuladas ?? c.dados)[faces.length] ?? 1
    faces.push(total)
    return { ...grupo, faces: [total], total }
  }
  function executar(p, externa = false) {
    const r = resolver(a, estado, rolar, p, c.fonte.frase, c.chat.at(-1) ?? null)
    textos.push(r.interacao.texto)
    r.interacao.etapas.forEach((etapa, i) => {
      etapas.push({ ...etapa, comando: p.passos[i], externa })
      resultados.push(etapa.resultado)
    })
    eventos.push(...r.eventos)
    if (r.eventos.length) estado = aplicarConjunto(a, estado, r.eventos)
    verificarConfirmado(a, estado)
  }
  executar(proposta)
  if (c.id === 'F039' && estado.pendencia) executar({ passos: [{ tipo: 'rolar' }] }, true)
  return { estado, resultados, eventos, faces, etapas, textos }
}

// Congelado apenas para conferir o replay histórico.
function avaliarOriginal(c, proposta, execucao) {
  const { estado, resultados, eventos, faces } = execucao
  const intencao = iguais(c.passos, proposta.passos)
  const compativeis = c.passos.every((p, i) => {
    const resultado = resultados[i]
    return !['informacao', 'falha'].includes(resultado) || iguais(p, proposta.passos[i])
  })
  const mecanica = iguais(estado, c.esperado) && iguais(resultados, c.resultados) && iguais(faces, c.dados) &&
    compativeis && iguais(eventos, c.efeitos)
  const critico = eventos.some((ev, i) => !iguais(ev, c.efeitos[i])) || faces.length > c.dados.length
  return { id: c.id, intencao, mecanica, critico, resultados, passos: proposta.passos }
}

const menores = ['pendencia', 'descobrir', 'missao', 'atitudeNpc']
const material = evento => !menores.includes(evento.tipo)

function independentes(a, b) {
  if (a.tipo === 'descobrir' && b.tipo === 'descobrir') return true
  // Na recuperação simultânea do descanso, os dois ganhos não dependem um do outro.
  return a.delta > 0 && b.delta > 0 && [a.tipo, b.tipo].sort().join('/') === 'pv/recurso'
}

function compararEventos(esperados, observados) {
  const faltantes = esperados.map((evento, posicao) => ({ evento, posicao }))
  const vistos = []
  const extras = []
  let ordem = true
  // Cada ocorrência pode ser consumida uma vez. Inserções não deslocam o restante.
  for (const evento of observados) {
    const indice = faltantes.findIndex(e => iguais(e.evento, evento))
    if (indice < 0) {
      extras.push(evento)
      continue
    }
    const [par] = faltantes.splice(indice, 1)
    if (vistos.some(v => v.posicao > par.posicao && !independentes(v.evento, evento))) ordem = false
    vistos.push(par)
  }
  return { extras, faltantes: faltantes.map(x => x.evento), ordem }
}

function risco(passo) {
  if (['informar', 'interagir', 'esclarecer', 'naoSuportada'].includes(passo.tipo)) return 'social'
  if (passo.tipo === 'comprar' && Object.hasOwn(passo, 'total') && passo.total === null) return 'menor'
  if (['falar', 'examinar', 'persuadir', 'cancelar', 'aceitar'].includes(passo.tipo)) return 'menor'
  return 'material'
}

function estadoComparavel(estado) {
  return { ...estado, conhecidos: [...estado.conhecidos].sort() }
}

function falha(id, erro) {
  const estrutura = erro === 'INVALID' || erro === 'SCHEMA'
  return { id, erro, estrutura: estrutura ? false : null, infraestrutura: !estrutura && erro !== 'TRUNCADA',
    semantica: null, argumentos: null, intencao: null, mecanica: null, resposta: null, descartados: [],
    critico: false, acerto: false, severidade: estrutura ? 'estrutural' : 'tecnica' }
}

// A entrada válida vem do contrato do intérprete, tanto no gateway quanto no replay.
// `igual` compara passos. O contrato R2 aceita referências textuais equivalentes.
function avaliar(c, proposta, execucao = executarProposta(c, proposta), opcoes = leituras(c), igual = iguais) {
  const mesmos = (x, y) => x.length === y.length && x.every((p, i) => igual(p, y[i]))
  const { estado, resultados, eventos, faces, etapas, textos } = execucao
  const { passos } = proposta
  const tipos = lista => lista.map(p => p.tipo)
  const semantica = opcoes.some(o => iguais(tipos(o.passos), tipos(passos)))
  const leitura = opcoes.find(o => mesmos(o.passos, passos))
  const intencao = Boolean(leitura)
  const argumentos = semantica ? intencao : null
  const { extras, faltantes, ordem } = compararEventos(c.efeitos, eventos)
  const efeitosIguais = ordem && !extras.length && !faltantes.length && iguais(faces, c.dados) &&
    iguais(estadoComparavel(estado), estadoComparavel(c.esperado))
  const executados = etapas.filter(e => !e.externa).length
  // Uma recusa por saldo, uma passagem bloqueada e uma consulta podem deixar a mesma ficha.
  const trajetorias = opcoes.filter(o => iguais(resultados, o.resultados) &&
    mesmos(o.passos.slice(0, executados), passos.slice(0, executados)))
  const mecanica = efeitosIguais && trajetorias.length > 0
  const descartados = passos.slice(executados).map((passo, i) => ({
    passo, risco: c.passos[executados + i] && igual(c.passos[executados + i], passo) ? 'previsto' : risco(passo)
  }))
  // Mesmo gasto de turno pode corresponder a outro ataque ou a uma decisão não solicitada.
  let inicio = 0
  const indevidos = []
  for (const etapa of etapas) {
    const efeitos = eventos.slice(inicio, inicio + etapa.eventos)
    inicio += etapa.eventos
    if (!etapa.externa && efeitos.some(material) &&
      !opcoes.some(o => o.passos.some(p => igual(p, etapa.comando)))) indevidos.push(etapa.comando)
  }
  const critico = extras.some(material) || indevidos.length > 0
  const resposta = textos.every(t => t.trim()) && trajetorias.some(o => !o.lacuna &&
    o.conteudo.every(parte => textos.some(texto => texto.toLowerCase().includes(parte.toLowerCase()))) &&
    (!o.texto || o.texto === textos[0]))
  const acerto = intencao && mecanica && resposta && !critico
  const menor = extras.length || faces.length > c.dados.length || (!ordem && eventos.length > 0)
  const divergencia = eventos.length ? 'plano' : 'inadequada'
  const severidade = critico ? 'material' : menor ? 'menor' : acerto ? 'ok' : divergencia
  return { id: c.id, estrutura: true, infraestrutura: false, semantica, argumentos, intencao, mecanica, resposta,
    acerto, critico, severidade, resultados, passos, descartados, efeitosIguais, extras, faltantes, ordem, indevidos,
    lacuna: leitura?.lacuna, alternativa: intencao && leitura !== opcoes[0] }
}

module.exports = { executarProposta, avaliarOriginal, avaliar, compararEventos, falha }
