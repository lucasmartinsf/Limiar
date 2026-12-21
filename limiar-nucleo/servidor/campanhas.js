'use strict'

const { randomBytes } = require('node:crypto')
const { isDeepStrictEqual, types } = require('node:util')
const arquivos = require('./arquivos')
const estado = require('../nucleo/estado')
const { aplicarConjunto } = require('../nucleo/eventos')
const { rolar } = require('../nucleo/rolagens')
const { campos, congelar, exigir, inteiro, unicos, validarJson } = require('../nucleo/integridade')

class ErroOperacao extends Error {
  constructor(status, codigo) {
    super(codigo)
    this.status = status
  }
}

function identificarAventura(a) {
  const texto = JSON.stringify(a, (_, valor) => {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return valor
    return Object.fromEntries(Object.keys(valor).sort().map(k => [k, valor[k]]))
  })
  return arquivos.hash(texto)
}

function validarPedido(tipo, pedido) {
  try {
    validarJson(pedido)
    const chaves = ['operacao', 'revisao']
    if (tipo === 'acao') {
      chaves.push('acao')
      const acao = pedido.acao
      exigir(acao && typeof acao.tipo === 'string' && acao.tipo.trim(), 'Ação sem tipo')
    }
    campos(pedido, chaves)
    const id = pedido.operacao
    exigir(typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id), 'Identificador inválido')
    inteiro(pedido.revisao)
  } catch {
    throw new ErroOperacao(400, 'pedido_invalido')
  }
}

function verificar(a, assinatura, id, c) {
  exigir(c.formato === 1 && c.id === id, 'Envelope inválido')
  if (c.aventura !== a.id || c.hashAventura !== assinatura) {
    throw new ErroOperacao(409, 'aventura_incompativel')
  }
  inteiro(c.revisao, 1)
  exigir(c.diario.length === c.revisao && c.diario[0].tipo === 'criar', 'Revisão inconsistente')
  unicos(c.diario.map(r => r.operacao), 'operações')
  exigir(arquivos.idValido(c.semente), 'Semente inválida')
  inteiro(c.contador)
  estado.verificarConfirmado(a, c.estado)
  exigir(Array.isArray(c.historico) && c.historico.length <= 30, 'Histórico inválido')
  for (const anterior of c.historico) {
    inteiro(anterior.contador)
    estado.verificarConfirmado(a, anterior.estado)
  }
}

function revertidas(c) {
  return new Set(c.diario.filter(r => r.tipo === 'desfazer').flatMap(r => [r.alvo, ...(r.ocultas ?? [])]))
}

// Proposta comercial da revisão atual. O ID é o da operação que a exibiu e ela só vale enquanto for o último registro:
// qualquer operação posterior, inclusive Desfazer, a encerra. Saves anteriores só têm `termos` e não deixam nenhuma.
function propostaAberta(c) {
  const { operacao, interacao } = c.diario.at(-1)
  return interacao?.proposta ? { id: operacao, ...interacao.proposta } : null
}

// ALPHA.A2. Pergunta de sim ou não da revisão atual, com o mesmo vínculo da proposta: vale só enquanto o registro que
// a fez for o último. "Não", outra frase, outra ação ou Desfazer gravam um registro novo e a expiram.
function perguntaAberta(c) {
  const { operacao, interacao } = c.diario.at(-1)
  return interacao?.pergunta && !interacao.proposta ? { id: operacao, ...interacao.pergunta } : null
}

function resposta(c, situacao, rolagens) {
  const desfeitas = revertidas(c)
  const chat = c.diario.filter(r => r.interacao && !desfeitas.has(r.operacao)).map(r => r.interacao)
  const dados = { id: c.id, revisao: c.revisao, estado: c.estado, chat, podeDesfazer: c.historico.length > 0 }
  // Lugares por onde Lia passou de fato. Um deslocamento desfeito sai daqui junto com o resto da operação.
  dados.percurso = c.diario.filter(r => !desfeitas.has(r.operacao)).flatMap(r => r.eventos ?? [])
    .filter(ev => ev.tipo === 'mover').map(ev => ev.local).slice(-2)
  const proposta = propostaAberta(c)
  if (proposta) dados.proposta = proposta
  const pergunta = perguntaAberta(c)
  if (pergunta) dados.pergunta = pergunta
  if (situacao) dados.situacao = situacao
  if (rolagens?.length) dados.rolagens = rolagens
  return congelar(dados)
}

// O diário é também o registro permanente dos IDs consumidos. Nada disso entra no snapshot.
function consultarRepeticao(c, registro) {
  const anterior = c.diario.find(r => r.operacao === registro.operacao)
  if (!anterior) return
  if (anterior.tipo !== registro.tipo || !isDeepStrictEqual(anterior.acao, registro.acao)) {
    throw new ErroOperacao(409, 'identificador_incompativel')
  }
  if (revertidas(c).has(anterior.operacao)) return resposta(c, 'revertida')
  return resposta(c, 'repetida', anterior.rolagens)
}

function aplicarAcao(a, c, registro, resolver) {
  exigir(typeof resolver === 'function' && !types.isAsyncFunction(resolver), 'Resolvedor síncrono obrigatório')
  const anterior = { operacao: registro.operacao, estado: congelar(c.estado), contador: c.contador }
  const rolagens = []
  let aberto = true
  function sortear(pedido) {
    exigir(aberto, 'Resolução encerrada')
    validarJson(pedido)
    const resultado = rolar(c.semente, anterior.contador + rolagens.length, pedido)
    const grupo = congelar({ chave: pedido.chave, ...resultado })
    rolagens.push(grupo)
    return grupo
  }

  let eventos
  try {
    eventos = resolver(anterior.estado, sortear, congelar(registro.acao), congelar(propostaAberta(c)),
      congelar(perguntaAberta(c)))
  } finally {
    aberto = false
  }
  if (types.isPromise(eventos)) eventos.catch(() => {})
  if (eventos?.interacao) {
    validarJson(eventos)
    campos(eventos, ['eventos', 'interacao'])
    const { pedido, texto } = eventos.interacao
    exigir(typeof pedido === 'string' && pedido.trim() && typeof texto === 'string' && texto.trim(),
      'Interação sem pedido ou resposta')
    registro.interacao = structuredClone(eventos.interacao)
    eventos = eventos.eventos
  }
  exigir(Array.isArray(eventos), 'Esperada lista síncrona de consequências')
  exigir(eventos.length || rolagens.length || registro.interacao, 'Operação vazia')
  validarJson(eventos)
  registro.eventos = structuredClone(eventos)
  registro.rolagens = rolagens
  if (eventos.length) c.estado = aplicarConjunto(a, anterior.estado, registro.eventos)
  c.contador += rolagens.length
  if (eventos.length || rolagens.length) c.historico.push(anterior)
  if (c.historico.length > 30) c.historico.shift()
}

function reverter(c, registro) {
  const anterior = c.historico.pop()
  if (!anterior) throw new ErroOperacao(409, 'historico_vazio')
  registro.alvo = anterior.operacao
  const indice = c.diario.findIndex(r => r.operacao === anterior.operacao)
  const ocultas = c.diario.slice(indice + 1).filter(r => r.interacao && !r.eventos.length && !r.rolagens.length)
  if (ocultas.length) registro.ocultas = ocultas.map(r => r.operacao)
  c.estado = anterior.estado
  c.contador = anterior.contador
}

function criarServico({
  diretorio, io,
  aventura = require('../dados/aventuras/fortaleza-fatia.json'),
  ficha = require('../dados/personagens/lia.json'),
  semente = () => randomBytes(32).toString('hex')
} = {}) {
  const a = structuredClone(aventura)
  const inicial = structuredClone(ficha)
  const assinatura = identificarAventura(a)
  const disco = arquivos.abrir(diretorio, io)

  async function ler(id) {
    if (!arquivos.idValido(id)) throw new ErroOperacao(400, 'id_invalido')
    const c = await disco.ler(id)
    if (c) {
      verificar(a, assinatura, id, c)
      // Saves anteriores à 05 podem ter snapshots exclusivamente de conversa.
      const mecanicas = new Set(c.diario.filter(r => r.eventos?.length || r.rolagens?.length).map(r => r.operacao))
      c.historico = c.historico.filter(h => mecanicas.has(h.operacao))
    }
    return c
  }

  async function carregar(id) {
    const c = await ler(id)
    if (!c) throw new ErroOperacao(404, 'campanha_inexistente')
    return resposta(c)
  }

  async function executar(tipo, id, pedido, resolver, interpretar) {
    validarPedido(tipo, pedido)
    const { revisao, operacao, ...dados } = structuredClone(pedido)
    const registro = { tipo, operacao, ...dados }
    if (tipo === 'criar') id = arquivos.hash('campanha:' + operacao)
    if (!arquivos.idValido(id)) throw new ErroOperacao(400, 'id_invalido')

    return disco.exclusivo(id, async () => {
      // Cópia privada lida sob exclusão. Não há cache a invalidar quando uma escrita falha.
      let c = await ler(id)
      if (c) {
        const repeticao = consultarRepeticao(c, registro)
        if (repeticao) return repeticao
        if (tipo === 'criar') throw new ErroOperacao(409, 'campanha_existente')
      } else if (tipo !== 'criar') {
        throw new ErroOperacao(404, 'campanha_inexistente')
      }
      if (revisao !== (c?.revisao ?? 0)) throw new ErroOperacao(409, 'revisao_divergente')

      if (tipo === 'criar') {
        c = {
          formato: 1, id, revisao: 0, aventura: a.id, hashAventura: assinatura,
          estado: estado.criar(a, inicial), diario: [], historico: [],
          semente: semente(), contador: 0
        }
      } else if (tipo === 'desfazer') {
        reverter(c, registro)
      } else {
        if (interpretar) {
          registro.proposta = await interpretar(resposta(c))
          const executarProposta = resolver
          resolver = (e, rolar, acao, aberta, pergunta) =>
            executarProposta(e, rolar, congelar(registro.proposta), acao.texto, aberta, pergunta)
        }
        aplicarAcao(a, c, registro, resolver)
      }
      c.diario.push(registro)
      c.revisao++
      verificar(a, assinatura, id, c)
      const confirmacao = resposta(c, 'confirmada', registro.rolagens)
      await disco.gravar(c)
      return confirmacao
    })
  }

  return {
    aventura: congelar(a),
    criar: pedido => executar('criar', null, pedido),
    listar: disco.listar,
    carregar,
    confirmar: (id, pedido, resolver) => executar('acao', id, pedido, resolver),
    texto: (id, pedido, interpretar, resolver) => executar('acao', id, pedido, resolver, interpretar),
    desfazer: (id, pedido) => executar('desfazer', id, pedido)
  }
}

module.exports = { criarServico, ErroOperacao }
