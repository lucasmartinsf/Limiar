'use strict'

const http = require('node:http')
const { criarServico, ErroOperacao } = require('./campanhas')
const { presentes } = require('../nucleo/estado')

function projetar({ id, revisao, estado, situacao }) {
  const p = estado.personagem
  return {
    id, revisao, situacao,
    personagem: {
      id: p.id, local: p.local, pv: { atuais: p.pv.atuais, maximo: p.pv.maximo }, moedas: p.dinheiro.moedas,
      inventario: p.inventario.map(({ id, quantidade }) => ({ id, quantidade }))
    },
    presentes: presentes(estado).map(n => n.id)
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
      if (rota === '/campanhas') {
        if (req.method === 'GET') return enviar(200, { campanhas: await servico.listar() })
        if (req.method === 'POST') {
          const criada = await servico.criar(await lerPedido(req))
          return enviar(criada.situacao === 'confirmada' ? 201 : 200, projetar(criada))
        }
      }
      const caminho = /^\/campanhas\/([^/]+)(\/desfazer)?$/.exec(rota)
      if (caminho && !caminho[2] && req.method === 'GET') {
        return enviar(200, projetar(await servico.carregar(caminho[1])))
      }
      if (caminho?.[2] && req.method === 'POST') {
        return enviar(200, projetar(await servico.desfazer(caminho[1], await lerPedido(req))))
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
  servidor.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + servidor.address().port + '/campanhas'))
}

module.exports = { criarServidor }
