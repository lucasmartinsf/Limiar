'use strict'
// Servidor Alpha em modo mock, dados em diretório temporário fora da árvore. Sem chave, sem ordem.
delete process.env.LIMIAR_OPENROUTER_KEY
delete process.env.LIMIAR_OPENROUTER_URL
const { servidor } = require('/tmp/qa36/arvore/limiar-nucleo/servidor/alpha/http')
const original = globalThis.fetch
globalThis.fetch = (url, ...r) => { console.log('FETCH BLOQUEADO', String(url).slice(0, 60)); return Promise.reject(Error('rede proibida')) }
const app = servidor({ modo: 'mock', diretorio: process.argv[2] })
app.listen(Number(process.argv[3] || 0), '127.0.0.1', () => console.log('http://127.0.0.1:' + app.address().port + '/'))
