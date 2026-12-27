'use strict'
// Bancada: vários modelos conduzem as mesmas falas, com o motor e a instrução do jogo. Pago, com teto único para tudo.
// Preparar, sem gasto: LIMIAR_DIA1 e LIMIAR_HISTORIA apontam os dados privados; node bancada.js <pasta do roteiro> <candidatos.json> <destino.json>
// Depois: node empacotar.js <destino.json> <arquivo.js> --bancada
// No PC: node <arquivo.js> --sim --partes T,C,L [--rodada 2] [--teto 1.2] [--so id,id]. Parar no meio não perde nada: rodar de novo continua de onde parou.
const fs = require('node:fs')
const path = require('node:path')
const { fechar, abrir } = require('./mesa')
const { jogarFala } = require('./partida')
const { iniciar } = require('./mesa')
const { pedirChave, perguntar, dolar } = require('./terminal')

const base = 'https://openrouter.ai/api/v1'
const saidaMaxima = 6000
const parar = ['TETO', 'TETO_DO_MODELO', 'HTTP_401', 'HTTP_402', 'HTTP_403', 'HTTP_404']
const dormir = ms => new Promise(r => setTimeout(r, ms))
const custoDe = itens => itens.reduce((n, i) => n + (i.custo ?? i.reserva), 0)

// A Anthropic só guarda em cache o que vem marcado: a parte fixa e a fala de agora, que volta em cada chamada da mesma fala.
function marcarCache(mensagens) {
  const ultima = mensagens.findLastIndex(m => m.role === 'user')
  return mensagens.map((m, i) => (i === 0 || i === ultima) && typeof m.content === 'string'
    ? { ...m, content: [{ type: 'text', text: m.content, cache_control: { type: 'ephemeral' } }] } : m)
}

// Preço público de hoje, conferido contra o máximo combinado para cada candidato.
async function cotarCandidato(c, buscar = fetch) {
  const r = await buscar(base + '/models/' + c.modelo + '/endpoints', { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(c.modelo + ': catálogo respondeu HTTP ' + r.status)
  const lista = ((await r.json()).data?.endpoints ?? []).filter(e => c.rotas.includes(e.tag))
  if (!lista.length) throw new Error(c.modelo + ': nenhuma das rotas combinadas está no catálogo')
  const maior = (...v) => Math.max(...v.map(x => Number(x ?? 0)))
  const entrada = Math.max(...lista.map(e => maior(e.pricing.prompt, e.pricing.input_cache_write)))
  const saida = Math.max(...lista.map(e => maior(e.pricing.completion, e.pricing.internal_reasoning)))
  if (entrada > c.maximo.entrada / 1e6 || saida > c.maximo.saida / 1e6 || lista.some(e => Number(e.pricing.request ?? 0) > 0)) throw new Error(c.modelo + ': preço acima do combinado')
  return { entrada, saida, prompt: Math.max(...lista.map(e => Number(e.pricing.prompt))), completion: Math.max(...lista.map(e => Number(e.pricing.completion))) }
}

function criarIA({ c, chave, preco, itens, total, teto, tetoDoModelo, buscar = fetch, pausa = 6000, tentativas = 3 }) {
  async function enviar({ mensagens, ferramentas, final, limite }) {
    limite?.contar()
    const corpo = JSON.stringify({
      model: c.modelo, messages: c.cache ? marcarCache(mensagens) : mensagens, tools: ferramentas,
      tool_choice: c.escolha === 'auto' ? 'auto' : final ? { type: 'function', function: { name: 'narrar' } } : 'required',
      max_tokens: saidaMaxima, ...(c.esforco && { reasoning: { effort: c.esforco } }),
      provider: { only: c.rotas, order: c.rotas, allow_fallbacks: true, require_parameters: true, max_price: { prompt: preco.prompt * 1e6, completion: preco.completion * 1e6 } }
    })
    // Um token tem pelo menos um byte e quase sempre mais de dois. Dividir por dois ainda sobra e não trava o teto cedo demais.
    const reserva = Buffer.byteLength(corpo) / 2 * preco.entrada + saidaMaxima * preco.saida
    if (total() + reserva > teto) throw new Error('TETO')
    if (custoDe(itens) + reserva > tetoDoModelo) throw new Error('TETO_DO_MODELO')
    const item = { reserva, custo: null, ms: null, status: 'enviada' }
    itens.push(item)
    const inicio = Date.now()
    try {
      const r = await buscar(base + '/chat/completions', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(75000),
        headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' }, body: corpo })
      const j = await r.json().catch(() => null)
      if (!r.ok || j?.error || !j?.choices?.[0]?.message) {
        const codigo = r.ok ? Number(j?.error?.code) || 500 : r.status
        item.erro = String(j?.error?.message ?? '').slice(0, 200)
        // Pedido recusado antes de gerar não é cobrado.
        if ([400, 401, 402, 403, 404, 429].includes(codigo)) item.custo = 0
        throw Object.assign(new Error('HTTP_' + codigo), { repetir: ![400, 401, 402, 403, 404].includes(codigo) })
      }
      const u = j.usage ?? {}
      if (Number.isFinite(u.cost) && u.cost >= 0) item.custo = u.cost
      item.tokens = { entrada: u.prompt_tokens, cache: u.prompt_tokens_details?.cached_tokens, saida: u.completion_tokens, raciocinio: u.completion_tokens_details?.reasoning_tokens }
      item.rota = j.provider
      item.status = 'ok'
      const { role, content, tool_calls, reasoning, reasoning_details } = j.choices[0].message
      item.ferramentas = (tool_calls ?? []).map(t => t.function?.name)
      if (j.choices[0].finish_reason === 'length') throw Object.assign(new Error('CORTADA'), { repetir: true })
      return { role, content, ...(tool_calls?.length && { tool_calls }), ...(reasoning_details ? { reasoning_details } : reasoning ? { reasoning } : {}) }
    } catch (erro) {
      item.status = /^(HTTP_\d+|CORTADA)$/.test(erro.message) ? erro.message : erro.name === 'TimeoutError' ? 'TEMPO' : 'REDE'
      throw Object.assign(new Error(item.status), { repetir: erro.repetir ?? ['TEMPO', 'REDE'].includes(item.status) })
    } finally { item.ms = Date.now() - inicio }
  }
  return async function pedir(p) {
    for (let n = 1; ; n++) {
      try { return await enviar(p) } catch (erro) {
        if (!erro.repetir || n === tentativas) throw erro
        await dormir(pausa * n)
      }
    }
  }
}

// O começo de cada parte é o mesmo para todos. Só a semente muda de uma rodada para a outra.
// `inicio` é nulo, para começar na abertura da aventura, ou o nome de uma cena já preparada.
function comecar(dados, parte, rodada) {
  const vazio = { turnos: [], desfeitos: [], mudancas: 0, capitulo: 0, caixa: { itens: [] }, perdidas: [], proxima: 0 }
  const cena = dados.cenas[dados.partes[parte].inicio]
  if (!cena) return { ...vazio, motor: iniciar(dados.historia, dados.sementes[rodada - 1]), abertura: dados.abertura }
  const motor = structuredClone(cena.partida)
  if (rodada > 1) motor.semente = dados.sementes[rodada - 1]
  // O que veio antes entra como conversa já acontecida.
  const [primeiro, ...resto] = cena.anteriores
  return { ...vazio, motor, abertura: primeiro.m, turnos: resto.map(t => ({ ...t, numeros: [], feitos: 0, chamadas: [], avisos: [], antes: true })) }
}

async function conduzir({ dados, c, parte, estado, ia, salvar, dizer }) {
  const { falas } = dados.partes[parte]
  let seguidas = 0
  while (estado.proxima < falas.length) {
    const i = estado.proxima
    const nome = c.id + ' ' + parte + (i + 1)
    let falha = null
    // Lucas repetiria a frase uma vez antes de desistir dela.
    for (let vez = 1; vez <= 2; vez++) {
      try {
        await jogarFala({ p: estado, aventura: { mestre: dados.mestre }, fala: falas[i], pedir: ia })
        estado.turnos.at(-1).roteiro = parte + (i + 1)
        falha = null
        break
      } catch (erro) {
        falha = erro.message
        if (parar.includes(falha)) { salvar(); dizer(nome + ' parou: ' + falha); return falha }
      }
    }
    if (falha) { estado.perdidas.push({ fala: parte + (i + 1), falha }); seguidas++ } else seguidas = 0
    estado.proxima++
    salvar()
    dizer(nome + (falha ? ' PERDIDA: ' + falha : ' ' + (estado.turnos.at(-1).ms / 1000).toFixed(1) + ' s'))
    if (seguidas === 3) { estado.desistiu = true; estado.proxima = falas.length; salvar(); return 'DESISTIU' }
  }
  return null
}

const mediana = v => { const o = [...v].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : null }
function resumir(res) {
  return Object.entries(res.partidas).map(([chave, p]) => {
    const t = p.turnos.filter(x => !x.antes)
    const itens = p.caixa.itens
    const falhas = {}
    for (const i of itens) if (i.status !== 'ok') falhas[i.status] = (falhas[i.status] ?? 0) + 1
    const custo = custoDe(itens)
    const soma = k => itens.reduce((n, i) => n + (i.tokens?.[k] ?? 0), 0)
    return { chave, falas: t.length, perdidas: p.perdidas.map(x => x.fala + ' ' + x.falha), mediana: mediana(t.map(x => x.ms)), pior: Math.max(0, ...t.map(x => x.ms)),
      custo, por60: t.length ? custo / t.length * 60 : null, chamadas: itens.length, porFala: t.length ? itens.length / t.length : null, falhas,
      entrada: soma('entrada'), cache: soma('cache'), saida: soma('saida'), raciocinio: soma('raciocinio'),
      recusados: t.flatMap(x => x.chamadas).filter(x => !x.ok && !x.barrado).length, avisos: t.filter(x => x.avisos.length).length,
      ficaram: t.filter(x => x.avisos.some(a => a.startsWith('Ficou: '))).length, palavras: mediana(t.map(x => x.m.split(/\s+/).length)),
      rotas: [...new Set(itens.map(i => i.rota).filter(Boolean))] }
  })
}

async function principal({ dados, pasta, argumentos = process.argv, buscar = fetch, pausa }) {
  const op = nome => { const i = argumentos.indexOf('--' + nome); return i < 0 ? null : argumentos[i + 1] }
  const rodada = Number(op('rodada') ?? 1)
  const so = op('so')?.split(',')
  const partes = op('partes').split(',')
  // Só baixa o teto combinado, nunca aumenta.
  const teto = Math.min(dados.teto, Number(op('teto') ?? dados.teto))
  const destino = path.join(pasta, 'bancada.mesa')
  const res = fs.existsSync(destino) ? abrir(fs.readFileSync(destino, 'utf8')) : { tipo: 'limiar-bancada', versao: dados.versao, partidas: {} }
  const total = () => Object.values(res.partidas).reduce((n, p) => n + custoDe(p.caixa.itens), 0)
  const salvar = () => { fs.writeFileSync(destino + '.tmp', fechar(res)); fs.renameSync(destino + '.tmp', destino) }
  const candidatos = dados.candidatos.filter(c => !so || so.includes(c.id))
  const chave = await pedirChave()
  if (!/^sk-or-/.test(chave)) throw new Error('Isso não parece uma chave da OpenRouter. Nada foi gasto.')
  if (!argumentos.includes('--sim') && !['s', 'sim'].includes(await perguntar('Começar o teste pago? (s/n) '))) throw new Error('Cancelado. Nada foi gasto.')
  console.log('Teto desta etapa: ' + dolar(teto, 2) + ' · já gasto: ' + dolar(total(), 4) + ' · rodada ' + rodada + ' · ' + candidatos.length + ' modelos')
  await Promise.all(candidatos.map(async c => {
    let preco
    try { preco = await cotarCandidato(c, buscar) } catch (erro) { return console.log(erro.message + '. Ficou de fora, sem gasto.') }
    for (const parte of partes) {
      const chaveDaPartida = [c.id, parte, rodada].join('/')
      const estado = res.partidas[chaveDaPartida] ??= comecar(dados, parte, rodada)
      const ia = criarIA({ c, chave, preco, itens: estado.caixa.itens, total, teto, tetoDoModelo: c.teto, buscar, pausa })
      const fim = await conduzir({ dados, c, parte, estado, ia, salvar, dizer: t => console.log(t) })
      if (fim && fim !== 'DESISTIU') break
    }
  }))
  salvar()
  for (const r of resumir(res)) console.log(JSON.stringify(r))
  console.log('Gasto total: ' + dolar(total(), 4) + ' · ' + destino)
  return res
}

if (require.main === module) {
  const [pasta, candidatos, destino] = process.argv.slice(2)
  const ler = f => JSON.parse(fs.readFileSync(f, 'utf8'))
  const roteiro = ler(path.join(pasta, 'roteiro.json'))
  const dia1 = ler(process.env.LIMIAR_DIA1)
  const { teto, sementes, lista } = ler(candidatos)
  const cenas = Object.fromEntries(dia1.cenas.map(({ id, anteriores, partida }) => [id, { anteriores, partida }]))
  fs.writeFileSync(destino, JSON.stringify({ teto, sementes, candidatos: lista, mestre: dia1.aventura, abertura: roteiro.abertura, partes: roteiro.partes,
    historia: abrir(fs.readFileSync(process.env.LIMIAR_HISTORIA, 'utf8')), cenas }))
  console.log(destino)
}

module.exports = { principal, criarIA, cotarCandidato, marcarCache, comecar, conduzir, resumir }
