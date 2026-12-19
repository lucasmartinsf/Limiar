'use strict'

// Rede falsa dos testes do executor real da BENCH.01. Roda dentro da ponte, antes do adaptador real, e responde como
// o OpenRouter sem sair da máquina. A resposta de referência vem do caso público cuja frase chegou ao intérprete (sem
// o prefixo das baterias sintéticas). `cenario.modos[modelo]` força: esquema, truncar, fallback, semCusto, demora,
// trava ou uma das falhas HTTP abaixo (erro, limite, limiteComUso, limiteOutro, erroComUso, erroIlegivel,
// autenticacao, saldo, proibido);
// `cenario.saidas['modelo|frase']` força uma saída; `cenario.desviar` troca o endereço dentro da thread.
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
  if (cenario.desviar) process.env.LIMIAR_OPENROUTER_URL = cenario.desviar
  globalThis.fetch = async (url, opcoes = {}) => {
    const u = new URL(String(url))
    // Substitui o fetch da thread inteira: nenhum pedido sai da máquina, nem para o endereço aprovado.
    if (u.hostname !== 'openrouter.ai') throw new Error('Endereço inesperado no teste: ' + u.hostname)
    const corpo = JSON.parse(opcoes.body)
    const modo = cenario.modos?.[corpo.model] ?? 'ok'
    // demora: nenhuma resposta até o corte da ponte (tempo esgotado). trava: ignora o corte, e a thread não responde.
    if (modo === 'demora') {
      return new Promise((_, rejeitar) => opcoes.signal.addEventListener('abort',
        () => rejeitar(opcoes.signal.reason), { once: true }))
    }
    if (modo === 'trava') return new Promise(() => {})
    // Falhas HTTP (BENCH.01.2): o status e o corpo de cada uma.
    const falhas = {
      erro: [503, { error: { code: 503, message: 'indisponível' } }],
      limite: [429, { error: { code: 429, message: 'rate-limited upstream',
        metadata: { provider_name: cenario.provedores?.[corpo.model] ?? null } } }],
      limiteComUso: [429, { error: { code: 429, message: 'rate-limited upstream',
        metadata: { provider_name: cenario.provedores?.[corpo.model] ?? null, usage: { prompt_tokens: 900 } } } }],
      limiteOutro: [429, { error: { code: 429, message: 'rate-limited', metadata: { provider_name: 'Outro' } } }],
      erroComUso: [502, { error: { code: 502, message: 'falhou depois' }, usage: { prompt_tokens: 10, cost: 0.001 } }],
      erroIlegivel: [502, '<html>Bad Gateway</html>'],
      autenticacao: [401, { error: { code: 401, message: 'chave inválida' } }],
      saldo: [402, { error: { code: 402, message: 'créditos insuficientes' } }],
      proibido: [403, { error: { code: 403, message: 'moderação' } }]
    }
    if (falhas[modo]) {
      const [status, corpoErro] = falhas[modo]
      return new Response(typeof corpoErro === 'string' ? corpoErro : JSON.stringify(corpoErro), { status })
    }
    const { texto } = JSON.parse(corpo.messages.at(-1).content)
    const forcada = cenario.saidas?.[corpo.model + '|' + texto]
    const conteudo = JSON.stringify(forcada ?? (modo === 'esquema' ? { primeiro: null } : referencia(texto)))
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
