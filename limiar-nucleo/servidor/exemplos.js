'use strict'

// Roteiro fechado do MockProvider. Não tenta interpretar frases desconhecidas.
const patio = { tipo: 'mover', destino: 'patio' }
const aceitar = { tipo: 'aceitar', missao: 'vigilia' }
const bram = { tipo: 'falar', npc: 'bram' }
const estalagem = { tipo: 'mover', destino: 'estalagem' }
const persuadir = { tipo: 'persuadir' }
const exemplos = new Map([
  ['quem é você?', [{ tipo: 'informar', assunto: 'identidade' }]],
  ['oi, nara!', [{ tipo: 'falar', npc: 'nara' }]],
  ['convenço nara e entro.', [persuadir, patio]],
  ['tento persuadir nara.', [persuadir]],
  ['rolo o dado.', [{ tipo: 'rolar' }]],
  ['cancelo o teste.', [{ tipo: 'cancelar' }]],
  ['pago o suborno.', [{ tipo: 'subornar' }]],
  ['quero entrar na fortaleza.', [patio]],
  ['quanto custa um tônico?', [{ tipo: 'informar', assunto: 'venda-tonico' }]],
  ['compre dois tônicos.', [{ tipo: 'comprar', oferta: 'venda-tonico', quantidade: 2 }]],
  ['vou à estalagem e falo com bram.', [estalagem, bram]],
  ['compro uma cerveja e aceito a missão.', [{ tipo: 'comprar', oferta: 'venda-cerveja', quantidade: 1 }, aceitar]],
  ['aceito a missão.', [aceitar]],
  ['volto ao pátio e examino as pegadas.', [patio, { tipo: 'examinar' }]],
  ['entro na toca.', [{ tipo: 'mover', destino: 'toca' }]],
  ['me aproximo do cinza.', [{ tipo: 'aproximar', alvo: 'lobo-cinza' }]],
  ['me aproximo do ruivo.', [{ tipo: 'aproximar', alvo: 'lobo-ruivo' }]],
  ['ataco o cinza.', [{ tipo: 'atacar', alvo: 'lobo-cinza' }]],
  ['ataco o ruivo.', [{ tipo: 'atacar', alvo: 'lobo-ruivo' }]],
  ['uso meu fôlego.', [{ tipo: 'folego' }]],
  ['volto pelo pátio até bram.', [patio, estalagem]],
  ['entrego a missão.', [{ tipo: 'entregar', missao: 'vigilia' }]],
  ['ataco ele.', [{ tipo: 'esclarecer' }]],
  ['faço um aceno.', [{ tipo: 'interagir' }]],
  ['quero voar.', [{ tipo: 'naoSuportada' }]]
])

module.exports = texto => ({ passos: exemplos.get(texto.toLowerCase()) ?? [{ tipo: 'esclarecer' }] })
