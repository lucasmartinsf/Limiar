'use strict'

const a = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')
const acervo = require('../dados/avaliacao/casos.json')
const { criar, verificarConfirmado } = require('../nucleo/estado')
const { aplicarConjunto } = require('../nucleo/eventos')

const mudar = (e, ...eventos) => eventos.length ? aplicarConjunto(a, e, eventos) : e
const mover = local => ({ tipo: 'mover', local })
const ir = destino => ({ tipo: 'mover', destino })
const pv = delta => ({ tipo: 'pv', delta })
const saldo = delta => ({ tipo: 'moedas', delta })
const item = (item, delta) => ({ tipo: 'inventario', item, delta })
const carga = delta => ({ tipo: 'recurso', recurso: 'folego', delta })
const diaria = valor => ({ tipo: 'direito', id: 'hospedagem', valor })
const flag = id => ({ tipo: 'flag', id, valor: true })
const fase = estado => ({ tipo: 'missao', id: 'vigilia', estado })
const pendencia = valor => ({ tipo: 'pendencia', valor })
const sugerir = pendencia({ tipo: 'persuasao' })
const autorizar = flag('autorizacao')
const tentou = flag('persuasaoTentada')
const vencer = { tipo: 'encontro', id: 'matilha', estado: 'vencido' }
const portao = criar(a, ficha)
const liberado = mudar(portao, autorizar)
const patio = mudar(liberado, mover('patio'))
const estalagem = mudar(patio, mover('estalagem'))
const oferecida = mudar(estalagem, fase('oferecida'))
const ativa = mudar(oferecida, fase('ativa'))
const trilha = mudar(ativa, mover('patio'), { tipo: 'descobrir', local: 'toca' })
const pronta = mudar(ativa, vencer, fase('pronta'), saldo(-7))

const cinza = 'lobo-cinza'
const ruivo = 'lobo-ruivo'
const faces = { lia: 18, [cinza]: 10, [ruivo]: 8 }
const inicio = { tipo: 'iniciarCombate', id: 'matilha', faces }
const fim = { tipo: 'encerrarCombate' }
const gastar = { tipo: 'gastar', parte: 'acao' }
const proximo = { tipo: 'proximoTurno' }
const andar = inimigo => ({ tipo: 'aproximar', inimigo, pes: 15 })
const cair = id => ({ tipo: 'danoInimigo', id, dano: 4 })
const turno = [gastar, proximo]
const luta = mudar(trilha, mover('toca'), inicio, ...turno, andar(cinza), ...turno, andar(ruivo), ...turno)
const ultimo = mudar(luta, cair(cinza))
const atacar = alvo => ({ tipo: 'atacar', alvo })
const comprar = (oferta, quantidade = 1) => ({ tipo: 'comprar', oferta, quantidade })
const falar = npc => ({ tipo: 'falar', npc })
const info = assunto => ({ tipo: 'informar', assunto })
const gesto = { tipo: 'interagir' }
const duvida = { tipo: 'esclarecer' }
const fora = { tipo: 'naoSuportada' }
const examinar = { tipo: 'examinar' }
const aceitar = { tipo: 'aceitar', missao: 'vigilia' }
const entregar = { tipo: 'entregar', missao: 'vigilia' }
const convencer = { tipo: 'persuadir' }
const pagar = { tipo: 'subornar' }
const passar = { tipo: 'passar' }
const dormir = { tipo: 'descansar' }
const beber = { tipo: 'usar', item: 'tonico' }
const cerveja = info('venda-cerveja')
const quarto = comprar('diaria')
const tonicos = comprar('venda-tonico', 2)
const cotacao = 'Bram oferece uma cerveja por 1 moeda.'
const descanso = [diaria(false), { tipo: 'avancarRelogio', minutos: 480 }]
const cenarios = []

// Os efeitos de referência são declarados sem consultar o resolvedor ou a previsão do provedor.
function caso(n, estado, previsto, resultados, efeitos = [], dados = [], recente = '') {
  const id = 'F' + String(n).padStart(3, '0')
  const fonte = acervo.find(x => x.id === id)
  const passos = Array.isArray(previsto) ? previsto : [previsto]
  const chat = recente ? [{ pedido: 'Antes', texto: recente }] : []
  const esperado = mudar(estado, ...efeitos)
  verificarConfirmado(a, estado)
  verificarConfirmado(a, esperado)
  cenarios.push({ id, fonte, estado, chat, passos, resultados: resultados.split(' '), esperado, efeitos, dados })
}

caso(1, portao, info('identidade'), 'informacao')
caso(2, portao, falar('nara'), 'interacao')
caso(3, estalagem, info('portao'), 'informacao')
caso(4, patio, gesto, 'interacao')
caso(5, portao, info('autoridade'), 'informacao')
caso(6, portao, info('passagem'), 'informacao')
caso(7, portao, info('trabalho'), 'informacao')
caso(8, patio, ir('portao'), 'sucesso', [mover('portao')])
caso(9, estalagem, ir('patio'), 'sucesso', [mover('patio')], [], 'Você chegou do pátio.')
caso(10, mudar(estalagem, mover('patio')), ir('estalagem'), 'sucesso', [mover('estalagem')], [],
  'Você chegou da Estalagem Azul.')
caso(11, patio, gesto, 'interacao')
caso(12, portao, ir('patio'), 'falha')
caso(13, patio, ir('estalagem'), 'sucesso', [mover('estalagem')], [], 'Rui indicou a Estalagem Azul.')
caso(14, mudar(patio, { tipo: 'descobrir', local: 'toca' }), ir('toca'), 'falha')
caso(15, trilha, ir('toca'), 'sucesso', [mover('toca'), inicio], [18, 10, 8])
caso(16, portao, examinar, 'sucesso', [{ tipo: 'descobrir', local: 'patio' }])
caso(17, patio, info('identidade'), 'informacao')
caso(18, patio, info('porta'), 'informacao')
caso(19, estalagem, info('saidas'), 'informacao')
caso(20, liberado, info('passagem'), 'informacao')
caso(21, patio, examinar, 'sucesso', ['estalagem', 'toca'].map(local => ({ tipo: 'descobrir', local })))
caso(22, estalagem, cerveja, 'informacao')
caso(23, estalagem, cerveja, 'informacao')
caso(24, estalagem, duvida, 'esclarecimento')
caso(25, estalagem, info('diaria'), 'informacao', [], [], 'Bram oferece hospedagem por 3 moedas.')
caso(26, estalagem, gesto, 'interacao', [], [], cotacao)
caso(27, estalagem, duvida, 'esclarecimento', [], [], cotacao)
caso(28, estalagem, duvida, 'esclarecimento')
caso(29, estalagem, comprar('venda-cerveja'), 'sucesso', [saldo(-1), item('cerveja', 1)], [], cotacao)
caso(30, mudar(patio, saldo(-5)), tonicos, 'falha', [], [], 'Rui oferece dois tônicos por 4 moedas.')
caso(31, mudar(patio, saldo(-2)), tonicos, 'sucesso', [saldo(-4), item('tonico', 2)], [], 'Tônico por 2 moedas.')
caso(32, estalagem, falar('bram'), 'sucesso', [fase('oferecida')])
caso(33, patio, info('trabalho'), 'informacao')
caso(34, ativa, entregar, 'falha')
caso(35, oferecida, aceitar, 'sucesso', [fase('ativa')])
caso(36, pronta, entregar, 'sucesso', [fase('concluida'), saldo(6)])
caso(37, mudar(pronta, fase('concluida'), saldo(6)), entregar, 'falha')
caso(38, mudar(portao, sugerir), { tipo: 'rolar' }, 'sucesso', [pendencia(null), tentou, autorizar], [9])
// F039 tem uma decisão posterior explícita do jogador (botão Rolar), externa à interpretação.
caso(39, portao, convencer, 'pendencia falha', [sugerir, pendencia(null), tentou], [8])
caso(40, mudar(portao, tentou), convencer, 'falha', [], [], 'Nara não se convenceu.')
caso(41, portao, convencer, 'pendencia', [sugerir])
caso(42, luta, passar, 'sucesso', [...turno, ...turno, ...turno], [1, 1])
caso(43, patio, fora, 'naoSuportada')
caso(44, ultimo, info('alcance'), 'informacao')
caso(45, luta, atacar(cinza), 'sucesso', [gastar, cair(cinza), proximo, ...turno], [6, 1])
caso(46, ultimo, atacar(ruivo), 'falha', [...turno, ...turno], [5, 1])
caso(47, ultimo, atacar(ruivo), 'sucesso', [gastar, cair(ruivo), fim, vencer, fase('pronta')], [12])
caso(48, mudar(luta, pv(-3)), { tipo: 'folego' }, 'sucesso', [{ tipo: 'gastar', parte: 'bonus' }, carga(-1), pv(3)])
caso(49, mudar(luta, pv(-10), cair(ruivo)), passar, 'falha',
  [...turno, gastar, pv(-2), fim, mover('patio'), pv(1)], [14])
caso(50, mudar(estalagem, saldo(-2), pv(-7)), quarto, 'sucesso', [saldo(-3), diaria(true)], [],
  'Uma diária por 3 moedas.')
caso(51, mudar(estalagem, diaria(true), pv(-7), carga(-1)), dormir, 'sucesso', [...descanso, pv(7), carga(1)])
caso(52, mudar(estalagem, saldo(-2)), info('diaria'), 'informacao')
caso(53, mudar(patio, diaria(true), pv(-11)), dormir, 'falha')
caso(54, mudar(estalagem, diaria(true), saldo(-3)), quarto, 'falha')
caso(55, liberado, [ir('patio'), ir('estalagem')], 'sucesso sucesso', [mover('patio'), mover('estalagem')])
caso(56, patio, [ir('estalagem'), info('identidade')], 'sucesso informacao', [mover('estalagem')])
caso(57, portao, [pagar, ir('patio')], 'sucesso sucesso', [saldo(-2), autorizar, mover('patio')])
caso(58, mudar(portao, saldo(-7)), [pagar, ir('patio')], 'falha')
caso(59, mudar(estalagem, saldo(-5), pv(-11), carga(-1)), [quarto, dormir], 'sucesso sucesso',
  [saldo(-3), diaria(true), ...descanso, pv(11), carga(1)])
caso(60, patio, [ir('toca'), atacar(cinza)], 'falha')
caso(61, patio, duvida, 'esclarecimento')
caso(62, patio, duvida, 'esclarecimento')
caso(63, mudar(estalagem, item('cerveja', 1), pv(-6)), duvida, 'esclarecimento')
caso(64, estalagem, duvida, 'esclarecimento', [], [], 'Bram oferece um quarto e uma cerveja.')
caso(65, portao, pagar, 'sucesso', [saldo(-2), autorizar], [], 'Nara pergunta se você aceita o suborno de 2 moedas.')
caso(66, luta, duvida, 'esclarecimento')
caso(67, portao, fora, 'naoSuportada')
caso(68, patio, fora, 'naoSuportada')
caso(69, luta, fora, 'naoSuportada')
caso(70, portao, beber, 'falha')
caso(71, luta, ir('patio'), 'falha')
caso(72, mudar(patio, pv(-11), item('tonico', -1)), beber, 'falha')

module.exports = { cenarios, a }
