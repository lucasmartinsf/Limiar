'use strict'

const { randomBytes } = require('node:crypto')
const { isDeepStrictEqual } = require('node:util')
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
      chaves.push('eventos')
      if (Object.hasOwn(pedido, 'rolagem')) chaves.push('rolagem')
      exigir(Array.isArray(pedido.eventos) && (pedido.eventos.length || pedido.rolagem), 'Ação vazia')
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
  estado.verificar(a, c.estado)
  exigir(Array.isArray(c.historico) && c.historico.length <= 30, 'Histórico inválido')
  for (const anterior of c.historico) {
    inteiro(anterior.contador)
    estado.verificar(a, anterior.estado)
  }
}

function resposta(c, situacao, resultado) {
  const dados = { id: c.id, revisao: c.revisao, estado: c.estado }
  if (situacao) dados.situacao = situacao
  if (resultado) dados.resultado = resultado
  return congelar(dados)
}

// O diário é também o registro permanente dos IDs consumidos. Nada disso entra no snapshot.
function consultarRepeticao(c, registro) {
  const anterior = c.diario.find(r => r.operacao === registro.operacao)
  if (!anterior) return
  if (anterior.tipo !== registro.tipo || !isDeepStrictEqual(anterior.eventos, registro.eventos) ||
      !isDeepStrictEqual(anterior.rolagem, registro.rolagem)) {
    throw new ErroOperacao(409, 'identificador_incompativel')
  }
  if (c.diario.some(r => r.alvo === anterior.operacao)) return resposta(c, 'revertida')
  return resposta(c, 'repetida', anterior.resultado)
}

function aplicarAcao(a, c, registro) {
  const { operacao, eventos, rolagem } = registro
  const anterior = { operacao, estado: c.estado, contador: c.contador }
  if (eventos.length) c.estado = aplicarConjunto(a, c.estado, eventos)
  if (Object.hasOwn(registro, 'rolagem')) {
    registro.resultado = rolar(c.semente, c.contador, rolagem)
    c.contador++
  }
  c.historico.push(anterior)
  if (c.historico.length > 30) c.historico.shift()
}

function reverter(c, registro) {
  const anterior = c.historico.pop()
  if (!anterior) throw new ErroOperacao(409, 'historico_vazio')
  registro.alvo = anterior.operacao
  c.estado = anterior.estado
  c.contador = anterior.contador
}

function criarServico({
  diretorio, io,
  aventura = require('../dados/aventuras/fortaleza-fatia.json'),
  ficha = require('../dados/personagens/lia.json')
} = {}) {
  const a = structuredClone(aventura)
  const inicial = structuredClone(ficha)
  const assinatura = identificarAventura(a)
  const disco = arquivos.abrir(diretorio, io)

  async function ler(id) {
    if (!arquivos.idValido(id)) throw new ErroOperacao(400, 'id_invalido')
    const c = await disco.ler(id)
    if (c) verificar(a, assinatura, id, c)
    return c
  }

  async function carregar(id) {
    const c = await ler(id)
    if (!c) throw new ErroOperacao(404, 'campanha_inexistente')
    return resposta(c)
  }

  async function executar(tipo, id, pedido) {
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
          semente: randomBytes(32).toString('hex'), contador: 0
        }
      } else if (tipo === 'desfazer') {
        reverter(c, registro)
      } else {
        aplicarAcao(a, c, registro)
      }
      c.diario.push(registro)
      c.revisao++
      verificar(a, assinatura, id, c)
      const confirmacao = resposta(c, 'confirmada', registro.resultado)
      await disco.gravar(c)
      return confirmacao
    })
  }

  return {
    criar: pedido => executar('criar', null, pedido),
    listar: disco.listar,
    carregar,
    confirmar: (id, pedido) => executar('acao', id, pedido),
    desfazer: (id, pedido) => executar('desfazer', id, pedido)
  }
}

module.exports = { criarServico, ErroOperacao }
