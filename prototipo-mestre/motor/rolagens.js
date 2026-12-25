'use strict'

const { createHmac } = require('node:crypto')
const { campos, exigir, inteiro } = require('./integridade')

function rolar(semente, contador, pedido) {
  campos(pedido, ['chave', 'quantidade', 'lados'])
  const { chave, quantidade, lados } = pedido
  exigir(typeof semente === 'string' && /^[a-f0-9]{64}$/.test(semente), 'Semente inválida')
  exigir(typeof chave === 'string' && /^[a-z][a-z0-9_.-]{0,63}$/.test(chave), 'Chave de rolagem inválida')
  inteiro(contador)
  inteiro(quantidade, 1, 100)
  inteiro(lados, 2, 1000)

  // Descartar a sobra do intervalo de 32 bits evita privilegiar as faces menores.
  const limite = 2 ** 32 - (2 ** 32 % lados)
  const faces = []
  for (let i = 0; i < quantidade; i++) {
    let tentativa = 0
    let n
    do {
      const entrada = JSON.stringify([contador, chave, quantidade, lados, i, tentativa++])
      n = createHmac('sha256', Buffer.from(semente, 'hex')).update(entrada).digest().readUInt32BE()
    } while (n >= limite)
    faces.push(1 + n % lados)
  }
  return { quantidade, lados, faces, total: faces.reduce((soma, face) => soma + face, 0) }
}

module.exports = { rolar }
