'use strict'

const { entradaDisponivel, presentes, saidas } = require('./estado')
const { exigir, campos } = require('./integridade')

function validar(acao, pendencia) {
  const tipos = pendencia ? ['rolar', 'cancelar'] : ['mover', 'examinar', 'falar', 'persuadir', 'subornar']
  exigir(tipos.includes(acao?.tipo), 'Comando desconhecido')
  const alvo = { mover: 'destino', falar: 'npc' }[acao.tipo]
  campos(acao, alvo ? ['tipo', alvo] : ['tipo'])
  if (alvo) exigir(typeof acao[alvo] === 'string' && acao[alvo].trim(), 'ID inválido')
}

function atende(e, exige) {
  if (!exige) return true
  if (exige.missao) return e.missoes[exige.missao] === exige.estado
  if (exige.encontro) return e.encontros[exige.encontro] === exige.estado
  return e.flags[exige.flag] === exige.valor
}

function caminhos(a, e) {
  const visiveis = []
  for (const { para, exige } of saidas(a, e)) {
    const livre = atende(e, exige)
    // A trilha da missão fica oculta até a inspeção das pegadas ou a liberação da passagem.
    if (exige?.missao && !livre && !e.conhecidos.includes(para)) continue
    const local = a.locais.find(l => l.id === para)
    let bloqueio = null
    if (Object.values(a.encontros).some(encontro => encontro.local === para)) {
      bloqueio = 'Indisponível nesta versão. O combate ainda não foi implementado.'
    } else if (!livre) {
      bloqueio = exige?.flag ? 'Você precisa de autorização para atravessar o portão.' : 'Passagem fechada.'
    }
    visiveis.push({ id: para, nome: local.nome, visitado: e.visitados.includes(para), bloqueio })
  }
  return visiveis
}

function opcoes(a, e) {
  const guarda = entradaDisponivel(a, e)
  return {
    persuadir: guarda && atende(e, a.entrada.persuasao.exige),
    suborno: guarda ? a.entrada.suborno.preco : null
  }
}

function resposta(pedido, texto, eventos = [], teste) {
  const interacao = { pedido, texto }
  if (teste) interacao.teste = teste
  return { eventos, interacao }
}

function conversar(a, e, id) {
  if (!presentes(e).some(n => n.id === id)) {
    return resposta('Falar', 'Não há ninguém aqui a quem dirigir essa pergunta.')
  }
  const npc = a.npcs.find(n => n.id === id)
  let fala
  if (npc.id === a.entrada.npc) {
    if (!entradaDisponivel(a, e)) fala = 'Pode passar, Lia. A autorização continua valendo.'
    else if (opcoes(a, e).persuadir) fala = 'Alto, viajante. Por que eu deveria deixar você entrar?'
    else fala = 'Ainda não me convenceu. Algumas moedas talvez mudem minha opinião.'
  } else if (npc.id === 'rui') {
    fala = 'Essas pegadas na neve são recentes. Bram sabe mais sobre os lobos. Procure a lamparina azul.'
  } else {
    fala = 'Entre, aqueça as mãos. Deixo a luz azul acesa para quem volta da trilha. Ouviu os uivos?'
  }
  return resposta('Falar com ' + npc.nome, npc.nome + ' — “' + fala + '”')
}

function resolverEntrada(a, e, rolar, tipo) {
  const { persuasao: regra, suborno } = a.entrada
  const encerrar = { tipo: 'pendencia', valor: null }
  const marcar = ({ flag, valor }) => ({ tipo: 'flag', id: flag, valor })
  if (tipo === 'rolar' || tipo === 'cancelar') {
    if (!e.pendencia) return resposta('Persuasão', 'Não há teste pendente.')
    if (tipo === 'cancelar') {
      return resposta('Cancelar teste', 'Você recua antes de tentar convencer Nara.', [encerrar])
    }
    const { total: face } = rolar({ chave: regra.pericia, quantidade: 1, lados: regra.dado })
    const bonus = e.personagem.pericias[regra.pericia].bonus
    const total = face + bonus
    const sucesso = total >= regra.cd
    const eventos = [encerrar, marcar(regra.tentativa)]
    if (sucesso) eventos.push(marcar(regra.sucesso))
    const texto = sucesso ? 'Nara dá um passo para o lado. “Pode entrar, Lia.”' : regra.falha
    return resposta('Rolar persuasão', texto, eventos, { face, bonus, total, sucesso })
  }

  const pedido = tipo === 'persuadir' ? 'Persuadir Nara' : 'Oferecer suborno'
  if (!atende(e, a.entrada.exige)) return resposta(pedido, 'Você já tem autorização para entrar.')
  if (!entradaDisponivel(a, e)) return resposta(pedido, 'Você precisa encontrar Nara no portão.')
  if (tipo === 'persuadir') {
    if (!atende(e, regra.exige)) return resposta(pedido, 'Nara já ouviu seu argumento.')
    return resposta(pedido, 'Nara cruza os braços e espera sua explicação.', [
      { tipo: 'pendencia', valor: { tipo: 'persuasao' } }
    ])
  }
  if (e.personagem.dinheiro.moedas < suborno.preco) {
    return resposta(pedido, 'Você não tem moedas suficientes para a oferta.')
  }
  return resposta(pedido, 'Nara guarda as moedas e libera sua entrada.', [
    { tipo: 'moedas', delta: -suborno.preco }, marcar(suborno.concede)
  ])
}

function resolver(a, e, rolar, acao) {
  const { tipo } = acao
  if (e.pendencia && tipo !== 'rolar' && tipo !== 'cancelar') {
    return resposta('Aguardando teste', 'Role ou cancele a persuasão antes de prosseguir.')
  }
  if (tipo === 'mover') {
    const saida = caminhos(a, e).find(s => s.id === acao.destino)
    if (!saida) return resposta('Caminhar', 'Você não vê essa passagem daqui.')
    const pedido = 'Ir para ' + saida.nome
    if (saida.bloqueio) return resposta(pedido, saida.bloqueio)
    return resposta(pedido, a.locais.find(l => l.id === saida.id).descricao, [{ tipo, local: saida.id }])
  }
  if (tipo === 'examinar') {
    const lugar = a.locais.find(l => l.id === e.personagem.local)
    const descobertas = lugar.saidas.filter(s => !e.conhecidos.includes(s.para))
    const eventos = descobertas.map(s => ({ tipo: 'descobrir', local: s.para }))
    const pista = descobertas.some(s => s.exige?.missao) ? ' As pegadas revelam a trilha até a toca dos lobos.' : ''
    return resposta('Examinar o local', lugar.descricao + pista, eventos)
  }
  if (tipo === 'falar') return conversar(a, e, acao.npc)
  exigir(['persuadir', 'subornar', 'rolar', 'cancelar'].includes(tipo), 'Ação desconhecida')
  return resolverEntrada(a, e, rolar, tipo)
}

module.exports = { validar, caminhos, opcoes, resolver }
