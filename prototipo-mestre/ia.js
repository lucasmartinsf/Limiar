'use strict'
// Cliente do OpenRouter com teto. Cada chamada reserva o pior caso antes de sair; o recibo troca a reserva pelo custo real.
// Sem recibo, a reserva inteira conta como gasta. A chave fica só na memória deste processo.
const base = 'https://openrouter.ai/api/v1'
const modelo = 'openai/gpt-6-luna'
// Trocar aqui muda a rota e o esforço do jogo inteiro. As rotas são tentadas em ordem ao abrir; depois, vale uma só.
// A rota barata (openai/flex) levou 52 s por fala no ensaio de 26/12. No teste de velocidade, esta levou 7 s.
const uso = { rotas: ['openai'], esforco: 'medium' }
const saidaMaxima = 6000
const precoMaximo = { entrada: 0.2e-6, saida: 1e-6 }
const dormir = ms => new Promise(r => setTimeout(r, ms))

// Catálogo público, sem chave e sem custo.
async function cotar(buscar = fetch, { rotas = uso.rotas, maximo = precoMaximo } = {}) {
  const r = await buscar(base + '/models/' + modelo + '/endpoints', { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error('Não consegui ler o catálogo público de preços (HTTP ' + r.status + ').')
  const lista = (await r.json()).data?.endpoints ?? []
  let instavel = false
  // A marca de falha (-2 ou -5) continua no catálogo depois que a rota volta: aí valem os últimos 5 minutos.
  const boa = x => x.status === 0 || ([-2, -5].includes(x.status) && x.uptime_last_5m >= 95)
  for (const tag of rotas) {
    const e = lista.find(x => x.tag === tag && ['tools', 'reasoning', 'max_tokens'].every(p => x.supported_parameters?.includes(p)))
    if (!e) continue
    if (!boa(e)) { instavel = true; continue }
    const entrada = Math.max(Number(e.pricing.prompt), Number(e.pricing.input_cache_write ?? 0))
    const saida = Math.max(Number(e.pricing.completion), Number(e.pricing.internal_reasoning ?? 0))
    const taxa = Number(e.pricing.request ?? 0)
    if (!(entrada > 0 && saida > 0 && taxa === 0)) continue
    if (entrada > maximo.entrada || saida > maximo.saida) throw new Error('O preço subiu além do combinado. Nada foi gasto.')
    return { tag, entrada, saida, prompt: Number(e.pricing.prompt), completion: Number(e.pricing.completion) }
  }
  throw new Error(instavel ? 'O serviço do modelo está instável agora. Nada foi gasto. Tente de novo em alguns minutos.' : 'O modelo não está disponível na rota combinada. Nada foi gasto.')
}

function criarIA({ chave, preco, caixa, salvar = () => {}, buscar = fetch, pausa = 8000, esforco = uso.esforco, tentativas = 3 }) {
  const gasto = () => caixa.itens.reduce((n, i) => n + (i.custo ?? i.reserva), 0)
  async function enviar({ mensagens, ferramentas, final, limite }) {
    limite?.contar()
    const corpo = JSON.stringify({
      model: modelo, messages: mensagens, tools: ferramentas, tool_choice: final ? { type: 'function', function: { name: 'narrar' } } : 'required', max_tokens: saidaMaxima,
      reasoning: { effort: esforco },
      provider: { only: [preco.tag], allow_fallbacks: false, require_parameters: true,
        max_price: { prompt: preco.prompt * 1e6, completion: preco.completion * 1e6 } }
    })
    // Cada byte vira no máximo um token.
    const reserva = Buffer.byteLength(corpo) * preco.entrada + saidaMaxima * preco.saida
    if (gasto() + reserva > caixa.teto) throw new Error('TETO')
    const item = { reserva, custo: null, ms: null, status: 'enviada' }
    caixa.itens.push(item)
    salvar()
    const inicio = Date.now()
    try {
      const r = await buscar(base + '/chat/completions', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
        headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' }, body: corpo })
      const j = await r.json().catch(() => null)
      if (!r.ok || j?.error || !j?.choices?.[0]?.message) {
        const codigo = r.ok ? Number(j?.error?.code) || 500 : r.status
        // 401, 402 e 403 são recusados antes de qualquer cobrança.
        if ([401, 402, 403].includes(codigo)) item.custo = 0
        throw Object.assign(new Error('HTTP_' + codigo), { repetir: ![400, 401, 402, 403].includes(codigo) })
      }
      if (Number.isFinite(j.usage?.cost) && j.usage.cost >= 0) item.custo = j.usage.cost
      item.tokens = { entrada: j.usage?.prompt_tokens, cache: j.usage?.prompt_tokens_details?.cached_tokens, saida: j.usage?.completion_tokens, raciocinio: j.usage?.completion_tokens_details?.reasoning_tokens }
      item.modelo = j.model
      item.status = 'ok'
      const { role, content, tool_calls, reasoning, reasoning_details } = j.choices[0].message
      item.ferramentas = (tool_calls ?? []).map(c => c.function?.name)
      if (j.choices[0].finish_reason === 'length') throw Object.assign(new Error('CORTADA'), { repetir: true })
      return { role, content, ...(tool_calls?.length && { tool_calls }), ...(reasoning_details ? { reasoning_details } : reasoning ? { reasoning } : {}) }
    } catch (erro) {
      item.status = /^(HTTP_\d+|CORTADA)$/.test(erro.message) ? erro.message : erro.name === 'TimeoutError' ? 'TEMPO' : 'REDE'
      throw Object.assign(new Error(item.status), { repetir: erro.repetir ?? ['TEMPO', 'REDE'].includes(item.status) })
    } finally {
      item.ms = Date.now() - inicio
      salvar()
    }
  }
  async function pedir(p) {
    for (let n = 1; ; n++) {
      try { return await enviar(p) } catch (erro) {
        if (!erro.repetir || n === tentativas) throw erro
        await dormir(pausa * n)
      }
    }
  }
  return { pedir, gasto }
}

module.exports = { cotar, criarIA, modelo, uso, saidaMaxima }
