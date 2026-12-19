'use strict'

// Ponte da NÚCLEO.BENCH.01. O caminho de bench01.js (congelado na matriz aprovada) foi escrito para um provedor
// síncrono: ele lê a saída da chamada no mesmo instante. Esta thread roda o adaptador real do OpenRouter, sem cópia,
// e a thread principal espera o fim com Atomics.wait. Assim a execução real passa pelo mesmo caminho do ensaio, sem
// mudar uma linha do código congelado. Registra o corpo de cada envio e de cada retorno, nunca os cabeçalhos (a chave
// vai no cabeçalho), e o fornecedor que respondeu.
const { parentPort, workerData } = require('node:worker_threads')
const { createHash } = require('node:crypto')

// Só nos testes: troca a rede por uma resposta local antes de o adaptador ser carregado.
if (workerData.preparar) require(workerData.preparar)(workerData.cenario)
const { adapter } = require('../../ai/openrouter')

const sha256 = dados => createHash('sha256').update(dados).digest('hex')
const sinal = new Int32Array(workerData.sinal)
const porta = workerData.porta
let eventos = []
// Captura (BENCH.01.1): o adaptador monta o corpo do pedido, que é registrado com hash e nunca enviado. Serve para
// provar que uma rodada nova enviaria exatamente o que a rodada de origem enviou.
let captura = false

const enviar = globalThis.fetch
globalThis.fetch = async (url, opcoes = {}) => {
  // Só o destino aprovado. Outro endereço não sai: fica registrado e a chamada falha sem envio.
  if (!String(url).startsWith(workerData.origem + '/')) {
    eventos.push({ tipo: 'recusa_destino', motivo: 'endereço fora do aprovado; nada enviado' })
    throw new Error('CONFIG')
  }
  const corpo = typeof opcoes.body === 'string' ? opcoes.body : null
  if (captura) {
    eventos.push({ tipo: 'captura', hash: sha256(corpo ?? '') })
    throw new Error('CAPTURA')
  }
  eventos.push({ tipo: 'envio', url: String(url), metodo: opcoes.method ?? 'GET', hash: sha256(corpo ?? ''), corpo })
  const r = await enviar(url, opcoes)
  const texto = await r.clone().text()
  let j = null
  try {
    j = JSON.parse(texto)
  } catch {}
  eventos.push({ tipo: 'retorno', http: r.status, hash: sha256(texto), provedor: j?.provider ?? null,
    modelo: j?.model ?? null, corpo: texto })
  return r
}

const codigo = e => ['TimeoutError', 'AbortError'].includes(e?.name) ? 'TIMEOUT' : String(e?.message || 'PROVIDER')

parentPort.on('message', async ({ id, pedido, tempo, captura: capturar = false }) => {
  eventos = []
  captura = capturar === true
  const infos = []
  let resposta
  try {
    const r = await adapter.generate({ ...pedido, signal: AbortSignal.timeout(tempo), inspect: i => infos.push(i) })
    resposta = { ok: true, output: r.output, usage: r.usage, cost: r.cost }
  } catch (e) {
    resposta = { ok: false, sintaxe: e?.name === 'SyntaxError', mensagem: codigo(e) }
  }
  porta.postMessage({ id, ...resposta, infos, eventos })
  Atomics.store(sinal, 0, id)
  Atomics.notify(sinal, 0)
})
