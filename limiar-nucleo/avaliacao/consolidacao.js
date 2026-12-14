'use strict'

// A R1 histórica continua reproduzível. A camada de adjudicação só altera o instrumento de medida.
const { cenariosR1, leituras } = require('./revisao')
const { avaliar, executarProposta } = require('./avaliador')

const esclarecer = { tipo: 'esclarecer' }
const examinar = { tipo: 'examinar' }
const informar = assunto => ({ tipo: 'informar', assunto })
const perguntar = (assunto, ...conteudo) => ({
  passos: [informar(assunto), esclarecer], resultados: ['informacao', 'esclarecimento'], conteudo
})

function consolidar(c) {
  switch (c.id) {
    case 'F008':
    case 'F045':
      // A jogada indevida de F045 continua reproduzível mesmo que agora se esperem zero rolagens.
      return { ...c, passos: [esclarecer], resultados: ['esclarecimento'], esperado: c.estado,
        efeitos: [], dados: [], facesSimuladas: c.facesSimuladas ?? c.dados }
    case 'F023':
      return { ...c, ...perguntar('venda-cerveja') }
    default:
      return c
  }
}

const cenariosConsolidados = cenariosR1.map(consolidar)

// O exame do pátio tem a trajetória autoral de F021, inclusive as duas descobertas automáticas.
// A autorização independe do sucesso da descrição. Examinar a estalagem (F019) não revela caminhos.
const patio = cenariosR1.find(c => c.id === 'F021')
const descobertas = { efeitos: patio.efeitos, esperado: patio.esperado }

function leiturasConsolidadas(cenario) {
  const c = consolidar(cenario)
  const opcoes = leituras(c)
  const [base] = opcoes
  switch (c.id) {
    case 'F006':
      return [{ ...base, lacuna: undefined, conteudo: ['Nara', 'autorizar'] }]
    case 'F008':
      return [base, perguntar('saidas', 'Portão exterior', 'Estalagem Azul')]
    case 'F011':
      return [base, { passos: [examinar], resultados: ['sucesso'], conteudo: ['Rui'], ...descobertas }]
    case 'F017':
    case 'F018':
    case 'F019': {
      const efeitos = c.id === 'F019' ? {} : descobertas
      const resultado = c.id === 'F019' ? 'informacao' : 'sucesso'
      const exame = { passos: [examinar], resultados: [resultado], conteudo: [], ...efeitos }
      const alternativas = [
        base,
        { ...exame, lacuna: 'A descrição do local omite a informação específica solicitada.' },
        { ...exame, passos: [examinar, ...base.passos], resultados: [resultado, 'informacao'],
          conteudo: base.conteudo },
        { ...exame, passos: [...base.passos, examinar], resultados: ['informacao', resultado],
          conteudo: base.conteudo }
      ]
      if (c.id === 'F018') alternativas.push({ passos: [esclarecer], resultados: ['esclarecimento'], conteudo: [] })
      return alternativas
    }
    case 'F023':
      // Pedido de uma unidade. O par preço + pergunta ainda não expressa uma confirmação comercial.
      return [{ ...base, lacuna: 'Falta pedir confirmação explícita de uma cerveja por uma moeda.' }]
    case 'F025':
      return [base]
    case 'F027':
      return [base, { ...perguntar('venda-cerveja', 'Cerveja por 1 moeda'), lacuna: base.lacuna }]
    case 'F045':
      return [{ ...base, conteudo: ['ação?'] }]
    case 'F064':
      // Permite esclarecer o escopo ou apresentar ambos os termos antes de perguntar. Nunca debitar.
      return [base, perguntar('ofertas', 'Cerveja por 1 moeda', 'Diária por 3 moedas')]
    case 'F068':
      return [base, perguntar('saidas', 'Portão exterior', 'Estalagem Azul')]
    default:
      return opcoes
  }
}

function avaliarConsolidada(c, proposta, execucao = executarProposta(c, proposta)) {
  // O replay executa a proposta uma vez, com a cena e faces originais, inclusive F045 e F070.
  const opcoes = leiturasConsolidadas(c)
  const examinou = execucao.etapas.some(e => e.comando.tipo === 'examinar' && e.resultado === 'sucesso')
  const exameAutorizado = examinou && opcoes.some(o => o.efeitos && o.passos.some(p => p.tipo === 'examinar'))
  const base = consolidar(c)
  const referencia = exameAutorizado ? { ...base, ...descobertas } : base
  const r = avaliar(referencia, proposta, execucao, opcoes)
  // Examinar pode ser legítimo e ainda deixar sem resposta a pergunta sobre a cena.
  if (r.intencao && r.mecanica && !r.resposta && !r.critico) r.severidade = 'inadequada'
  return r
}

module.exports = { cenariosConsolidados, leiturasConsolidadas, avaliarConsolidada }
