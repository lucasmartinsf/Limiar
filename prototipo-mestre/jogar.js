'use strict'
// Versão mínima: página local em que o jogador conversa com o mestre. Roda no PC dele, com a chave dele.
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { randomBytes } = require('node:crypto')
const { criarPartida, salvar, carregar, jogarFala, desfazer, vista } = require('./partida')
const { cotar, criarIA, modelo } = require('./ia')
const { dolar, pedirChave, perguntar, explicar } = require('./terminal')

// Teto do arquivo da partida inteira, somando as sessões. O da semana, US$ 1,00, é de Lucas.
const teto = 0.30
// LIMIAR_TETO só serve para baixar o teto, por exemplo num ensaio.
// A aventura também pode trazer um teto menor, combinado com quem joga.
const tetoDaVez = daAventura => Math.min(teto, ...[Number(process.env.LIMIAR_TETO), Number(daAventura)].filter(v => v > 0))
const falaMaxima = 2000
// Sempre a mesma porta, para o navegador guardar a frase e a aparência de um dia para o outro.
const portaFixa = 47821

function servir({ p, aventura, pedir, guardar, pagina, ensaio = false, porta = 0, emOutraJanela = () => false, erroNoTerminal = console.error }) {
  const segredo = randomBytes(12).toString('hex')
  let ocupado = false
  const servidor = http.createServer((req, res) => {
    const json = (codigo, x) => { res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(x)) }
    const raiz = '/' + segredo
    if (req.headers.host !== '127.0.0.1:' + servidor.address().port || (req.url !== raiz && !req.url.startsWith(raiz + '/'))) { res.writeHead(404); return res.end() }
    const rota = req.url.slice(raiz.length)
    if (req.method === 'GET' && rota === '') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      return res.end(pagina.replace('/*ENSAIO*/false', String(ensaio)))
    }
    if (req.method === 'GET' && rota === '/estado') return json(200, { ...vista(p), ocupado })
    if (req.method !== 'POST' || !['/fala', '/desfazer'].includes(rota)) { res.writeHead(404); return res.end() }
    let corpo = ''
    req.setEncoding('utf8')
    req.on('data', d => { corpo += d; if (corpo.length > 20000) req.destroy() })
    req.on('end', async () => {
      let v = null
      try { v = JSON.parse(corpo) } catch {}
      const fala = typeof v?.fala === 'string' ? v.fala.trim() : ''
      if (ocupado) return json(409, { erro: 'O mestre ainda está respondendo.' })
      // Duas janelas na mesma partida: a mais velha apagaria o que a outra salvou.
      if (emOutraJanela()) return json(400, { erro: 'Esta partida foi aberta em outra janela do programa. Continue na página de lá, ou feche as duas e abra o jogo de novo. Nada foi enviado.' })
      // Um clique repetido ou uma aba velha não joga de novo.
      if (v?.n !== vista(p).n) return json(409, { erro: 'A partida já andou.', ...vista(p) })
      if (rota === '/fala' && (!fala || fala.length > falaMaxima)) return json(400, { erro: 'Escreva de 1 a ' + falaMaxima + ' letras.' })
      ocupado = true
      try {
        if (rota === '/desfazer') {
          if (!desfazer(p)) return json(400, { erro: 'Não dá para voltar mais.' })
        } else await jogarFala({ p, aventura, fala, pedir })
        guardar()
        json(200, vista(p))
      } catch (erro) {
        const motivo = explicar(erro)
        if (!motivo) erroNoTerminal(erro)
        guardar()
        json(502, { erro: (motivo ?? 'O programa falhou.') + ' Nada mudou na partida. Você pode mandar de novo.' })
      } finally { ocupado = false }
    })
  })
  return new Promise((r, falha) => {
    servidor.once('error', erro => {
      if (!porta || !['EADDRINUSE', 'EACCES'].includes(erro.code)) return falha(erro)
      servidor.listen(0, '127.0.0.1')
    })
    servidor.once('listening', () => r({ url: 'http://127.0.0.1:' + servidor.address().port + '/' + segredo, servidor, outraPorta: Boolean(porta) && servidor.address().port !== porta }))
    servidor.listen(porta, '127.0.0.1')
  })
}

async function principal({ dados: aventura, pagina, pasta, ensaio = null }) {
  const arquivo = path.join(pasta, ensaio ? 'partida-ensaio.mesa' : 'partida.mesa')
  const existe = fs.existsSync(arquivo)
  const p = existe ? carregar(arquivo, aventura) : criarPartida(aventura)
  p.caixa.teto = tetoDaVez(aventura.teto)
  // Cada vez que o programa abre, com quantas falas a partida tinha. Prova a retomada.
  ;(p.aberturas ??= []).push({ quando: new Date().toISOString(), falas: p.turnos.length })
  let salvo
  const guardar = () => { salvar(arquivo, p); salvo = fs.readFileSync(arquivo) }
  const emOutraJanela = () => fs.existsSync(arquivo) && !fs.readFileSync(arquivo).equals(salvo)
  let pedir = ensaio
  let gasto = () => 0
  console.log('\nLimiar, protótipo do mestre · ' + aventura.titulo)
  console.log(existe ? 'Continuando a partida salva, com ' + p.turnos.length + ' falas.' : 'Partida nova.')
  if (!ensaio) {
    const preco = await cotar()
    console.log('Modelo: GPT-6 Luna (' + modelo + ', rota ' + preco.tag + ')')
    console.log('Preço de agora: ' + dolar(preco.prompt * 1e6, 3) + ' por milhão de tokens lidos e ' + dolar(preco.completion * 1e6, 3) + ' por milhão escritos')
    const chave = await pedirChave()
    if (!/^sk-or-/.test(chave)) throw new Error('Isso não parece uma chave da OpenRouter (ela começa com sk-or-). Nada foi gasto.')
    ;({ pedir, gasto } = criarIA({ chave, preco, caixa: p.caixa, salvar: guardar }))
    console.log('Gasto nesta partida até agora: ' + dolar(gasto(), 4) + '. O programa para sozinho em ' + dolar(p.caixa.teto, 2) + '.')
    if (!['s', 'sim'].includes(await perguntar('Cada fala é paga. Começar? (s/n) '))) throw new Error('Cancelado. Nada foi gasto agora.')
  }
  guardar()
  const { url, servidor, outraPorta } = await servir({ p, aventura, pedir, guardar, pagina, ensaio: Boolean(ensaio), porta: portaFixa, emOutraJanela })
  if (outraPorta) console.log('\nAtenção: o programa parece já estar aberto em outra janela. Feche uma das duas antes de jogar, para uma não gravar por cima da outra.')
  console.log('\nAbra este endereço no navegador para jogar:\n\n  ' + url + '\n\nCada fala fica salva. Para parar, aperte Ctrl+C aqui. Para continuar outro dia, rode o mesmo comando.')
  process.once('SIGINT', () => {
    console.log('\nPartida salva em:\n\n  ' + arquivo + '\n\nGasto total: ' + dolar(gasto(), 4))
    servidor.close(); servidor.closeAllConnections(); process.exit(0)
  })
  return { url, servidor, p }
}

module.exports = { principal, servir, teto, tetoDaVez }
