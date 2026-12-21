'use strict'

const { randomUUID } = require('node:crypto')
const { hash } = require('../arquivos')
const { ErroOperacao } = require('../campanhas')
const { traduzir } = require('../../nucleo/etapas')
const ref = require('../../nucleo/referencias')
const jogada = require('../../nucleo/jogada')
const acoes = require('../../nucleo/acoes')

const efeitos = {
  mover: 'Mudar de lugar. Pode iniciar combate, iniciativa e turnos inimigos, com risco de dano.',
  examinar: 'Investigar o local e possivelmente descobrir caminhos.',
  falar: 'Conversar e possivelmente abrir ou atualizar uma missão.',
  persuadir: 'Pedir passagem a Nara e abrir um teste. O dado exige outra decisão.',
  rolar: 'Rolar a persuasão, consumir a tentativa e talvez obter passagem.',
  cancelar: 'Encerrar o teste de persuasão sem rolar.',
  aproximar: 'Gastar movimento para reduzir a distância.',
  atacar: 'Gastar a ação e rolar o ataque. Pode causar dano, avançar a missão ou sofrer contra-ataques.',
  passar: 'Gastar a ação e passar o turno. Os inimigos podem se mover e atacar.',
  folego: 'Gastar bônus e fôlego para tentar recuperar PV.',
  usar: 'Consumir um item para tentar recuperar PV.',
  descansar: 'Usar uma diária, avançar 480 minutos e recuperar PV e recursos.',
  aceitar: 'Assumir a missão.',
  entregar: 'Concluir a missão e receber a recompensa se elegível.',
  comprar: 'Pedir os termos de compra. O pagamento exige outro aceite.',
  subornar: 'Pedir os termos do suborno a Nara. O pagamento exige outro aceite.',
  confirmar: 'Reapresentar termos, sem autorizar débito.',
  informar: 'Consultar a cena.', interagir: 'Registrar um gesto.', esclarecer: 'Pedir esclarecimento.',
  naoSuportada: 'Responder sobre um pedido indisponível.'
}

// O cartão usa a mesma resolução do motor. Com `texto`, inclui a proteção de ALPHA.A1 para "Vou até Bram".
function descrever(a, e, etapa, texto) {
  const p = traduzir(a, e, etapa)
  const r = ref.conhecidas(a, e)
  const procura = jogada.procurar(a, e, p, texto, r)
  let alvo = ''
  if (procura?.resposta) {
    return { tipo: p.tipo, alvo, quantidade: '', efeito: 'Nenhum deslocamento. Nada muda no jogo.',
      detalhe: etapa.detalhe ?? '', limite: null }
  }
  if (procura) {
    alvo = r.lugares.find(x => x.id === procura.comando.destino).nome
  } else if (Object.hasOwn(ref.campos, p.tipo)) {
    const { colecao, id } = ref.resolverReferencia(a, e, p, r)
    alvo = r[colecao].find(x => x.id === id)?.nome ?? 'alvo não identificado'
  } else if (p.tipo === 'informar') {
    alvo = ref.todas(r).find(x => x.id === p.sobre)?.nome ?? p.assunto
  }
  const quantidade = p.quantidade ? ' × ' + p.quantidade : ''
  return {
    tipo: p.tipo, alvo, quantidade, efeito: efeitos[p.tipo], detalhe: etapa.detalhe ?? '',
    limite: p.total ?? null
  }
}

// O pedido tinha só esta etapa. A continuação (ordem 2) veio de um pedido com duas.
const sozinha = plano => plano.passos.length === 1 && plano.ordem === 1 && !plano.excedente

// Nunca entregar a sequência inteira ao motor, nem mesmo no aceite R3.A. A etapa seguinte só entra no texto de
// "Não executado" e, se for a única que sobrou, na pergunta de sim ou não (ALPHA.A2).
function resolver(a, e, rolar, plano, aberta, pergunta) {
  const { passos: [passo, seguinte], texto, aceite, manual, resposta } = plano
  if (aceite) {
    if (aberta?.id !== aceite || aberta.depois || aberta.cobrancas.length !== 1) {
      throw new ErroOperacao(409, 'proposta_vencida')
    }
    return jogada.aceitar(a, e, rolar, aberta)
  }
  if (resposta) {
    if (pergunta?.id !== resposta) throw new ErroOperacao(409, 'proposta_vencida')
    return jogada.responder(a, e, rolar, pergunta, texto)
  }
  if (manual && !['comprar', 'subornar'].includes(passo.tipo)) return acoes.resolver(a, e, rolar, passo)
  const proposta = { passos: [passo], sozinha: sozinha(plano), seguinte: plano.excedente ? null : seguinte }
  return jogada.resolver(a, e, rolar, proposta, texto, aberta)
}

class RequerDado extends Error {}

function previa(a, c, plano) {
  const [atual, seguinte] = plano.passos
  // Botões manuais e pedidos com duas etapas não passam pela proteção de ALPHA.A1, nem no motor nem no cartão.
  const frase = plano.manual || !sozinha(plano) ? '' : plano.texto
  const resumo = descrever(a, c.estado, atual, frase)
  let termos = null
  let aviso = ''
  try {
    // Sem acesso à semente, sem revelar descobertas ou resultados antecipados.
    const semDado = () => { throw new RequerDado() }
    const { interacao, eventos } = resolver(a, c.estado, semDado, plano, c.proposta, c.pergunta)
    termos = plano.aceite ? c.proposta : interacao.proposta
    if (eventos.length && resumo.alvo === 'alvo não identificado') throw new ErroOperacao(409, 'alvo_inseguro')
    if (['esclarecimento', 'falha'].includes(interacao.resultado)) aviso = interacao.texto
  } catch (erro) {
    if (!(erro instanceof RequerDado)) throw erro
    if (resumo.alvo === 'alvo não identificado') throw new ErroOperacao(409, 'alvo_inseguro')
    aviso = 'A resolução pode exigir dados. Os resultados só serão sorteados após a confirmação.'
  }
  if (plano.aceite) resumo.efeito = 'Autorizar o débito pelos termos abaixo, sujeito à validação da mesa.'
  return {
    ...resumo, aviso, texto: plano.manual ? '' : plano.texto, pagamento: Boolean(plano.aceite),
    termos: termos ? { etapas: termos.etapas, total: termos.total } : null,
    ordem: plano.ordem, seguinte: seguinte ? descrever(a, c.estado, seguinte, frase) : null,
    excedente: Boolean(plano.excedente), encerraOferta: Boolean(c.proposta && !plano.aceite)
  }
}

function vincular(a, c, plano) {
  const resumo = previa(a, c, plano)
  const vinculo = [c.id, c.revisao, plano, resumo]
  return { plano, resumo, digest: hash(JSON.stringify(vinculo)) }
}

function propor(a, c, plano) {
  return { ...vincular(a, c, plano), id: randomUUID() }
}

async function confirmar(servico, c, s, pedido) {
  const { plano, digest } = s.pendente
  const tipo = s.pendente.resumo.tipo
  const a = servico.aventura
  if (vincular(a, c, plano).digest !== digest) throw new ErroOperacao(409, 'proposta_vencida')
  const acao = { tipo: 'revisada', proposta: s.pendente.id }
  const resultado = await servico.confirmar(c.id, { operacao: pedido.operacao, revisao: c.revisao, acao },
    (e, rolar, _, aberta, pergunta) => resolver(a, e, rolar, plano, aberta, pergunta))
  s.pendente = null
  s.depois = null
  const passo = plano.passos[1]
  if (!passo) return
  const proxima = { operacao: plano.operacao, texto: plano.texto, passos: [passo], ordem: 2 }
  // Uma oferta não é pagamento. A continuação só pode ser reapresentada após o aceite explícito.
  if (resultado.proposta) s.depois = { oferta: resultado.proposta.id, proxima }
  else if (!resultado.estado.pendencia && ['sucesso', 'interacao', 'informacao'].includes(
    resultado.chat.at(-1).resultado) && !['atacar', 'passar', 'rolar', 'cancelar'].includes(tipo)) {
    s.pendente = propor(a, resultado, proxima)
  }
}

module.exports = { propor, confirmar }
