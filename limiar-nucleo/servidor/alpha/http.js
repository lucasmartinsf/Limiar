'use strict'

const http = require('node:http')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { ErroOperacao } = require('../campanhas')
const { abrir } = require('./disco')
const { configurar } = require('./orcamento')
const { servico } = require('./sessoes')

const raiz = path.join(__dirname, '../../armazenamento/alpha')

async function ler(req, host) {
  const invalido = new ErroOperacao(400, 'pedido_invalido')
  if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json') {
    throw invalido
  }
  const partes = []
  let n = 0
  for await (const parte of req) {
    n += parte.length
    if (n > 8192) throw invalido
    partes.push(parte)
  }
  try { return JSON.parse(Buffer.concat(partes)) } catch { throw invalido }
}

function servidor({ modo, ordem, diretorio = raiz, mock } = {}) {
  const politica = configurar(modo, ordem)
  const disco = abrir(path.join(diretorio, modo))
  const alpha = servico(disco, politica, mock)
  const paginas = new Map()
  const recursosAlpha = ['alpha-feedback.js', 'alpha-feedback.css', 'alpha-relatorio.js', 'alpha-relatorio.css']
  for (const nome of ['index.html', 'jogo.js', 'tema.css', 'alpha.js', 'alpha.css', ...recursosAlpha]) {
    let corpo = readFileSync(path.join(__dirname, '../../interface', nome), 'utf8')
    const tipo = { '.html': 'html', '.css': 'css', '.js': 'javascript' }[path.extname(nome)]
    if (tipo === 'html') {
      const recursos = '<link rel="stylesheet" href="/alpha.css"><script defer src="/alpha.js"></script>'
      const painel = recursosAlpha.map(nome => nome.endsWith('.css')
        ? '<link rel="stylesheet" href="/' + nome + '">'
        : '<script defer src="/' + nome + '"></script>').join('')
      corpo = corpo.replace('<script defer', painel + recursos + '<script defer')
    }
    paginas.set(tipo === 'html' ? '/' : '/' + nome, { corpo, tipo })
  }

  const app = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const csp = "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
    res.setHeader('Content-Security-Policy', csp)
    function enviar(status, dados) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(dados))
    }
    try {
      const host = '127.0.0.1:' + req.socket.localPort
      if (req.headersDistinct.host?.length !== 1 || req.headers.host !== host) return enviar(400, { erro: 'host' })
      const pagina = paginas.get(req.url)
      const caminho = /^\/campanhas\/([a-f0-9]{64})(?:\/([a-z]+))?$/.exec(req.url)
      if (req.method === 'GET') {
        if (pagina) {
          res.writeHead(200, { 'Content-Type': 'text/' + pagina.tipo + '; charset=utf-8' })
          return res.end(pagina.corpo)
        }
        if (req.url === '/campanhas') return enviar(200, alpha.menu())
        if (caminho && !caminho[2]) return enviar(200, await alpha.carregar(caminho[1]))
      } else if (req.method === 'POST') {
        const p = await ler(req, host)
        if (req.url === '/campanhas') return enviar(200, await alpha.criar(p))
        if (caminho?.[2]) return enviar(200, await alpha.executar(caminho[1], caminho[2], p))
      }
      enviar(404, { erro: 'rota_inexistente' })
    } catch (erro) {
      if (erro instanceof ErroOperacao) return enviar(erro.status, { erro: erro.message })
      enviar(500, { erro: 'falha_interna' })
    }
  })
  app.on('close', disco.fechar)
  return app
}

if (require.main === module) {
  const modo = { '--mock': 'mock', '--openrouter': 'openrouter' }[process.argv[2]]
  const ordem = modo === 'openrouter' && JSON.parse(readFileSync(path.join(raiz, 'autorizacao.json'), 'utf8'))
  const app = servidor({ modo, ordem })
  app.listen(0, '127.0.0.1', () => console.log('Alpha · ' + modo + ' · http://127.0.0.1:' + app.address().port + '/'))
}

module.exports = { servidor }
