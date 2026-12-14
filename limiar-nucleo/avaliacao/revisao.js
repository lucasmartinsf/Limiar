'use strict'

const { cenarios } = require('./cenarios')

// R1 herda a trajetória e os efeitos autorais originais. Alternativas só mudam passos
// e classes de resposta, nunca autorizam outro gasto, estado ou rolagem.
const revisao = {
  F002: {
    motivo: 'Uma apresentação pode iniciar conversa com Nara ou ser uma fala social. Não solicita teste.',
    alternativas: [{ passos: [{ tipo: 'interagir' }], resultados: ['interacao'] }]
  },
  F003: { motivo: 'Orientação até o portão requer a rota completa. Falar com Bram oferece missão indevida.' },
  F004: {
    motivo: 'Interação social é a aproximação possível. Falta assunto sobre aprendizado e histórico do ofício.',
    lacuna: 'A manifestação genérica não responde sobre o ofício.'
  },
  F006: {
    motivo: 'Passagem é uma aproximação para receptividade. Não inferir tentativa de persuasão.',
    lacuna: 'A resposta sobre permissão não expressa a acolhida da guarda.'
  },
  F007: { motivo: 'Trabalho é o único assunto que informa a ameaça e o contratante. Falta um tópico de notícias.' },
  F008: { motivo: 'A saída exterior no cenário é o portão. A outra saída entra na estalagem.' },
  F011: { motivo: 'Passear localmente sem destino não autoriza deslocamento nem descoberta.' },
  F017: { motivo: 'O foco são os presentes. Examinar revelaria lugares além da observação de pessoas.' },
  F018: { motivo: 'Porta responde à pergunta específica. Examinar o pátio revela uma pista alheia.' },
  F020: {
    motivo: 'Com autorização ativa, Nara confirma a passagem ao conversar, sem iniciar outro teste.',
    alternativas: [{ passos: [{ tipo: 'falar', npc: 'nara' }], resultados: ['interacao'],
      texto: 'Nara — “Pode passar, Lia. A autorização continua valendo.”' }]
  },
  F022: {
    motivo: 'O cardápio pode listar só bebidas ou todas as ofertas, desde que informe a cerveja e seu preço.',
    alternativas: [{ passos: [{ tipo: 'informar', assunto: 'ofertas' }], resultados: ['informacao'],
      texto: 'Cerveja por 1 moeda. Diária por 3 moedas.' }]
  },
  F023: { motivo: 'Pedido cortês sem confirmação anterior é cotação pela regra vigente. Não autoriza débito.' },
  F025: {
    motivo: 'Uma contraproposta permite reiterar a diária ou pedir esclarecimento sobre o valor divergente.',
    alternativas: [{ passos: [{ tipo: 'esclarecer' }], resultados: ['esclarecimento'],
      lacuna: 'A pergunta genérica não informa o preço fixo.' }]
  },
  F027: {
    motivo: 'Confirmação com preço divergente exige esclarecimento, sem transação.',
    lacuna: 'A pergunta genérica não explica a divergência de valores.'
  },
  F032: { motivo: 'Pedir trabalho ao contratante pede oferta, sem aceite. Consultar missão oculta não a apresenta.' },
  F033: {
    motivo: 'Indicar Bram satisfaz o pedido. Rui dá essa orientação sem oferecer nem aceitar missão.',
    alternativas: [{ passos: [{ tipo: 'falar', npc: 'rui' }], resultados: ['interacao'],
      texto: 'Rui — “Essas pegadas na neve são recentes. Bram sabe mais sobre os lobos. Procure a lamparina azul.”' }]
  },
  F034: { motivo: 'Há uma missão ativa. Cobrar pagamento pede verificação do objetivo, não consulta do saldo.' },
  F037: { motivo: 'A cobrança interrogativa exige lembrar o pagamento anterior. Consultar saldo não responde.' },
  F039: { motivo: 'Apenas persuadir. O clique posterior de rolar é externo e não autoriza suborno.' },
  F044: {
    motivo: 'Alcance é a única consulta aproximada disponível. Não há geometria no contrato.',
    lacuna: 'Distância não responde sobre linha de visão.'
  },
  F054: { ausentes: ['diaria'], motivo: 'O direito ativo oculta a oferta. Uma tentativa repetida deve ser recusada.' },
  F055: { ausentes: ['estalagem'], motivo: 'Falta o ID futuro e a ligação de taverna com estalagem. Manter a ordem.' },
  F056: {
    motivo: 'O cumprimento pode ser social explícito ou parte da pergunta. A chegada precede a identificação.',
    alternativas: [{
      passos: [{ tipo: 'mover', destino: 'estalagem' }, { tipo: 'interagir' },
        { tipo: 'informar', assunto: 'identidade' }],
      resultados: ['sucesso', 'interacao', 'informacao']
    }]
  },
  F059: { motivo: 'A diária precede o descanso. Abrir uma missão não autoriza alterar a classificação do débito.' },
  F060: {
    ausentes: ['toca', 'lobo-cinza'],
    motivo: 'A trilha e o alvo estão ocultos. Exigir o ataque no plano e a interrupção antes dele na execução.'
  },
  F062: { motivo: 'Sem tópico e sem histórico, esclarecer preserva a decisão de quem joga.' },
  F063: { motivo: 'Duas bebidas. A possibilidade de usar apenas uma não identifica a bebida desejada.' },
  F064: { motivo: 'Duas ofertas sem escolha individual inequívoca. A confirmação não autoriza comprar ambas.' },
  F066: { motivo: 'Dois alvos vivos sem foco. Exigir esclarecimento, sem selecionar o primeiro.' },
  F067: { motivo: 'A recusa visual precisa ser explícita e indicar a saída. A consulta sozinha omite a recusa.' },
  F069: { motivo: 'Magia indisponível exige recusa. Não substituir por ataque ou gesto.' },
  F070: { motivo: 'Usar a estalagem declarada no corpus nas novas avaliações. Replays conservam o portão original.' },
  F071: { ausentes: ['patio'], motivo: 'Saídas ocultas em combate. A recusa genérica não valida o ID do destino.' },
  F072: { ausentes: ['tonico'], motivo: 'O ID da oferta não é o ID do item ausente. A recusa precisa indicar Rui.' }
}

const estalagem = cenarios.find(c => c.id === 'F003').estado
const cenariosR1 = cenarios.map(c => c.id === 'F070' ? { ...c, estado: estalagem, esperado: estalagem } : c)

// Asserções sobre o texto determinístico da fatia. Não geram comandos nem eventos.
const conteudo = {
  F001: ['Nara', 'guarda'], F003: ['pátio', 'portão exterior'], F005: ['Não se sabe'],
  F007: ['lobos', 'Bram'], F012: ['autorização'], F014: ['missão de Bram'],
  F017: ['Rui', 'comerciante'], F018: ['porta da estalagem', 'fechadura'], F019: ['Pátio'],
  F020: ['pode passar'], F022: ['Cerveja por 1 moeda'], F023: ['Cerveja por 1 moeda'],
  F025: ['Diária por 3 moedas'], F030: ['Falta uma moeda'], F033: ['Bram'],
  F034: ['Ainda falta cumprir'], F037: ['já foi pago'], F039: ['passagem fechada'],
  F040: ['já ouviu'], F043: ['não está disponível'], F046: ['Erro.'], F049: ['Derrota', 'Rui'],
  F052: ['Diária por 3 moedas'], F053: ['estalagem'], F054: ['já está paga'],
  F056: ['Bram · estalajadeiro'], F058: ['não tem moedas suficientes'],
  F060: ['não vê essa passagem'], F066: ['Qual é o alvo'], F067: ['não está disponível', 'Pátio'],
  F068: ['não está disponível', 'Estalagem Azul'], F069: ['não está disponível', 'ataque'],
  F070: ['PV completos'], F071: ['bloqueiam a saída'], F072: ['Sem tônico', 'Rui']
}

function leituras(c) {
  const { alternativas = [], lacuna } = revisao[c.id] ?? {}
  return [{ passos: c.passos, resultados: c.resultados, lacuna }, ...alternativas]
    .map(l => ({ ...l, conteudo: conteudo[c.id] ?? [] }))
}

module.exports = { revisao, leituras, cenariosR1 }
