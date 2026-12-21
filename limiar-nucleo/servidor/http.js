'use strict'

const http = require('node:http')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { criarServico, ErroOperacao } = require('./campanhas')
const { presentes } = require('../nucleo/estado')
const acoes = require('../nucleo/acoes')
const combate = require('../nucleo/combate')
const jogada = require('../nucleo/jogada')
const referencias = require('../nucleo/referencias')
const { campos } = require('../nucleo/integridade')
const { criarInterprete } = require('./interprete')

function ofertas(a, e) {
  if (e.pendencia || e.combate) return []
  return acoes.ofertas(a, e).map(({ id, npc, preco, entrega }) => ({
    id, vendedor: a.npcs.find(n => n.id === npc).nome, preco,
    nome: entrega.item ? a.itens.find(i => i.id === entrega.item).nome : 'Hospedagem',
    unidades: entrega.quantidade ?? 1, servico: Boolean(entrega.direito)
  }))
}

function missoes(a, e) {
  const conhecidas = []
  for (const [id, m] of Object.entries(a.missoes)) {
    const fase = e.missoes[id]
    if (fase === m.oferta.de) continue
    conhecidas.push({
      id, nome: m.nome, fase, pedido: m.pedido, recompensa: m.recompensa.moedas,
      objetivoCumprido: acoes.cumpriu(e, m),
      aceitar: !e.pendencia && !e.combate && fase === m.aceite.de && presentes(e).some(n => n.id === m.npc),
      entregar: !e.pendencia && !e.combate && acoes.podeEntregar(e, m, fase)
    })
  }
  return conhecidas
}

// Entidades que Lia conhece, sem as palavras de correspondência usadas pelo servidor.
function publicas(r) {
  return Object.fromEntries(Object.entries(r).map(([k, lista]) => [k, lista.map(({ palavras, ...x }) => x)]))
}

// De onde Lia veio, pelos deslocamentos confirmados e não desfeitos. A prosa do histórico não é consultada.
// Só o intérprete recebe este campo, e só o contexto corrigido da R3.B o usa.
function origem(a, percurso) {
  if (!percurso?.length) return null
  const { id, nome } = a.locais.find(l => l.id === (percurso.length > 1 ? percurso[0] : a.inicio.local))
  return { id, nome }
}

function projetar(a, { id, revisao, estado, situacao, chat, podeDesfazer, proposta }) {
  const p = estado.personagem
  const local = a.locais.find(l => l.id === p.local)
  const regra = a.entrada.persuasao
  const livre = !estado.pendencia && !estado.combate
  return {
    id, revisao, situacao, podeDesfazer,
    ...(proposta && { proposta: { id: proposta.id, etapas: proposta.etapas, total: proposta.total } }),
    relogio: { dia: estado.relogio.dia, minuto: estado.relogio.minuto },
    hospedagem: estado.direitos[a.descanso.consumirDireito],
    descansoMinutos: livre && acoes.podeDescansar(a, estado) ? acoes.minutosDescanso : null,
    ofertas: ofertas(a, estado),
    missoes: missoes(a, estado),
    local: { nome: local.nome, descricao: acoes.descricao(a, estado) },
    combate: combate.opcoes(a, estado),
    saidas: livre ? acoes.caminhos(a, estado) : [],
    opcoes: livre ? acoes.opcoes(a, estado) : null,
    pendencia: estado.pendencia && { dado: regra.dado, bonus: p.pericias[regra.pericia].bonus },
    chat: chat.map(({ pedido, texto, teste, resultado, etapas, termos }) => ({
      pedido, texto, resultado, etapas: etapas?.map(p => ({ tipo: p.tipo, resultado: p.resultado })),
      teste: teste && { face: teste.face, bonus: teste.bonus, total: teste.total, sucesso: teste.sucesso },
      ...(termos && { termos: termos.map(({ oferta, quantidade, total }) => ({ oferta, quantidade, total })) })
    })),
    referencias: publicas(referencias.conhecidas(a, estado)),
    personagem: {
      id: p.id, local: p.local, pv: { atuais: p.pv.atuais, maximo: p.pv.maximo }, moedas: p.dinheiro.moedas,
      folego: { atual: p.recursos.folego.atual, maximo: p.recursos.folego.maximo },
      inventario: p.inventario.map(({ id, quantidade }) => {
        const item = a.itens.find(i => i.id === id)
        const equipado = item.slot && p.equipamento[item.slot] === id ? item.slot : null
        const usar = livre && (acoes.narrativo(item) ||
          (Boolean(item.uso) && p.pv.atuais < p.pv.maximo && quantidade >= item.uso.consumir))
        return { id, nome: item.nome, quantidade, equipado, usar }
      })
    },
    presentes: presentes(estado).map(n => {
      const { id, nome, papel } = a.npcs.find(perfil => perfil.id === n.id)
      return { id, nome, papel }
    })
  }
}

async function lerPedido(req) {
  const invalido = new ErroOperacao(400, 'pedido_invalido')
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') throw invalido
  const partes = []
  let tamanho = 0
  for await (const parte of req) {
    tamanho += parte.length
    if (tamanho > 4096) throw invalido
    partes.push(parte)
  }
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8'))
  } catch {
    throw invalido
  }
}

function criarServidor(servico = criarServico(), interpretar = criarInterprete()) {
  const a = servico.aventura
  // O botão Confirmar traz o ID da proposta que estava na tela. Qualquer outra não é a da revisão atual.
  const resolver = (e, rolar, acao, aberta) => {
    if (acao.tipo !== 'confirmar') return acoes.resolver(a, e, rolar, acao)
    if (aberta?.id !== acao.proposta) throw new ErroOperacao(409, 'proposta_vencida')
    return jogada.aceitar(a, e, rolar, aberta)
  }
  // Retentar a gravação no mesmo processo pode reutilizar a proposta validada.
  const pendentes = new Map()
  async function porTexto(id, pedido) {
    try {
      campos(pedido, ['operacao', 'revisao', 'texto'])
      const t = pedido.texto
      if (typeof t !== 'string' || !t.trim() || t.length > 500) throw Error()
    } catch {
      throw new ErroOperacao(400, 'texto_invalido')
    }
    const { operacao, revisao, texto } = pedido
    const chave = JSON.stringify([id, operacao, revisao, texto])
    // O aceite literal é decidido aqui, sob a trava da campanha e sem inferência. A saída do modelo não o alcança.
    // A pergunta de sim ou não (ALPHA.A2) também. A proposta comercial tem precedência e nunca coexiste com ela.
    let aceite = false
    const executar = (e, rolar, proposta, _, aberta, pergunta) => {
      if (aceite) return jogada.aceitar(a, e, rolar, aberta, texto)
      if (!proposta.resposta) return jogada.resolver(a, e, rolar, proposta, texto, aberta)
      if (pergunta?.id !== proposta.resposta) throw new ErroOperacao(409, 'proposta_vencida')
      return jogada.responder(a, e, rolar, pergunta, texto)
    }
    const preparar = async c => {
      aceite = Boolean(c.proposta) && jogada.aceiteTextual(texto)
      if (aceite) return { aceite: c.proposta.id }
      if (c.pergunta && jogada.aceiteTextual(texto)) return { resposta: c.pergunta.id }
      if (pendentes.has(chave)) return pendentes.get(chave)
      try {
        const visao = { ...projetar(a, { ...c, chat: c.chat.slice(-3) }), origem: origem(a, c.percurso) }
        const proposta = await interpretar(visao, texto, operacao)
        if (pendentes.size >= 64) pendentes.delete(pendentes.keys().next().value)
        pendentes.set(chave, proposta)
        return proposta
      } catch (erro) {
        throw new ErroOperacao(502, erro.message === 'INVALID' ? 'proposta_invalida' : 'provedor_indisponivel')
      }
    }
    const acao = { tipo: 'texto', texto }
    const r = await servico.texto(id, { operacao, revisao, acao }, preparar, executar)
    pendentes.delete(chave)
    return r
  }
  const paginas = new Map()
  const arquivos = [['index.html', 'text/html'], ['jogo.js', 'text/javascript'], ['tema.css', 'text/css']]
  for (const [arquivo, mime] of arquivos) {
    let conteudo = readFileSync(path.join(__dirname, '..', 'interface', arquivo))
    if (arquivo === 'index.html' && interpretar.provider === 'mock') {
      conteudo = conteudo.toString().replace('O que Lia faz?', 'Mock · frases de demonstração')
    }
    paginas.set(arquivo === 'index.html' ? '/' : '/' + arquivo, { mime, conteudo })
  }
  return http.createServer(async (req, res) => {
    function enviar(status, dados) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(dados))
    }
    try {
      const porta = req.socket.localPort
      const host = req.headers.host?.toLowerCase()
      const locais = ['127.0.0.1:' + porta, 'localhost:' + porta]
      if (req.headersDistinct.host?.length !== 1 || !locais.includes(host)) {
        return enviar(400, { erro: 'host_invalido' })
      }
      const rota = req.url.split('?')[0]
      if (req.method === 'GET' && paginas.has(rota)) {
        const { mime, conteudo } = paginas.get(rota)
        res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8', 'Cache-Control': 'no-store' })
        return res.end(conteudo)
      }
      if (rota === '/campanhas') {
        if (req.method === 'GET') return enviar(200, { campanhas: await servico.listar() })
        if (req.method === 'POST') {
          const criada = await servico.criar(await lerPedido(req))
          return enviar(criada.situacao === 'confirmada' ? 201 : 200, projetar(a, criada))
        }
      }
      const caminho = /^\/campanhas\/([^/]+)(\/desfazer|\/acao|\/pendencia|\/texto)?$/.exec(rota)
      if (caminho && !caminho[2] && req.method === 'GET') {
        return enviar(200, projetar(a, await servico.carregar(caminho[1])))
      }
      if (caminho?.[2] && req.method === 'POST') {
        const pedido = await lerPedido(req)
        if (caminho[2] === '/texto') return enviar(200, projetar(a, await porTexto(caminho[1], pedido)))
        if (caminho[2] === '/desfazer') return enviar(200, projetar(a, await servico.desfazer(caminho[1], pedido)))
        try {
          acoes.validar(pedido?.acao, caminho[2] === '/pendencia')
        } catch {
          throw new ErroOperacao(400, 'comando_invalido')
        }
        return enviar(200, projetar(a, await servico.confirmar(caminho[1], pedido, resolver)))
      }
      enviar(404, { erro: 'rota_inexistente' })
    } catch (erro) {
      if (erro instanceof ErroOperacao) return enviar(erro.status, { erro: erro.message })
      enviar(500, { erro: 'falha_interna' })
    }
  })
}

if (require.main === module) {
  const provider = process.env.LIMIAR_INTERPRETE || 'mock'
  if (!['mock', 'local'].includes(provider)) throw Error('Use mock ou local para jogar.')
  const model = provider === 'mock' ? 'mock' : process.env.LIMIAR_INTERPRETE_MODELO
  if (!model) throw Error('Defina LIMIAR_INTERPRETE_MODELO.')
  console.log('Intérprete', provider, model)
  const servidor = criarServidor(criarServico(), criarInterprete({ provider, model }))
  servidor.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + servidor.address().port + '/'))
}

module.exports = { criarServidor, projetar }
