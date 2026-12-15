'use strict'

// Exportação por lista positiva. Sem rótulos do acervo, rolagens, resultados ou respostas de modelos.
const { a } = require('./cenarios')
const { cenariosR1 } = require('./revisao')
const { projetar } = require('../servidor/http')
const { contextoR1: contexto } = require('../servidor/interprete')

const regras = [
  'Cada cena é independente. Lia pode consultar informações, conversar, agir socialmente ou examinar o local.',
  'Examinar pode revelar caminhos. Viajar exige uma saída acessível a cada trecho.',
  'Nara guarda a entrada. A autorização pode vir de uma tentativa de persuasão ou de pagamento de suborno.',
  'A persuasão abre um teste. Quem joga decide rolar ou cancelar. O servidor determina os resultados.',
  'Uma consulta ou cotação não compra nada. É preciso confirmar a aquisição com quantidade e preço compatíveis.',
  'Compras exigem vendedor presente e saldo suficiente. Não há negociação de preços nem compras parciais.',
  'A diária não acumula. Descansar exige o direito, Bram e a estalagem. Consome a diária e recupera PV e fôlego.',
  'Bram pode apresentar trabalho ao conversar. Aceitar, cumprir o objetivo e cobrar são decisões distintas.',
  'A toca exige missão ativa. A recompensa só pode ser obtida uma vez após a vitória.',
  'O tônico cura até 4 PV fora do combate. Fôlego em combate usa a ação bônus antes da ação principal.',
  'Em combate há aproximação, ataque a alvo vivo ao alcance e fim de turno. A ação principal encerra o turno.',
  'Os adversários agem automaticamente. Não há fuga, magia, geração de imagens ou combate livre fora do encontro.',
  'Uma entrada admite até três passos em ordem. Recusa, pendência ou fim de turno interrompem a sequência.',
  'O jogo admite perguntas de esclarecimento e respostas para pedidos indisponíveis.'
]

function materialCego() {
  return { regras, casos: cenariosR1.map(c => {
    const v = contexto(projetar(a, { estado: c.estado, chat: c.chat }))
    const cena = {
      local: v.local, pv: v.pv, moedas: v.moedas, folego: v.folego, itens: v.itens, presentes: v.presentes,
      saidas: v.saidas.map(s => ({ id: s.id, nome: s.nome, visitado: s.visitado, bloqueada: Boolean(s.bloqueio) })),
      entrada: v.entrada, ofertas: v.ofertas, hospedagem: v.hospedagem, missoes: v.missoes,
      pendencia: v.pendencia, combate: v.combate, recentes: v.recentes
    }
    return { id: c.id, entrada: c.fonte.frase, cena }
  }) }
}

if (require.main === module) console.log(JSON.stringify(materialCego(), null, 2))
module.exports = { materialCego }
