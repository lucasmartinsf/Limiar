'use strict'

const { entradaDisponivel, presentes, saidas } = require('./estado')
const { exigir, campos } = require('./integridade')
const combate = require('./combate')

function validar(acao, pendencia) {
  const tipos = pendencia ? ['rolar', 'cancelar'] : [
    'mover', 'examinar', 'falar', 'persuadir', 'subornar', 'comprar', 'usar', 'descansar', 'aceitar', 'entregar',
    'confirmar', ...combate.comandos
  ]
  exigir(tipos.includes(acao?.tipo), 'Comando desconhecido')
  const alvo = {
    mover: 'destino', falar: 'npc', comprar: 'oferta', usar: 'item', aceitar: 'missao', entregar: 'missao',
    aproximar: 'alvo', atacar: 'alvo', confirmar: 'proposta'
  }[acao.tipo]
  const chaves = alvo ? ['tipo', alvo] : ['tipo']
  if (acao.tipo === 'comprar') {
    chaves.push('quantidade')
    exigir(Number.isSafeInteger(acao.quantidade) && acao.quantidade > 0, 'Quantidade inválida')
  }
  campos(acao, chaves)
  if (alvo) exigir(typeof acao[alvo] === 'string' && acao[alvo].trim(), 'ID inválido')
}

function atende(e, exige) {
  if (!exige) return true
  if (exige.missao) return e.missoes[exige.missao] === exige.estado
  if (exige.encontro) return e.encontros[exige.encontro] === exige.estado
  return e.flags[exige.flag] === exige.valor
}

function caminhos(a, e) {
  if (e.combate) return []
  const visiveis = []
  for (const { para, exige } of saidas(a, e)) {
    const livre = atende(e, exige)
    // A trilha da missão fica oculta até a inspeção das pegadas ou a liberação da passagem.
    if (exige?.missao && !livre && !e.conhecidos.includes(para)) continue
    const local = a.locais.find(l => l.id === para)
    let bloqueio = null
    const encontro = Object.entries(a.encontros).find(([, m]) => m.local === para)
    if (encontro) {
      const [id, { exige }] = encontro
      if (e.encontros[id] !== exige.estadoEncontro) bloqueio = 'Você já venceu este encontro.'
      else if (!livre || !atende(e, exige)) bloqueio = 'Aceite a missão de Bram antes de entrar na toca.'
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

function descricao(a, e) {
  const local = e.personagem.local
  const venceu = Object.entries(a.encontros).some(([id, m]) =>
    m.local === local && e.encontros[id] === m.vitoria.estado)
  if (venceu) return 'A toca está em silêncio. A trilha está livre.'
  if (e.combate) return 'O eco dos rosnados se mistura ao vento na entrada da toca.'
  return a.locais.find(l => l.id === local).descricao
}

function resposta(pedido, texto, eventos = [], teste, semEfeito = 'falha') {
  let resultado = eventos.length ? 'sucesso' : semEfeito
  if (eventos.some(e => e.tipo === 'pendencia' && e.valor)) resultado = 'pendencia'
  if (teste && !teste.sucesso) resultado = 'falha'
  const interacao = { pedido, texto, resultado }
  if (teste) interacao.teste = teste
  return { eventos, interacao }
}

function presente(e, id) {
  return presentes(e).some(n => n.id === id)
}

function conversar(a, e, id) {
  if (!presente(e, id)) {
    return resposta('Falar', 'Não há ninguém aqui a quem dirigir essa pergunta.')
  }
  const npc = a.npcs.find(n => n.id === id)
  const dialogo = (pedido, texto, eventos) => resposta(pedido, texto, eventos, null, 'interacao')
  const trabalho = Object.entries(a.missoes).find(([, m]) => m.npc === id)
  if (trabalho) {
    const [missao, m] = trabalho
    const fase = e.missoes[missao]
    const pedido = 'Falar com ' + npc.nome
    if (fase === m.oferta.de || fase === m.oferta.para) {
      const eventos = fase === m.oferta.de ? [{ tipo: 'missao', id: missao, estado: m.oferta.para }] : []
      const fala = npc.nome + ' — “' + m.pedido + ' Pago ' + m.recompensa.moedas + ' moedas.”'
      return dialogo(pedido, fala, eventos)
    }
    if (fase === m.objetivo.de && !cumpriu(e, m)) return dialogo(pedido, npc.nome + ' — “' + m.pedido + '”')
    if (fase === m.objetivo.de || fase === m.objetivo.para) {
      const eventos = fase === m.objetivo.de ? [{ tipo: 'missao', id: missao, estado: m.objetivo.para }] : []
      return dialogo(pedido, npc.nome + ' — “Ouvi o sino se calar. Como foi a jornada?”', eventos)
    }
  }
  // Depois da vitória, ninguém fala dos lobos como ameaça presente.
  const calmaria = Object.values(a.missoes).some(m => cumpriu(e, m))
  let fala
  if (npc.id === a.entrada.npc) {
    if (!entradaDisponivel(a, e)) fala = 'Pode passar, Lia. A autorização continua valendo.'
    else if (opcoes(a, e).persuadir) fala = 'Alto, viajante. Por que eu deveria deixar você entrar?'
    else fala = 'Ainda não me convenceu. Algumas moedas talvez mudem minha opinião.'
  } else if (npc.id === 'rui') {
    fala = calmaria ? 'Sem uivos, a feira volta a respirar.' :
      'Essas pegadas na neve são recentes. Bram sabe mais sobre os lobos. Procure a lamparina azul.'
  } else {
    fala = 'Entre, aqueça as mãos. ' + (calmaria ? 'A trilha está calma, graças a você.' :
      'Deixo a luz azul acesa para quem volta da trilha. Ouviu os uivos?')
  }
  return dialogo('Falar com ' + npc.nome, npc.nome + ' — “' + fala + '”')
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
  if (e.combate || combate.comandos.includes(tipo)) return combate.resolver(a, e, rolar, acao)
  if (tipo === 'mover') {
    const saida = caminhos(a, e).find(s => s.id === acao.destino)
    if (!saida) return resposta('Caminhar', 'Você não vê essa passagem daqui.')
    const pedido = 'Ir para ' + saida.nome
    if (saida.bloqueio) return resposta(pedido, saida.bloqueio)
    const encontro = Object.keys(a.encontros).find(id => a.encontros[id].local === saida.id)
    if (encontro) return combate.resolver(a, e, rolar, acao, encontro)
    return resposta(pedido, a.locais.find(l => l.id === saida.id).descricao, [{ tipo, local: saida.id }])
  }
  if (tipo === 'examinar') {
    const lugar = a.locais.find(l => l.id === e.personagem.local)
    const descobertas = lugar.saidas.filter(s => !e.conhecidos.includes(s.para))
    const eventos = descobertas.map(s => ({ tipo: 'descobrir', local: s.para }))
    const pista = descobertas.some(s => s.exige?.missao) ? ' As pegadas revelam a trilha até a toca dos lobos.' : ''
    return resposta('Examinar o local', descricao(a, e) + pista, eventos, null, 'informacao')
  }
  if (tipo === 'falar') return conversar(a, e, acao.npc)
  if (tipo === 'comprar') return comprar(a, e, acao)
  if (tipo === 'usar') return usar(a, e, acao.item)
  if (tipo === 'descansar') return descansar(a, e)
  if (tipo === 'aceitar' || tipo === 'entregar') return tratarMissao(a, e, acao)
  exigir(['persuadir', 'subornar', 'rolar', 'cancelar'].includes(tipo), 'Ação desconhecida')
  return resolverEntrada(a, e, rolar, tipo)
}

function ofertas(a, e) {
  return a.comercio.ofertas.filter(o => {
    if (!presente(e, o.npc)) return false
    const direito = o.entrega.direito
    return !direito || (a.descanso.local === e.personagem.local && !e.direitos[direito])
  })
}

function comprar(a, e, { oferta, quantidade }) {
  const o = ofertas(a, e).find(o => o.id === oferta)
  if (!o) {
    const reservada = a.comercio.ofertas.some(i =>
      i.id === oferta && i.entrega.direito && e.direitos[i.entrega.direito])
    return resposta('Comprar', reservada ? 'A sua diária já está paga.' : 'Essa oferta não está disponível aqui.')
  }
  if (!Number.isSafeInteger(quantidade) || quantidade < 1 || (o.limite && quantidade > o.limite)) {
    return resposta('Comprar', 'Essa quantidade não está disponível.')
  }
  const total = quantidade * o.preco
  if (!Number.isSafeInteger(total) || total > e.personagem.dinheiro.moedas) {
    const falta = total - e.personagem.dinheiro.moedas
    return resposta('Comprar', falta === 1 ? 'Falta uma moeda para essa compra.' : 'Saldo insuficiente.')
  }
  const { direito, item, valor } = o.entrega
  const debito = { tipo: 'moedas', delta: -total }
  if (direito) {
    return resposta('Contratar hospedagem', 'Bram reservou um quarto para você. A diária já está paga.', [
      debito, { tipo: 'direito', id: direito, valor }
    ])
  }
  const delta = quantidade * o.entrega.quantidade
  const atual = e.personagem.inventario.find(i => i.id === item)?.quantidade ?? 0
  if (!Number.isSafeInteger(atual + delta)) return resposta('Comprar', 'A quantidade excede o limite do inventário.')
  const nome = a.itens.find(i => i.id === item).nome
  const recibo = 'Você pagou ' + total + (total === 1 ? ' moeda.' : ' moedas.')
  return resposta('Comprar ' + nome + ' × ' + delta, recibo, [debito, { tipo: 'inventario', item, delta }])
}

const narrativo = item => Boolean(item) && !item.slot && !item.uso

// Ordem das verificações: consumível narrativo (sem slot e sem uso) gasta 1 com qualquer PV e não tem outro efeito;
// item com uso (tônico) só é gasto quando cura; item com slot ou desconhecido não pode ser usado.
function usar(a, e, item) {
  const produto = a.itens.find(i => i.id === item)
  const posse = e.personagem.inventario.find(i => i.id === item)
  if (narrativo(produto)) {
    if (!posse) return resposta('Usar item', 'Você não tem ' + produto.nome + '.')
    return resposta('Usar ' + produto.nome, 'Item consumido: ' + produto.nome + '.', [
      { tipo: 'inventario', item, delta: -1 }
    ])
  }
  const uso = produto?.uso
  if (!uso || !posse || posse.quantidade < uso.consumir) {
    return resposta('Usar item', uso && !posse ? 'Sem tônico. Procure Rui no pátio.' : 'Não pode usar esse item.')
  }
  const pv = e.personagem.pv
  const cura = Math.min(uso.curarPv, pv.maximo - pv.atuais)
  if (!cura) return resposta('Usar item', 'Você já está com os PV completos.')
  return resposta('Usar ' + produto.nome, 'Você recuperou ' + cura + ' PV.', [
    { tipo: 'inventario', item, delta: -uso.consumir }, { tipo: 'pv', delta: cura }
  ])
}

const minutosDescanso = 480

function podeDescansar(a, e) {
  const { local, consumirDireito } = a.descanso
  return e.personagem.local === local && e.direitos[consumirDireito] &&
    a.comercio.ofertas.some(o => o.entrega.direito === consumirDireito && presente(e, o.npc))
}

function descansar(a, e) {
  if (!podeDescansar(a, e)) {
    return resposta('Descansar', 'Você precisa de uma diária e da presença de Bram na estalagem.')
  }
  const { consumirDireito, restaurarPv, restaurarRecursos } = a.descanso
  const eventos = [
    { tipo: 'direito', id: consumirDireito, valor: false },
    { tipo: 'avancarRelogio', minutos: minutosDescanso }
  ]
  const { pv, recursos } = e.personagem
  if (restaurarPv && pv.atuais < pv.maximo) eventos.push({ tipo: 'pv', delta: pv.maximo - pv.atuais })
  for (const recurso of restaurarRecursos) {
    const { atual, maximo } = recursos[recurso]
    if (atual < maximo) eventos.push({ tipo: 'recurso', recurso, delta: maximo - atual })
  }
  return resposta('Descansar', 'Você acorda na Estalagem Azul com o fôlego renovado. A diária foi usada.', eventos)
}

function cumpriu(e, m) {
  return e.encontros[m.objetivo.encontro] === m.objetivo.resultado
}

function podeEntregar(e, m, fase) {
  return presente(e, m.npc) && e.personagem.local === m.recompensa.local && cumpriu(e, m) &&
    (fase === m.objetivo.de || fase === m.recompensa.de)
}

function tratarMissao(a, e, { tipo, missao: id }) {
  const m = Object.hasOwn(a.missoes, id) && a.missoes[id]
  const fase = e.missoes[id]
  if (!m || !presente(e, m.npc) || fase === m.oferta.de) {
    return resposta('Missão', 'Você precisa conversar com quem oferece o trabalho.')
  }
  if (fase === m.recompensa.para) return resposta(m.nome, 'Este trabalho já foi pago.')
  if (tipo === 'aceitar') {
    if (fase !== m.aceite.de) return resposta(m.nome, 'Você já aceitou esse trabalho.')
    return resposta('Aceitar · ' + m.nome, 'O pedido de Bram está no seu diário.', [
      { tipo: 'missao', id, estado: m.aceite.para }
    ])
  }
  if (!podeEntregar(e, m, fase)) return resposta(m.nome, 'Ainda falta cumprir o pedido. ' + m.pedido)
  const eventos = []
  if (fase === m.objetivo.de) eventos.push({ tipo: 'missao', id, estado: m.objetivo.para })
  eventos.push({ tipo: 'missao', id, estado: m.recompensa.para }, { tipo: 'moedas', delta: m.recompensa.moedas })
  return resposta('Entregar · ' + m.nome, 'Bram agradece e paga ' + m.recompensa.moedas + ' moedas.', eventos)
}

module.exports = {
  validar, caminhos, opcoes, resolver, descricao, ofertas, podeDescansar, minutosDescanso, cumpriu, podeEntregar,
  narrativo
}
