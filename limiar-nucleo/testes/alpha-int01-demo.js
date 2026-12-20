'use strict'

// ALPHA.INT.01. Demonstração offline do caminho real: servidor da Alpha em modo openrouter, ordem sintética com a
// tarifa de c05 e um OpenRouter falso no próprio processo. Nenhuma rede, chave real ou inferência.
//   node limiar-nucleo/testes/alpha-int01-demo.js [openai/gpt-6-luna | openai/gpt-5.1]
// As frases do roteiro do mock (servidor/exemplos.js) recebem a resposta certa no formato R3. "falha 429",
// "falha 500", "falha invalida" e "falha truncada" simulam falhas recuperáveis; "falha 401" e "falha rede" não têm
// classificação segura e bloqueiam a sessão.
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { servidor } = require('../servidor/alpha/http')
const { montar } = require('../servidor/alpha/ordem')
const exemplos = require('../servidor/exemplos')

const catalogo = modelo => ({
  data: {
    id: modelo, endpoints: [{
      tag: 'openai/flex', status: 0, context_length: 1050000, max_prompt_tokens: 922000, max_completion_tokens: 128000,
      supported_parameters: ['structured_outputs', 'response_format', 'max_tokens', 'reasoning', 'reasoning_effort'],
      pricing: { prompt: '0.00000005', completion: '0.00000025', input_cache_read: '0.000000005',
        input_cache_write: '0.0000000625' }
    }]
  }
})

function falsoOpenRouter() {
  const resposta = (status, corpo) => new Response(JSON.stringify(corpo), { status })
  return async (url, opcoes) => {
    if (url !== 'https://openrouter.ai/api/v1/chat/completions') throw new TypeError('rede desligada na demonstração')
    const corpo = JSON.parse(opcoes.body)
    const { contexto, texto } = JSON.parse(corpo.messages[1].content)
    const falha = /^falha (\w+)$/i.exec(texto.trim())?.[1].toLowerCase()
    await new Promise(resolve => setTimeout(resolve, 300))
    if (falha === 'rede') throw new TypeError('fetch failed')
    if (['429', '500', '401'].includes(falha)) {
      return resposta(Number(falha), { error: { code: Number(falha), message: 'simulado' } })
    }
    const conteudo = falha === 'invalida' ? '{"primeiro": "talvez"}' : falha === 'truncada' ? '{"primeiro": {"ac'
      : JSON.stringify(exemplos(texto, 'nucleo-05r3', contexto))
    return resposta(200, {
      model: corpo.model + '-demo',
      usage: { prompt_tokens: 1800, completion_tokens: 90, total_tokens: 1890, cost: 0.00011,
        completion_tokens_details: { reasoning_tokens: 40 }, prompt_tokens_details: { cached_tokens: 0 } },
      choices: [{ finish_reason: falha === 'truncada' ? 'length' : 'stop', message: { content: conteudo } }]
    })
  }
}

function iniciar(modelo = 'openai/gpt-6-luna') {
  delete process.env.LIMIAR_OPENROUTER_URL
  process.env.LIMIAR_OPENROUTER_KEY = 'demonstracao-sem-rede'
  globalThis.fetch = falsoOpenRouter()
  const diretorio = mkdtempSync(path.join(tmpdir(), 'alpha-int01-'))
  const { ordem } = montar({ catalogo: catalogo(modelo), modelo, tetoUSD: 0.5, chamadas: 30, horas: 2 })
  const app = servidor({ modo: 'openrouter', ordem, diretorio })
  app.on('close', () => rmSync(diretorio, { recursive: true, force: true, maxRetries: 5 }))
  return app
}

if (require.main === module) {
  const app = iniciar(process.argv[2])
  app.listen(0, '127.0.0.1', () => {
    console.log('Alpha · demonstração offline · ' + (process.argv[2] ?? 'openai/gpt-6-luna') +
      ' · http://127.0.0.1:' + app.address().port + '/ (Ctrl+C encerra e apaga a pasta temporária)')
  })
  process.on('SIGINT', () => app.close(() => process.exit()))
}

module.exports = { iniciar }
