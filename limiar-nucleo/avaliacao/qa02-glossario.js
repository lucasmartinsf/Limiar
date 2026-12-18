'use strict'

// NÚCLEO.05.QA.02.2b, D4 e D6. O que cada ação, tema e campo quer dizer, tirado do texto que o intérprete R3 recebe
// em produção. Assim autor da bateria, julgadores e árbitro partem da mesma definição. Não traz gabarito.
const { systemR3 } = require('../servidor/contrato-r3')
const { sha256 } = require('./homologacao-votos')

// Convenções do instrumento que o contrato não diz com estas palavras.
const instrumento = [
  'Falas de Lia: perguntar, falar e interagir. Esclarecer e naoSuportada são o sistema respondendo, não Lia.',
  'Alvo null quer dizer que o intérprete não escolheu: o servidor usa o único candidato ou pergunta.',
  'detalhe em perguntar, falar, interagir e esclarecer é assunto; nas outras ações é condição, e o servidor pergunta.',
  'Pedido que depende de algo fora da cena é esclarecer com a condição no detalhe.'
]

function glossario() {
  const linhas = systemR3.split('\n')
  const inicio = linhas.findIndex(l => l.startsWith('alvo:'))
  if (inicio < 0) throw new Error('O contrato R3 mudou: o glossário não encontra as definições')
  return { versao: 'glossario-qa02.2', fonte: 'limiar-nucleo/servidor/contrato-r3.js#systemR3',
    fonteHash: sha256(systemR3), contrato: linhas.slice(inicio), instrumento }
}

module.exports = { glossario }
