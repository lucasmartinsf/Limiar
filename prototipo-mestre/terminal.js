'use strict'
// Conversa com o jogador no PowerShell: chave escondida, perguntas e mensagens de erro.
const dolar = (v, casas) => 'US$ ' + v.toFixed(casas).replace('.', ',')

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

const motivos = {
  TETO: 'O teto de gasto foi atingido, e o programa parou.', HTTP_401: 'A OpenRouter não aceitou a chave.',
  HTTP_402: 'A conta da OpenRouter está sem saldo.', TEMPO: 'O modelo demorou demais.', REDE: 'A conexão falhou.',
  SEGUNDO_DIA: 'O segundo dia não abriu. Avise na conversa, para receber um arquivo corrigido.',
  LIMITE: 'O mestre demorou demais para se acertar.',
  SEM_NARRACAO: 'O mestre se perdeu e não respondeu.', CORTADA: 'A resposta do mestre veio cortada.'
}
const explicar = erro => motivos[erro.message] ?? (/^HTTP_/.test(erro.message) ? 'A OpenRouter respondeu com erro ' + erro.message.slice(5) + '.' : null)

module.exports = { dolar, pedirChave, perguntar, explicar }
