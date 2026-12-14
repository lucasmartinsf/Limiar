'use strict'

const http = require('node:http')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { criarServico, ErroOperacao } = require('./campanhas')
const { presentes } = require('../nucleo/estado')
const acoes = require('../nucleo/acoes')
const combate = require('../nucleo/combate')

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

function projetar(a, { id, revisao, estado, situacao, chat, podeDesfazer }) {
  const p = estado.personagem
  const local = a.locais.find(l => l.id === p.local)
  const regra = a.entrada.persuasao
  const livre = !estado.pendencia && !estado.combate
  return {
    id, revisao, situacao, podeDesfazer,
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
    chat: chat.map(({ pedido, texto, teste }) => ({
      pedido, texto,
      teste: teste && { face: teste.face, bonus: teste.bonus, total: teste.total, sucesso: teste.sucesso }
    })),
    personagem: {
      id: p.id, local: p.local, pv: { atuais: p.pv.atuais, maximo: p.pv.maximo }, moedas: p.dinheiro.moedas,
      folego: { atual: p.recursos.folego.atual, maximo: p.recursos.folego.maximo },
      inventario: p.inventario.map(({ id, quantidade }) => {
        const item = a.itens.find(i => i.id === id)
        const equipado = item.slot && p.equipamento[item.slot] === id ? item.slot : null
        const usar = livre && Boolean(item.uso) && p.pv.atuais < p.pv.maximo &&
          quantidade >= item.uso.consumir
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

function criarServidor(servico = criarServico()) {
  const a = servico.aventura
  const resolver = (e, rolar, acao) => acoes.resolver(a, e, rolar, acao)
  const paginas = new Map()
  const arquivos = [['index.html', 'text/html'], ['jogo.js', 'text/javascript'], ['tema.css', 'text/css']]
  for (const [arquivo, mime] of arquivos) {
    const conteudo = readFileSync(path.join(__dirname, '..', 'interface', arquivo))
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
      const caminho = /^\/campanhas\/([^/]+)(\/desfazer|\/acao|\/pendencia)?$/.exec(rota)
      if (caminho && !caminho[2] && req.method === 'GET') {
        return enviar(200, projetar(a, await servico.carregar(caminho[1])))
      }
      if (caminho?.[2] && req.method === 'POST') {
        const pedido = await lerPedido(req)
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
  const servidor = criarServidor()
  servidor.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + servidor.address().port + '/'))
}

module.exports = { criarServidor }
