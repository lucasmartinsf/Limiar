'use strict'

// Roteiro fechado do MockProvider. Não tenta interpretar frases desconhecidas.
const patio = { tipo: 'mover', destino: 'patio' }
const aceitar = { tipo: 'aceitar', missao: 'vigilia' }
const bram = { tipo: 'falar', npc: 'bram' }
const estalagem = { tipo: 'mover', destino: 'estalagem' }
const persuadir = { tipo: 'persuadir' }
const r1 = new Map([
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

// Contrato 05.R2. Um ID fora da cena vira referência textual, como faria um intérprete correto.
const ir = (destino, referencia = null) => ({ tipo: 'mover', destino, referencia })
const com = (npc) => ({ tipo: 'falar', npc, referencia: null })
const ofertar = (oferta, quantidade, total) => ({ tipo: 'comprar', oferta, referencia: null, quantidade, total })
const missao = tipo => ({ tipo, missao: 'vigilia', referencia: null })
const alvo = (tipo, id) => ({ tipo, alvo: id, referencia: null })
const info = (assunto, sobre = null) => ({ tipo: 'informar', assunto, sobre, referencia: null })
const r2 = new Map([
  ['quem é você?', [info('identidade')]],
  ['oi, nara!', [com('nara')]],
  ['consigo passar?', [info('caminho', 'patio')]],
  ['convenço nara e entro.', [persuadir, ir('patio')]],
  ['tento persuadir nara.', [persuadir]],
  ['rolo o dado.', [{ tipo: 'rolar' }]],
  ['cancelo o teste.', [{ tipo: 'cancelar' }]],
  ['pago o suborno.', [{ tipo: 'subornar' }]],
  ['pago a nara e atravesso.', [{ tipo: 'subornar' }, ir('patio')]],
  ['quero entrar na fortaleza.', [ir('patio')]],
  ['atravesso o portão e sigo até a estalagem.', [ir('patio'), ir(null, 'estalagem')]],
  ['quanto custa um tônico?', [info('ofertas', 'venda-tonico')]],
  ['compre dois tônicos.', [ofertar('venda-tonico', 2, null)]],
  ['compro dois tônicos por quatro moedas.', [ofertar('venda-tonico', 2, 4)]],
  ['confirmo.', [{ tipo: 'confirmar' }]],
  ['sim.', [{ tipo: 'confirmar' }]],
  ['vou à estalagem e falo com bram.', [ir('estalagem'), com('bram')]],
  ['compro uma cerveja por uma moeda e aceito a missão.', [ofertar('venda-cerveja', 1, 1), missao('aceitar')]],
  ['compro uma cerveja e aceito a missão.', [ofertar('venda-cerveja', 1, null), missao('aceitar')]],
  ['confirmo a cerveja e pago uma moeda.', [{ tipo: 'confirmar' }, ofertar('venda-cerveja', 1, 1)]],
  ['pago um quarto e durmo até amanhã.', [ofertar('diaria', 1, null), { tipo: 'descansar' }]],
  ['aceito a missão.', [missao('aceitar')]],
  ['volto ao pátio e examino as pegadas.', [ir('patio'), { tipo: 'examinar' }]],
  ['entro na toca.', [ir('toca')]],
  ['me aproximo do cinza.', [alvo('aproximar', 'lobo-cinza')]],
  ['me aproximo do ruivo.', [alvo('aproximar', 'lobo-ruivo')]],
  ['ataco o cinza.', [alvo('atacar', 'lobo-cinza')]],
  ['ataco o ruivo.', [alvo('atacar', 'lobo-ruivo')]],
  ['ataco ele.', [alvo('atacar', null)]],
  ['corto o último lobo.', [alvo('atacar', null)]],
  ['que distância estou deles?', [info('alcance')]],
  ['uso meu fôlego.', [{ tipo: 'folego' }]],
  ['bebo.', [{ tipo: 'usar', item: null, referencia: null }]],
  ['bebo o tônico.', [{ tipo: 'usar', item: 'tonico', referencia: null }]],
  ['volto pelo pátio até bram.', [ir('patio'), ir('estalagem')]],
  ['entrego a missão.', [missao('entregar')]],
  ['faço um aceno.', [{ tipo: 'interagir' }]],
  ['quero voar.', [{ tipo: 'naoSuportada' }]]
])

const campos = { mover: ['destino', 'lugares'], falar: ['npc', 'pessoas'], comprar: ['oferta', 'ofertas'],
  usar: ['item', 'itens'], aceitar: ['missao', 'missoes'], entregar: ['missao', 'missoes'],
  aproximar: ['alvo', 'adversarios'], atacar: ['alvo', 'adversarios'], informar: ['sobre'] }

function ajustar(passo, cena) {
  const [campo, colecao] = campos[passo.tipo] ?? []
  const id = campo && passo[campo]
  if (!id) return passo
  const lista = colecao ? cena[colecao] : Object.values(cena).filter(Array.isArray).flat()
  if (lista.some(x => x?.id === id)) return passo
  return { ...passo, [campo]: null, referencia: id.split('-').at(-1) }
}

// As mesmas respostas na forma do contrato experimental R3.
function paraR3({ passos: [primeiro, segundo], excedente }) {
  const etapa = p => {
    const campo = campos[p.tipo]?.[0]
    const acao = { passar: 'encerrarTurno', informar: 'perguntar' }[p.tipo] ?? p.tipo
    return { acao, ...(acao === 'perguntar' && { tema: p.assunto }), alvo: (campo && p[campo]) ?? p.referencia ?? null,
      detalhe: null, ...(acao === 'comprar' && { quantidade: p.quantidade }) }
  }
  return { primeiro: etapa(primeiro), segundo: segundo ? etapa(segundo) : null, excedente }
}

module.exports = (texto, contrato = 'nucleo-05', cena = {}) => {
  const chave = texto.toLowerCase()
  if (contrato === 'nucleo-05') return { passos: r1.get(chave) ?? [{ tipo: 'esclarecer' }] }
  const passos = r2.get(chave) ?? [{ tipo: 'esclarecer', opcoes: [] }]
  const proposta = { passos: passos.map(p => ajustar(p, cena)), excedente: false }
  return contrato === 'nucleo-05r3' ? paraR3(proposta) : proposta
}
