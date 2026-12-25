'use strict'
// Dia 1: o modelo barato responde a oito cenas, e o jogador compara às cegas com respostas de referência já prontas.
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { randomInt, randomBytes } = require('node:crypto')
const { turno } = require('./mestre')
const { cotar, criarIA, modelo, esforco } = require('./ia')

const teto = 0.10
// Regra fixada antes de qualquer resposta paga. Não mudar depois de ver resultado.
const regra = { derrotas: 7, estragos: 3 }
const dolar = (v, casas) => 'US$ ' + v.toFixed(casas).replace('.', ',')
const doModelo = ['SEM_NARRACAO', 'CORTADA']

async function responder({ dados, pedir, andamento, salvar, dizer }) {
  for (const [i, cena] of dados.cenas.entries()) {
    if (andamento.respostas[cena.id]) continue
    dizer('Cena ' + (i + 1) + ' de ' + dados.cenas.length + '...')
    const inicio = Date.now()
    const partida = structuredClone(cena.partida)
    let r
    try {
      r = await turno({ aventura: dados.aventura, anteriores: cena.anteriores, partida, fala: cena.fala, pedir })
    } catch (erro) {
      if (!doModelo.includes(erro.message)) throw erro
      r = { texto: '(O mestre não conseguiu responder.)', numeros: [], chamadas: [], comandos: [], falha: erro.message }
    }
    andamento.respostas[cena.id] = { ...r, ms: Date.now() - inicio }
    salvar()
  }
}

// Metade das cenas mostra o modelo barato primeiro, em ordem sorteada.
function sortear(ids) {
  const lados = ids.map((_, i) => i % 2 ? 'B' : 'A')
  for (let i = lados.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[lados[i], lados[j]] = [lados[j], lados[i]]
  }
  return Object.fromEntries(ids.map((id, i) => [id, lados[i]]))
}

function apurar(ids, lados, votos) {
  const r = { venceu: 0, perdeu: 0, igual: 0, estragoBarato: 0, estragoReferencia: 0 }
  for (const id of ids) {
    const v = votos[id]
    if (v.prefere === 'igual') r.igual++
    else r[v.prefere === lados[id] ? 'venceu' : 'perdeu']++
    for (const lado of v.estraga) r[lado === lados[id] ? 'estragoBarato' : 'estragoReferencia']++
  }
  r.parar = r.perdeu >= regra.derrotas || r.estragoBarato >= regra.estragos
  return r
}

function votosValidos(ids, votos) {
  return votos && ids.every(id => ['A', 'B', 'igual'].includes(votos[id]?.prefere) && Array.isArray(votos[id].estraga) &&
    votos[id].estraga.every(x => ['A', 'B'].includes(x)) && new Set(votos[id].estraga).size === votos[id].estraga.length)
}

function paraPagina(dados, andamento) {
  return dados.cenas.map(c => {
    const barato = andamento.respostas[c.id]
    const referencia = dados.referencias[c.id]
    const [a, b] = andamento.lados[c.id] === 'A' ? [barato, referencia] : [referencia, barato]
    const ver = r => ({ texto: r.texto, numeros: r.numeros })
    return { id: c.id, inventada: c.origem === 'inventada', anterior: c.anteriores.at(-1).m, fala: c.fala, A: ver(a), B: ver(b) }
  })
}

function servir({ dados, andamento, salvar, pagina, destino, ensaio = false, porta = 0 }) {
  const ids = dados.cenas.map(c => c.id)
  const segredo = randomBytes(12).toString('hex')
  let concluir
  const fim = new Promise(r => { concluir = r })
  const servidor = http.createServer((req, res) => {
    const responderJson = (codigo, x) => { res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(x)) }
    if (req.headers.host !== '127.0.0.1:' + servidor.address().port || !req.url.startsWith('/' + segredo)) { res.writeHead(404); return res.end() }
    if (req.method === 'GET') {
      const cenas = JSON.stringify(paraPagina(dados, andamento)).replace(/</g, '\\u003c')
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      return res.end(pagina.replace('/*CENAS*/[]', () => cenas).replace('/*ENSAIO*/false', String(ensaio)))
    }
    let corpo = ''
    req.on('data', d => { corpo += d; if (corpo.length > 100000) req.destroy() })
    req.on('end', () => {
      let v
      try { v = JSON.parse(corpo) } catch {}
      if (!votosValidos(ids, v?.votos)) return responderJson(400, { erro: 'Faltou escolher em alguma cena.' })
      // O primeiro envio vale. Reabrir a página depois de ver o resultado não muda o voto.
      if (!andamento.votos) {
        andamento.votos = Object.fromEntries(ids.map(id => [id, v.votos[id]]))
        andamento.comentario = String(v.comentario ?? '').slice(0, 2000)
        andamento.resultado = apurar(ids, andamento.lados, andamento.votos)
        salvar()
        fs.writeFileSync(destino, JSON.stringify({ tipo: 'limiar-dia1', ensaio, regra, modelo, esforco, versao: dados.versao, ...andamento }, null, 1))
      }
      responderJson(200, { resultado: andamento.resultado, lados: andamento.lados, arquivo: destino })
      concluir()
    })
  })
  return new Promise(r => servidor.listen(porta, '127.0.0.1', () => r({ url: 'http://127.0.0.1:' + servidor.address().port + '/' + segredo, fim, servidor })))
}

function pedirChave() {
  if (process.env.LIMIAR_OPENROUTER_KEY) {
    console.log('Usando a chave que já está nesta janela (LIMIAR_OPENROUTER_KEY).')
    return Promise.resolve(process.env.LIMIAR_OPENROUTER_KEY.trim())
  }
  if (!process.stdin.isTTY) throw new Error('Rode este arquivo direto no PowerShell, para digitar a chave.')
  process.stdout.write('Cole a chave da OpenRouter e aperte Enter (ela não aparece na tela): ')
  return new Promise((resolve, reject) => {
    let texto = ''
    const { stdin } = process
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const terminar = () => { stdin.setRawMode(false); stdin.pause(); stdin.off('data', ler); process.stdout.write('\n') }
    function ler(pedaco) {
      for (const c of pedaco) {
        if (c === '\u0003') { terminar(); return reject(new Error('Cancelado. Nada foi gasto.')) }
        if (c === '\r' || c === '\n') {
          if (!texto.trim()) continue
          terminar()
          return resolve(texto.trim())
        }
        if (c === '\u007f' || c === '\b') texto = texto.slice(0, -1)
        else if (c >= ' ') texto += c
      }
    }
    stdin.on('data', ler)
  })
}

function perguntar(texto) {
  const rl = require('node:readline').createInterface({ input: process.stdin, output: process.stdout })
  return new Promise(r => rl.question(texto, x => { rl.close(); r(x.trim().toLowerCase()) }))
}

const explicar = {
  TETO: 'O teto do teste foi atingido, e o programa parou.', HTTP_401: 'A OpenRouter não aceitou a chave.',
  HTTP_402: 'A conta da OpenRouter está sem saldo.', TEMPO: 'O modelo demorou demais.', REDE: 'A conexão falhou.'
}

async function principal({ dados, pagina, pasta, ensaio = null }) {
  const arquivo = path.join(pasta, ensaio ? 'dia1-ensaio-andamento.json' : 'dia1-andamento.json')
  const destino = path.join(pasta, ensaio ? 'dia1-ensaio-resultado.json' : 'dia1-resultado.json')
  const ids = dados.cenas.map(c => c.id)
  let andamento = { inicio: new Date().toISOString(), caixa: { teto, itens: [] }, respostas: {}, lados: sortear(ids), votos: null }
  if (fs.existsSync(arquivo)) {
    andamento = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
    if (andamento.versao !== dados.versao) throw new Error('Há um andamento de outra versão do teste em ' + arquivo + '. Mova esse arquivo antes de continuar.')
    andamento.caixa.teto = teto
  }
  andamento.versao = dados.versao
  const salvar = () => { fs.writeFileSync(arquivo + '.tmp', JSON.stringify(andamento)); fs.renameSync(arquivo + '.tmp', arquivo) }
  const falta = ids.filter(id => !andamento.respostas[id]).length
  if (falta) {
    let pedir = ensaio
    let gasto = () => 0
    if (!ensaio) {
      const preco = await cotar()
      console.log('\nLimiar, dia 1: teste do modelo barato')
      console.log('Modelo: GPT-6 Luna (' + modelo + ', rota ' + preco.tag + ')')
      console.log('Preço de agora: ' + dolar(preco.prompt * 1e6, 3) + ' por milhão de tokens lidos e ' + dolar(preco.completion * 1e6, 3) + ' por milhão escritos')
      console.log('Este teste para sozinho em ' + dolar(teto, 2) + '. O esperado é menos de US$ 0,03.\n')
      const chave = await pedirChave()
      if (!/^sk-or-/.test(chave)) throw new Error('Isso não parece uma chave da OpenRouter (ela começa com sk-or-). Nada foi gasto.')
      if (!['s', 'sim'].includes(await perguntar('Começar o teste pago? (s/n) '))) throw new Error('Cancelado. Nada foi gasto.')
      ;({ pedir, gasto } = criarIA({ chave, preco, caixa: andamento.caixa, salvar }))
    }
    try {
      await responder({ dados, pedir, andamento, salvar, dizer: t => console.log(t) })
    } catch (erro) {
      const motivo = explicar[erro.message] ?? (/^HTTP_/.test(erro.message) ? 'A OpenRouter respondeu com erro ' + erro.message.slice(5) + '.' : erro.message)
      throw new Error(motivo + ' Gasto contado até aqui: ' + dolar(gasto(), 4) + '. As cenas prontas foram guardadas; rode de novo para continuar.')
    }
    console.log('Pronto. Gasto: ' + dolar(gasto(), 4))
  }
  const { url, fim, servidor } = await servir({ dados, andamento, salvar, pagina, destino, ensaio: Boolean(ensaio) })
  console.log('\nAbra este endereço no navegador para comparar as respostas:\n\n  ' + url + '\n\nDeixe esta janela aberta até terminar.')
  await fim
  console.log('\nVotos guardados. Mande este arquivo na conversa:\n\n  ' + destino + '\n')
  setTimeout(() => { servidor.close(); servidor.closeAllConnections() }, 3000)
}

module.exports = { principal, responder, sortear, apurar, votosValidos, servir, paraPagina, regra, teto }
