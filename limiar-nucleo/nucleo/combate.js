'use strict'

const { aplicar } = require('./eventos')
const { ca, alcance } = require('./estado')
const { exigir } = require('./integridade')

const comandos = ['aproximar', 'atacar', 'folego', 'passar']

function arma(a, p) {
  return a.itens.find(i => i.id === p.equipamento.arma && i.slot === 'arma')
}

function opcoes(a, e) {
  const c = e.combate
  if (!c) return null
  const m = a.encontros[c.encontro]
  const p = e.personagem
  const ativo = c.ordem[c.turno].id
  const turno = ativo === p.id && p.pv.atuais > 0
  const permite = tipo => turno && m.rodada.acoes.includes(tipo)
  const ordem = c.ordem.map(({ id }) => {
    if (id === p.id) return { id, nome: 'Lia' }
    const { nome } = m.inimigos.find(i => i.id === id)
    const { pv, distancia } = c.inimigos[id]
    return {
      id, nome, distancia, derrotado: pv === 0,
      aproximar: turno && pv > 0 && distancia > alcance && c.movimento > 0,
      atacar: permite('atacar') && c.acao && pv > 0 && distancia <= alcance && Boolean(arma(a, p))
    }
  })
  return {
    ordem, ativo, rodada: c.rodada, movimento: c.movimento, acao: c.acao, bonus: c.bonus, alcance,
    passar: permite('passar') && c.acao,
    folego: permite('folego') && c.bonus && p.pv.atuais < p.pv.maximo && p.recursos.folego.atual >= a.usoFolego.custo
  }
}

function resolver(a, inicial, rolar, acao, inicio) {
  let e = inicial
  const p = e.personagem
  const id = inicio ?? e.combate?.encontro
  const m = a.encontros[id]
  const eventos = []
  const relato = []
  let status = 'sucesso'
  const resultado = pedido => ({ eventos, interacao: { pedido, texto: relato.join('\n'), resultado: status } })
  const recusar = texto => ({ eventos: [], interacao: { pedido: 'Combate', texto, resultado: 'falha' } })

  // Simular os próximos turnos exclusivamente com os eventos que serão confirmados em conjunto.
  function emitir(evento) {
    e = aplicar(a, e, evento)
    eventos.push(evento)
  }

  function aproximar(lobo, nome) {
    const c = e.combate
    const pes = Math.min(c.movimento, c.inimigos[lobo.id].distancia - alcance)
    if (pes <= 0) return
    emitir({ tipo: 'aproximar', inimigo: lobo.id, pes })
    const alvo = nome === 'Lia' ? lobo.nome : 'Lia'
    relato.push(nome + ' avança ' + pes + ' pés em direção a ' + alvo + '.')
  }

  function atacar(lobo, jogador) {
    const c = e.combate
    const alvo = c.inimigos[lobo.id]
    exigir(c.acao && c.ordem[c.turno].id === (jogador ? p.id : lobo.id), 'Ataque fora de turno')
    exigir(alvo.pv && e.personagem.pv.atuais && alvo.distancia <= alcance, 'Ataque impossível')
    const equipamento = arma(a, p)
    const prof = p.proficiencias.equipamento.includes(equipamento?.id) ? p.proficiencias.bonus : 0
    const bonus = jogador ? p.atributos[equipamento.atributo].modificador + prof : lobo.ataque
    const defesa = jogador ? lobo.ca : ca(a, e)
    const chave = jogador ? 'ataque.' + p.id : 'ataque.' + lobo.id
    const face = rolar({ chave, quantidade: 1, lados: m.ataque.dado }).total
    const total = face + bonus
    const autor = jogador ? 'Lia contra ' + lobo.nome : lobo.nome + ' contra Lia'
    const conta = jogador ? face + ' + ' + bonus + ' = ' + total : 'd20 ' + face
    emitir({ tipo: 'gastar', parte: 'acao' })
    if (total < defesa) {
      if (jogador) status = 'falha'
      relato.push(autor + ' · ' + conta + '. Erro.')
      return
    }
    const dano = jogador ? Math.min(equipamento.danoFixo, alvo.pv) : Math.min(lobo.danoFixo, e.personagem.pv.atuais)
    if (jogador) emitir({ tipo: 'danoInimigo', id: lobo.id, dano })
    else emitir({ tipo: 'pv', delta: -dano })
    relato.push(autor + ' · ' + conta + '. Acerto! ' + dano + ' de dano.')
    if (jogador && dano === alvo.pv) relato.push(lobo.nome + ' caiu.')
  }

  function turnosInimigos() {
    for (let n = 0; n < m.inimigos.length; n++) {
      const c = e.combate
      const ativo = c.ordem[c.turno].id
      if (ativo === p.id) return
      const lobo = m.inimigos.find(i => i.id === ativo)
      exigir(lobo && c.inimigos[ativo].pv > 0 && c.acao, 'Turno inimigo inválido')
      aproximar(lobo, lobo.nome)
      if (e.combate.inimigos[ativo].distancia <= alcance) atacar(lobo, false)
      else emitir({ tipo: 'gastar', parte: 'acao' })
      const d = m.derrota
      if (e.personagem.pv.atuais === d.personagemPv) {
        status = 'falha'
        emitir({ tipo: 'encerrarCombate' })
        emitir({ tipo: 'mover', local: d.destino })
        emitir({ tipo: 'pv', delta: d.pvAposResgate - d.personagemPv })
        const nome = a.npcs.find(i => i.id === d.resgate).nome
        const lugar = a.locais.find(i => i.id === d.destino).nome
        relato.push('Derrota. ' + nome + ' leva Lia ao ' + lugar + ' com ' + d.pvAposResgate + ' PV.')
        return
      }
      emitir({ tipo: 'proximoTurno' })
    }
    exigir(e.combate.ordem[e.combate.turno].id === p.id, 'Limite de turnos inimigos excedido')
  }

  if (inicio) {
    if (!p.pv.atuais || ca(a, e) === null) return recusar('Lia precisa estar consciente e com defesa definida.')
    const faces = {}
    const participantes = [{ id: p.id, nome: 'Lia' }, ...m.inimigos]
    const dados = participantes.map(({ id, nome }) => {
      faces[id] = rolar({ chave: 'iniciativa.' + id, quantidade: 1, lados: 20 }).total
      return nome + ' ' + faces[id] + (id === p.id ? ' + ' + p.atributos.destreza.modificador : '')
    })
    emitir({ tipo: 'mover', local: m.local })
    emitir({ tipo: 'iniciarCombate', id, faces })
    relato.push('Iniciativa (d20) · ' + dados.join(', ') + '.')
    turnosInimigos()
    return resultado('Entrar na toca')
  }

  const op = opcoes(a, e)
  if (!op) return recusar('Não há combate em andamento.')
  if (op.ativo !== p.id) return recusar('Aguarde o turno de Lia.')
  const { tipo, alvo } = acao
  if (tipo === 'folego') {
    if (!op.folego) return recusar('Fôlego indisponível ou PV completos.')
    const cura = Math.min(p.pv.maximo - p.pv.atuais, a.usoFolego.curarPv)
    emitir({ tipo: 'gastar', parte: 'bonus' })
    emitir({ tipo: 'recurso', recurso: 'folego', delta: -a.usoFolego.custo })
    emitir({ tipo: 'pv', delta: cura })
    relato.push('Lia recupera ' + cura + ' PV e ainda pode atacar.')
    return resultado('Usar fôlego')
  }
  let pedido = 'Encerrar turno'
  if (tipo === 'passar' && op.passar) {
    emitir({ tipo: 'gastar', parte: 'acao' })
    relato.push('Lia encerra o turno sem atacar.')
  } else if (tipo === 'aproximar' || tipo === 'atacar') {
    const lobo = m.inimigos.find(i => i.id === alvo)
    const opcao = op.ordem.find(i => i.id === alvo)
    if (!lobo || opcao.derrotado) return recusar('Escolha um adversário vivo.')
    if (tipo === 'aproximar') {
      if (!opcao.aproximar) return recusar('Já está ao alcance ou não há movimento disponível.')
      aproximar(lobo, 'Lia')
      return resultado('Aproximar-se de ' + lobo.nome)
    }
    if (opcao.distancia > alcance) return recusar('Fora do alcance. Aproxime-se primeiro.')
    if (!opcao.atacar) return recusar('Ataque indisponível. Verifique sua ação e o equipamento.')
    pedido = 'Atacar ' + lobo.nome
    atacar(lobo, true)
    if (Object.values(e.combate.inimigos).every(i => i.pv === m.vitoria.todosInimigosPv)) {
      emitir({ tipo: 'encerrarCombate' })
      emitir({ tipo: 'encontro', id, estado: m.vitoria.estado })
      const missao = m.exige.missao
      const objetivo = a.missoes[missao].objetivo
      emitir({ tipo: 'missao', id: missao, estado: objetivo.para })
      relato.push('Vitória! A toca está livre. Volte a Bram para receber a recompensa.')
      return resultado(pedido)
    }
  } else {
    if (tipo === 'mover') return recusar('Os lobos bloqueiam a saída. O turno continua.')
    return recusar('Durante o combate, use os comandos do turno de Lia.')
  }
  emitir({ tipo: 'proximoTurno' })
  turnosInimigos()
  return resultado(pedido)
}

module.exports = { comandos, opcoes, resolver }
