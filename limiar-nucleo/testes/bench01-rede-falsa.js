'use strict'

// Rede falsa dos testes do executor real da BENCH.01. Roda dentro da ponte, antes do adaptador real, e responde como o
// OpenRouter sem sair da máquina: qualquer outro endereço é recusado. A resposta de referência vem do caso público
// cuja frase chegou ao intérprete (sem o prefixo das baterias sintéticas). `cenario.modos[modelo]` força: esquema,
// truncar, erro, fallback ou semCusto.
const r3 = require('../avaliacao/r3')
const q = require('../avaliacao/qa02')

const referencia = texto => {
  const frase = String(texto).replace(/^Sintético \d+: /, '')
  const caso = r3.acervo.casos.find(c => c.frase === frase)
  if (!caso) return { primeiro: null }
  return structuredClone(caso.referencia?.r3 ??
    q.montar(caso.leituras.find(l => l.etapas[0].acao !== 'confirmar') ?? caso.leituras[0]))
}

module.exports = (cenario = {}) => {
  globalThis.fetch = async (url, opcoes = {}) => {
    const u = new URL(String(url))
    if (u.hostname !== 'exemplo.test') throw new Error('Rede real recusada no teste: ' + u.hostname)
    const corpo = JSON.parse(opcoes.body)
    const modo = cenario.modos?.[corpo.model] ?? 'ok'
    if (modo === 'erro') {
      return new Response(JSON.stringify({ error: { code: 503, message: 'indisponível' } }), { status: 503 })
    }
    const { texto } = JSON.parse(corpo.messages.at(-1).content)
    const conteudo = JSON.stringify(modo === 'esquema' ? { primeiro: null } : referencia(texto))
    const raciocinio = corpo.reasoning ? 40 : 0
    const entrada = Math.ceil(opcoes.body.length / 4)
    const saida = Math.ceil(conteudo.length / 4) + raciocinio
    const p = corpo.provider.max_price
    const cost = modo === 'semCusto' ? undefined : (entrada * p.prompt + saida * p.completion) / 1e6 + p.request
    return new Response(JSON.stringify({ id: 'gen-teste', model: corpo.model,
      provider: modo === 'fallback' ? 'Outro Fornecedor' : cenario.provedores?.[corpo.model] ?? null,
      choices: [{ finish_reason: modo === 'truncar' ? 'length' : 'stop',
        message: { content: modo === 'truncar' ? conteudo.slice(0, 12) : conteudo } }],
      usage: { prompt_tokens: entrada, completion_tokens: saida, total_tokens: entrada + saida, cost,
        completion_tokens_details: { reasoning_tokens: raciocinio } } }),
    { status: 200, headers: { 'content-type': 'application/json' } })
  }
}
