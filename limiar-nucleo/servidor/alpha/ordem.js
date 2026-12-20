'use strict'

// ALPHA.INT.01. Monta a ordem do operador (`autorizacao.json`) a partir do catálogo público de endpoints do
// OpenRouter. Não chama modelo nem usa chave: o catálogo é um GET público ou um arquivo já baixado.
// O teto, as chamadas e a validade são decisão de quem opera; a ordem resultante passa pela mesma validação da Alpha.
const { readFileSync, writeFileSync, existsSync, mkdirSync } = require('node:fs')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { price } = require('../../../ai/router-budget')
const { hash } = require('../arquivos')
const r3 = require('../contrato-r3')
const { exigir } = require('../../nucleo/integridade')
const { configurar } = require('./orcamento')

const tag = 'openai/flex'
const ativos = ['prompt', 'completion', 'input_cache_read', 'input_cache_write', 'internal_reasoning', 'request']
// Cobranças que um pedido só de texto não dispara, e o desconto, ignorado (vale o preço cheio), como na BENCH.01.
const inertes = ['web_search', 'image', 'audio', 'video', 'input_audio_cache', 'audio_output', 'image_output',
  'discount']
const parametros = ['structured_outputs', 'response_format', 'max_tokens', 'reasoning']
// Maior entrada possível em tokens: cada byte vira um token. O intérprete recusa prompt acima de 6000 unidades
// UTF-16 (até 3 bytes cada); somam-se instrução, schema com todos os controles e 512 de moldura.
const entradaMaxima = 3 * 6000 + Buffer.byteLength(r3.systemR3) + 512 +
  Buffer.byteLength(JSON.stringify(r3.schemaR3({ combate: true, pendencia: true, confirmavel: true })))

function tarifa(p) {
  exigir(p && typeof p === 'object', 'Endpoint sem tarifa')
  for (const [chave, valor] of Object.entries(p)) {
    if (chave === 'overrides') {
      // Sobreposição por tamanho só vale se o pedido puder alcançá-la.
      exigir(Array.isArray(valor) && valor.every(o => Number.isSafeInteger(o?.min_prompt_tokens) &&
        o.min_prompt_tokens > entradaMaxima && Object.keys(o).length > 1), 'Sobreposição de tarifa alcançável')
    } else exigir(ativos.includes(chave) || inertes.includes(chave), 'Categoria de tarifa desconhecida: ' + chave)
  }
  const valor = (chave, padrao) => {
    if (!Object.hasOwn(p, chave)) return padrao
    const n = price(p[chave])
    exigir(n !== null, 'Tarifa ilegível: ' + chave)
    return n
  }
  const prompt = valor('prompt', null)
  const completion = valor('completion', null)
  exigir(prompt > 0 && completion > 0, 'Tarifa incompleta')
  return {
    prompt, completion, input_cache_read: valor('input_cache_read', prompt),
    input_cache_write: valor('input_cache_write', prompt), internal_reasoning: valor('internal_reasoning', completion),
    request: valor('request', 0)
  }
}

function montar({ catalogo, modelo = 'openai/gpt-6-luna', tetoUSD, chamadas, horas = 12, agora = Date.now(), id }) {
  const dados = catalogo?.data ?? catalogo
  exigir(dados?.id === modelo && Array.isArray(dados.endpoints), 'Catálogo de outro modelo')
  const encontrados = dados.endpoints.filter(e => e?.tag === tag)
  exigir(encontrados.length === 1, 'Endpoint ' + tag + ' ausente ou repetido')
  const e = encontrados[0]
  exigir(e.status === 0, 'Endpoint indisponível')
  const suportados = Array.isArray(e.supported_parameters) ? e.supported_parameters : []
  exigir(parametros.every(x => suportados.includes(x)), 'Endpoint sem ' + parametros.join(', '))
  exigir(Number.isFinite(horas) && horas > 0 && horas <= 24, 'Validade entre 0 e 24 horas')
  const endpoint = {
    tag, status: 0, context_length: e.context_length, max_prompt_tokens: e.max_prompt_tokens ?? null,
    max_completion_tokens: e.max_completion_tokens ?? null, supported_parameters: suportados,
    ...(Array.isArray(e.supported_reasoning_efforts) && { supported_reasoning_efforts: e.supported_reasoning_efforts }),
    pricing: tarifa(e.pricing)
  }
  const ordem = {
    id: id ?? 'alpha-' + new Date(agora).toISOString().slice(0, 10) + '-' + randomBytes(4).toString('hex'),
    modelo, tetoUSD, chamadas, versao: 'catalogo-' + hash(JSON.stringify(catalogo)).slice(0, 12),
    emitida: agora, expira: agora + Math.floor(horas * 3600000), endpoint
  }
  // A mesma validação do servidor, com a cotação da capacidade inteira.
  const politica = configurar('openrouter', ordem)
  exigir(politica.opcoes.length === 1 && politica.opcoes[0].pricing, 'Endpoint recusado pelo cotador')
  return { ordem, perfil: politica.opcoes[0] }
}

function opcoes(argv) {
  const r = {}
  for (let i = 0; i < argv.length; i++) {
    const nome = argv[i]
    exigir(/^--[a-z]+$/.test(nome), 'Argumento inválido: ' + nome)
    if (nome === '--substituir') r.substituir = true
    else r[nome.slice(2)] = argv[++i]
  }
  return r
}

async function principal(argv = process.argv.slice(2)) {
  const o = opcoes(argv)
  const modelo = o.modelo ?? 'openai/gpt-6-luna'
  const tetoUSD = Number(o.teto)
  const chamadas = Number(o.chamadas)
  exigir(o.teto && o.chamadas, 'Informe --teto (US$) e --chamadas')
  let catalogo
  if (o.catalogo) catalogo = JSON.parse(readFileSync(o.catalogo, 'utf8'))
  else {
    // GET público, sem chave e sem inferência.
    const { endpoints } = require('../../../ai/openrouter')
    catalogo = { data: { id: modelo, endpoints: await endpoints(modelo, AbortSignal.timeout(20000)) } }
  }
  const { ordem, perfil } = montar({ catalogo, modelo, tetoUSD, chamadas, horas: o.horas ? Number(o.horas) : 12 })
  const destino = path.join(__dirname, '../../armazenamento/alpha/autorizacao.json')
  exigir(!existsSync(destino) || o.substituir, 'Já existe uma ordem. Use --substituir para emitir outra.')
  mkdirSync(path.dirname(destino), { recursive: true, mode: 0o700 })
  writeFileSync(destino, JSON.stringify(ordem, null, 2) + '\n', { mode: 0o600 })
  const p = ordem.endpoint.pricing
  const mi = v => Number((v * 1e6).toPrecision(6))
  console.log([
    'Ordem ' + ordem.id + ' gravada em ' + path.relative(process.cwd(), destino),
    'Modelo ' + modelo + ' (' + perfil.papel + ') · endpoint ' + tag + ' · ' + perfil.contrato + ' · esforço ' +
      perfil.raciocinio + ' · saída ' + perfil.saida,
    'Tarifa US$/M · entrada ' + mi(p.prompt) + ' · saída ' + mi(p.completion) + ' · cache ' + mi(p.input_cache_read) +
      '/' + mi(p.input_cache_write) + ' · raciocínio ' + mi(p.internal_reasoning) + ' · por requisição ' + p.request,
    'Teto US$ ' + tetoUSD + ' · ' + chamadas + ' chamadas · reserva por chamada US$ ' + perfil.reserva / 1e9,
    'Válida até ' + new Date(ordem.expira).toISOString() + '. Confira a tarifa antes de jogar.'
  ].join('\n'))
}

if (require.main === module) {
  principal().catch(erro => {
    console.error(erro.message)
    process.exitCode = 1
  })
}

module.exports = { montar, entradaMaxima }
