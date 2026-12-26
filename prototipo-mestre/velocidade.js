'use strict'
// Teste de velocidade: refaz pedidos de uma partida gravada e mede tempo e custo em cada rota e esforço. Pago, com teto próprio.
// Não é partida: nada é jogado, e as respostas ficam em cópia fechada para comparar depois.
// Preparar, sem gasto: node velocidade.js <partida.mesa> <pasta-da-aventura> <destino.json> <falas, como 4,8,11,14>
// Depois: node empacotar.js <destino.json> <arquivo.js> --velocidade
const fs = require('node:fs')
const path = require('node:path')
const { iniciar, passo, abrir, fechar } = require('./mesa')
const { mensagens, executarLista, mostrar, ferramentas } = require('./mestre')
const { cotar, criarIA, modelo } = require('./ia')
const { dolar, pedirChave, perguntar, explicar } = require('./terminal')

const teto = 0.08
const metaPorFala = 20000
const combinacoes = [
  { id: 'normal, médio', rota: 'openai', esforco: 'medium' },
  { id: 'normal, baixo', rota: 'openai', esforco: 'low' },
  { id: 'rápida, médio', rota: 'openai/fast', esforco: 'medium' },
  { id: 'rápida, baixo', rota: 'openai/fast', esforco: 'low' }
]
// Só deste teste: a rota rápida passa do preço máximo do jogo, que continua o mesmo em ia.js.
const precoDoTeste = { entrada: 0.25e-6, saida: 1e-6 }

// O motor como estava antes da fala `n`, contando de 1. Falas desfeitas entram e saem da conta.
function motorAntes(p, n) {
  const alvo = p.turnos.slice(0, n - 1).reduce((s, t) => s + t.feitos, 0)
  const m = iniciar(p.motor.historiaInicial ?? p.motor.historia, p.motor.semente)
  let vivas = 0
  let achado = alvo ? null : structuredClone(m)
  for (const r of p.motor.registro) {
    if (r.cmd.tipo === 'historia') break
    passo(m, r.cmd, r.hora)
    if (r.resultado === 'feito') vivas += r.cmd.tipo === 'desfazer' ? -1 : 1
    if (vivas === alvo) achado = structuredClone(m)
  }
  if (!achado) throw new Error('Não achei o começo da fala ' + n + '. Escolha falas do primeiro dia.')
  return achado
}

// Cada fala rende dois pedidos, como no jogo: agir e, com a resposta do motor, narrar.
function montar(p, mestre, falas) {
  return falas.flatMap(n => {
    const t = p.turnos[n - 1]
    const partida = motorAntes(p, n)
    const agir = mensagens({ aventura: mestre, anteriores: [{ j: null, m: p.abertura }, ...p.turnos.slice(0, n - 1)], partida, fala: t.j })
    const comandos = t.chamadas.map(c => c.comando)
    if (!comandos.length) throw new Error('A fala ' + n + ' não usou o motor. Escolha outra.')
    const narrar = [...agir,
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'motor', arguments: JSON.stringify({ comandos }) } }] },
      { role: 'tool', tool_call_id: 'c1', content: mostrar(executarLista(partida, comandos)) }]
    return [{ fala: n, passo: 'agir', mensagens: agir }, { fala: n, passo: 'narrar', mensagens: narrar }]
  })
}

// Uma hora ruim pega as quatro combinações, e cada uma sai tantas vezes em primeiro quanto as outras.
const ordem = pedidos => pedidos.flatMap((pedido, i) => combinacoes.map((_, c) => ({ pedido, combinacao: combinacoes[(c + i) % combinacoes.length] })))

async function medir({ dados, chave, precos, caixa, buscar, salvar = () => {}, dizer = () => {} }) {
  const medidas = []
  const lista = ordem(dados.pedidos)
  for (const [i, { pedido, combinacao }] of lista.entries()) {
    const medida = { fala: pedido.fala, passo: pedido.passo, combinacao: combinacao.id }
    // Sem repetir: um "sem vaga" é parte do que se quer medir.
    const ia = criarIA({ chave, preco: precos[combinacao.rota], caixa, buscar, esforco: combinacao.esforco, tentativas: 1 })
    const antes = caixa.itens.length
    try { medida.resposta = await ia.pedir({ mensagens: pedido.mensagens, ferramentas }) } catch (erro) { medida.falha = erro.message }
    const item = caixa.itens[antes]
    if (item) Object.assign(medida, { ms: item.ms, custo: item.custo ?? item.reserva, tokens: item.tokens, ferramentas: item.ferramentas })
    medidas.push(medida)
    salvar(medidas)
    dizer((i + 1) + ' de ' + lista.length + ' · ' + combinacao.id + ' · ' + (medida.falha ? explicar({ message: medida.falha }) ?? medida.falha : (medida.ms / 1000).toFixed(1) + ' s'))
    // Teto, chave ou saldo: as próximas falhariam igual.
    if (['TETO', 'HTTP_401', 'HTTP_402', 'HTTP_403'].includes(medida.falha)) break
  }
  return medidas
}

const mediana = v => { const o = [...v].sort((a, b) => a - b); const i = o.length >> 1; return o.length ? (o.length % 2 ? o[i] : (o[i - 1] + o[i]) / 2) : null }

function resumir(medidas) {
  return combinacoes.map(({ id }) => {
    const suas = medidas.filter(m => m.combinacao === id && m.falha !== 'TETO')
    const certas = suas.filter(m => !m.falha)
    // Uma fala custa agir mais narrar. Só conta quando as duas chegaram.
    const falas = certas.filter(m => m.passo === 'agir').flatMap(a => { const n = certas.find(m => m.passo === 'narrar' && m.fala === a.fala); return n ? [{ ms: a.ms + n.ms, custo: a.custo + n.custo }] : [] })
    const ms = falas.map(f => f.ms)
    return { id, pedidos: suas.length, falhas: suas.length - certas.length, falas: falas.length,
      chamada: mediana(certas.map(m => m.ms)), fala: mediana(ms), pior: ms.length ? Math.max(...ms) : null,
      custoFala: falas.length ? falas.reduce((s, f) => s + f.custo, 0) / falas.length : null,
      raciocinio: mediana(certas.map(m => m.tokens?.raciocinio).filter(Number.isFinite)),
      outraFerramenta: certas.filter(m => m.ferramentas[0] !== (m.passo === 'agir' ? 'motor' : 'narrar')).length }
  })
}

const s = ms => ms === null ? 'sem medida' : (ms / 1000).toFixed(1).replace('.', ',') + ' s'
const linha = r => r.id + ': ' + s(r.fala) + ' por fala de duas chamadas (pior ' + s(r.pior) + ', ' + r.falas + ' falas), ' + s(r.chamada) + ' por chamada, ' +
  (r.custoFala === null ? '' : dolar(r.custoFala * 60, 3) + ' em 60 falas, ') + 'raciocínio ' + (r.raciocinio ?? 'não informado') + ' tokens, ' + r.falhas + ' falhas, ' + r.outraFerramenta + ' com outra ferramenta' +
  (r.fala === null ? '' : r.fala <= metaPorFala ? '. Dentro de 20 s' : '. Acima de 20 s')

async function principal({ dados, pasta }) {
  const destino = path.join(pasta, 'NÃO ABRA - velocidade.mesa')
  if (fs.existsSync(destino)) throw new Error('Este teste já rodou: ' + destino + '. Ele só vale uma vez. Nada foi gasto agora.')
  const precos = {}
  for (const rota of new Set(combinacoes.map(c => c.rota))) precos[rota] = await cotar(fetch, { rotas: [rota], maximo: precoDoTeste })
  console.log('\nLimiar, teste de velocidade\nModelo: GPT-6 Luna (' + modelo + '), ' + ordem(dados.pedidos).length + ' chamadas em ' + combinacoes.length + ' combinações intercaladas.')
  console.log('O programa para sozinho em ' + dolar(teto, 2) + '.')
  const chave = await pedirChave()
  if (!/^sk-or-/.test(chave)) throw new Error('Isso não parece uma chave da OpenRouter (ela começa com sk-or-). Nada foi gasto.')
  if (!process.argv.includes('--sim') && !['s', 'sim'].includes(await perguntar('Começar o teste pago? (s/n) '))) throw new Error('Cancelado. Nada foi gasto.')
  const caixa = { teto, itens: [] }
  const salvar = medidas => fs.writeFileSync(destino, fechar({ tipo: 'limiar-velocidade', versao: dados.versao, modelo, precos, caixa, medidas }))
  // O arquivo nasce antes da primeira chamada: se o programa cair no meio, ele não recomeça pagando de novo.
  salvar([])
  const medidas = await medir({ dados, chave, precos, caixa, salvar, dizer: t => console.log(t) })
  const { gasto } = criarIA({ chave, preco: null, caixa })
  console.log('\n' + resumir(medidas).map(linha).join('\n'))
  console.log('\nGasto: ' + dolar(gasto(), 4) + '. As respostas estão fechadas em:\n\n  ' + destino)
}

if (require.main === module) {
  const [partida, pasta, destino, falas] = process.argv.slice(2)
  const { lerAventura } = require('./empacotar')
  const pedidos = montar(abrir(fs.readFileSync(partida, 'utf8')), lerAventura(pasta).mestre, falas.split(',').map(Number))
  fs.writeFileSync(destino, JSON.stringify({ pedidos }))
  console.log(destino + ' · ' + pedidos.length + ' pedidos, ' + ordem(pedidos).length + ' chamadas')
}

module.exports = { principal, montar, motorAntes, ordem, medir, resumir, linha, combinacoes, teto }
