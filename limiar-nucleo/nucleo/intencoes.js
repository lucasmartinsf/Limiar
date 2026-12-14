'use strict'

const acoes = require('./acoes')
const { aplicarConjunto } = require('./eventos')
const { presentes } = require('./estado')
const { exigir } = require('./integridade')

const assuntos = [
  'identidade', 'saidas', 'portao', 'passagem', 'porta', 'trabalho', 'alcance', 'autoridade', 'saldo',
  'inventario', 'ofertas', 'venda-tonico', 'venda-cerveja', 'diaria', 'missao'
]

function consultar(a, e, assunto) {
  const p = e.personagem
  const saidas = acoes.caminhos(a, e).map(s => s.nome).join(', ')
  switch (assunto) {
    case 'identidade':
      return presentes(e).map(n => {
        const perfil = a.npcs.find(i => i.id === n.id)
        return perfil.nome + ' · ' + perfil.papel
      }).join(', ') || 'Não há ninguém aqui para responder.'
    case 'saidas': return saidas ? 'Saídas visíveis: ' + saidas + '.' : 'Sem saída disponível agora.'
    case 'portao': return 'Da estalagem, volte ao pátio e siga para o portão exterior.'
    case 'porta': return 'A porta da estalagem dá para o pátio. Não há informação sobre fechadura.'
    case 'autoridade': return 'Não se sabe quem governa estas terras.'
    case 'trabalho': return 'Os lobos atacam as provisões. Procure Bram na Estalagem Azul.'
    case 'passagem': return e.flags.autorizacao ? 'Você já pode passar.' : 'Nara ainda precisa autorizar sua entrada.'
    case 'saldo': return 'Saldo em moedas: ' + p.dinheiro.moedas + '.'
    case 'inventario':
      return p.inventario.map(i => a.itens.find(t => t.id === i.id).nome + ' × ' + i.quantidade).join(', ')
    case 'alcance': {
      if (!e.combate) return 'Não há combate em andamento.'
      const vivos = a.encontros[e.combate.encontro].inimigos.filter(i => e.combate.inimigos[i.id].pv)
      return vivos.map(i => i.nome + ' a ' + e.combate.inimigos[i.id].distancia + ' pés').join(', ')
    }
    case 'missao':
      return Object.entries(a.missoes).filter(([id, m]) => e.missoes[id] !== m.oferta.de)
        .map(([id, m]) => m.nome + ' · ' + e.missoes[id] + '. ' + m.pedido).join('\n') || 'Nenhuma missão conhecida.'
    default:
      return acoes.ofertas(a, e).filter(o => assunto === 'ofertas' || o.id === assunto).map(o => {
        const item = a.itens.find(i => i.id === o.entrega.item)
        return (item?.nome ?? 'Diária') + ' por ' + o.preco + (o.preco === 1 ? ' moeda.' : ' moedas.')
      }).join(' ') || 'Essa oferta não está disponível aqui.'
  }
}

function passo(a, e, rolar, acao) {
  const simples = (resultado, texto) => ({ eventos: [], interacao: { resultado, texto } })
  switch (acao.tipo) {
    case 'informar': return simples('informacao', consultar(a, e, acao.assunto))
    case 'interagir': return simples('interacao', 'Você se manifesta. A cena continua.')
    case 'esclarecer': {
      const pergunta = e.combate ? 'Qual é o alvo ou a ação?' : 'Qual ação, item ou destino você tem em mente?'
      return simples('esclarecimento', pergunta)
    }
    case 'naoSuportada': {
      const opcoes = e.combate ? 'Aproxime-se, ataque, use fôlego ou encerre o turno.' : consultar(a, e, 'saidas')
      return simples('naoSuportada', 'Essa ação não está disponível. ' + opcoes)
    }
    default: return acoes.resolver(a, e, rolar, acao)
  }
}

// Um pedido, uma confirmação. Só decisões de jogo podem confirmar um prefixo.
function resolver(a, e, rolar, proposta, pedido) {
  const eventos = []
  const etapas = []
  const linhas = []
  const interacao = { pedido, etapas }
  for (const acao of proposta.passos) {
    let dados = 0
    const r = passo(a, e, grupo => {
      dados++
      return rolar(grupo)
    }, acao)
    const { resultado, texto, teste } = r.interacao
    exigir(resultado, 'Resultado ausente')
    if (teste) interacao.teste = teste
    etapas.push({ tipo: acao.tipo, resultado, eventos: r.eventos.length, rolagens: dados })
    linhas.push(texto)
    eventos.push(...r.eventos)
    if (r.eventos.length) e = aplicarConjunto(a, e, r.eventos)
    if (!['sucesso', 'interacao', 'informacao'].includes(resultado) || e.pendencia) break
    if (['atacar', 'passar', 'rolar', 'cancelar'].includes(acao.tipo)) break
  }
  if (etapas.length < proposta.passos.length) {
    linhas.push('Sequência interrompida. Os passos restantes foram descartados.')
  }
  interacao.texto = linhas.join('\n')
  interacao.resultado = etapas.at(-1).resultado
  return { eventos, interacao }
}

module.exports = { resolver, assuntos }
