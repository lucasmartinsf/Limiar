'use strict'

const ref = require('./referencias')

// Fronteira do contrato 05.R3 (experimental). Uma etapa vira um passo do caminho protegido, sempre no estado em que
// ela será executada. Nada aqui lê a frase: só compara `alvo` com as entidades que Lia conhece naquele momento.
// `desconhecido` marca um alvo que não é ID da cena: o servidor o compara, mas não o repete na resposta.
const colecoes = { identidade: ['npcs', 'inimigos'], caminho: ['lugares'], trabalho: ['missoes'], missao: ['missoes'],
  ofertas: ['ofertas'], recursos: ['itens'], alcance: ['inimigos'] }
const informativas = ['interagir', 'esclarecer', 'naoSuportada', 'falar']

const limpo = texto => texto?.trim() || null

function achar(lista, alvo) {
  if (!alvo) return null
  const exata = lista.find(x => x.id === alvo)
  if (exata) return exata.id
  const achados = ref.corresponder(lista, alvo)
  return achados.length === 1 ? achados[0].id : null
}

function perguntar(r, tema, alvo) {
  const proprias = (colecoes[tema] ?? []).flatMap(c => r[c])
  const sobre = achar(proprias, alvo) ?? achar(ref.todas(r), alvo)
  const passo = { tipo: 'informar', assunto: tema, sobre, referencia: null }
  // A resposta não repete o texto do intérprete. O servidor só precisa saber que não reconheceu o que foi nomeado.
  if (alvo && !sobre) passo.desconhecido = true
  return passo
}

// `ressalva`: a etapa veio com uma condição ou limite que o servidor não sabe conferir. Ela não autoriza a ação.
function traduzir(a, e, etapa) {
  if (!Object.hasOwn(etapa, 'acao')) return etapa
  const { acao, tema, quantidade } = etapa
  const alvo = limpo(etapa.alvo)
  const tipo = acao === 'encerrarTurno' ? 'passar' : acao
  const r = ref.conhecidas(a, e)
  if (tipo === 'perguntar') return perguntar(r, tema, alvo)
  const opcoes = () => [achar(ref.todas(r), alvo)].filter(Boolean)
  if (tipo === 'esclarecer') return { tipo, opcoes: opcoes() }
  // As duas ações só existem com quem guarda a entrada. Outro nome não pode virar um pedido a essa pessoa.
  if (['subornar', 'persuadir'].includes(tipo) && alvo && achar(r.npcs, alvo) !== a.entrada.npc) {
    return { tipo: 'esclarecer', opcoes: opcoes() }
  }
  const passo = { tipo }
  const [campo, colecao] = ref.campos[tipo] ?? []
  if (campo) {
    const conhecida = r[colecao].some(x => x.id === alvo)
    Object.assign(passo, { [campo]: conhecida ? alvo : null, referencia: conhecida ? null : alvo })
    if (alvo && !conhecida) passo.desconhecido = true
  }
  if (tipo === 'comprar') passo.quantidade = quantidade
  if (limpo(etapa.detalhe) && !informativas.includes(tipo)) passo.ressalva = true
  return passo
}

const listar = ({ passos, primeiro, segundo }) => passos ?? [primeiro, segundo].filter(Boolean)

module.exports = { traduzir, listar, achar }
