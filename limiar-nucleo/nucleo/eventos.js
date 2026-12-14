'use strict'

const { verificar, iniciativa, movimento, distanciaInicial, alcance } = require('./estado')
const { transicoes } = require('./conteudo')
const { exigir, inteiro, campos, validarJson, congelar } = require('./integridade')

function variar(valor, delta, maximo) {
  inteiro(delta, Number.MIN_SAFE_INTEGER)
  exigir(delta !== 0, 'Variação nula')
  const novo = valor + delta
  inteiro(novo, 0, maximo)
  return novo
}

function alterarInventario(a, p, item, delta) {
  exigir(a.itens.some(i => i.id === item), 'Item inexistente')
  const entrada = p.inventario.find(i => i.id === item)
  const quantidade = variar(entrada?.quantidade ?? 0, delta)
  if (quantidade === 0) {
    exigir(!Object.values(p.equipamento).includes(item), 'Remoção do último exemplar equipado')
    p.inventario = p.inventario.filter(i => i.id !== item)
  } else if (entrada) {
    entrada.quantidade = quantidade
  } else {
    p.inventario.push({ id: item, quantidade })
  }
}

// Cada chamada recebe um fato já autorizado. Só a cópia verificada é publicada.
function aplicar(a, anterior, evento) {
  verificar(a, anterior)
  validarJson(evento)
  exigir(typeof evento?.tipo === 'string', 'Evento sem tipo')
  const dados = (...nomes) => campos(evento, ['tipo', ...nomes])
  const e = structuredClone(anterior)
  const p = e.personagem
  const c = e.combate
  const { tipo, local, npc, item, delta, valor, estado } = evento

  switch (tipo) {
    case 'iniciarCombate': {
      dados('id', 'faces')
      exigir(!c && Object.hasOwn(a.encontros, evento.id) && p.pv.atuais > 0, 'Início de combate inválido')
      const m = a.encontros[evento.id]
      const inimigos = Object.fromEntries(m.inimigos.map(i => [i.id, { pv: i.pv, distancia: distanciaInicial }]))
      e.combate = {
        encontro: evento.id, ordem: iniciativa(p, m, evento.faces), turno: 0, rodada: 1,
        inimigos, movimento, acao: true, bonus: true
      }
      break
    }
    case 'aproximar': {
      dados('inimigo', 'pes')
      const { inimigo, pes } = evento
      exigir(c && typeof inimigo === 'string' && Object.hasOwn(c.inimigos, inimigo), 'Par inválido')
      const alvo = c.inimigos[inimigo]
      exigir(alvo.pv && [p.id, inimigo].includes(c.ordem[c.turno].id), 'Participante inválido')
      inteiro(pes, 1, Math.min(c.movimento, alvo.distancia - alcance))
      c.movimento -= pes
      alvo.distancia -= pes
      break
    }
    case 'gastar': {
      dados('parte')
      const { parte } = evento
      exigir(c && ['acao', 'bonus'].includes(parte) && c[parte], 'Ação indisponível')
      c[parte] = false
      break
    }
    case 'danoInimigo': {
      dados('id', 'dano')
      exigir(c && typeof evento.id === 'string' && Object.hasOwn(c.inimigos, evento.id), 'Alvo inválido')
      const alvo = c.inimigos[evento.id]
      inteiro(evento.dano, 1, alvo.pv)
      alvo.pv -= evento.dano
      break
    }
    case 'proximoTurno': {
      dados()
      exigir(c && !c.acao && p.pv.atuais && Object.values(c.inimigos).some(i => i.pv), 'Turno inválido')
      for (let n = 0; n < c.ordem.length; n++) {
        c.turno = (c.turno + 1) % c.ordem.length
        if (!c.turno) c.rodada++
        const id = c.ordem[c.turno].id
        if (id === p.id || c.inimigos[id].pv) break
      }
      c.movimento = movimento
      c.acao = c.bonus = true
      break
    }
    case 'encerrarCombate':
      dados()
      exigir(c && (!p.pv.atuais || Object.values(c.inimigos).every(i => !i.pv)), 'Combate ainda em curso')
      e.combate = null
      break
    case 'pendencia':
      dados('valor')
      exigir((e.pendencia === null) !== (valor === null), 'Transição de pendência inválida')
      e.pendencia = structuredClone(valor)
      break
    case 'descobrir':
    case 'mover':
      dados('local')
      exigir(a.locais.some(l => l.id === local), 'Local inexistente')
      if (!e.conhecidos.includes(local)) e.conhecidos.push(local)
      if (tipo === 'mover') {
        if (!e.visitados.includes(local)) e.visitados.push(local)
        p.local = local
      }
      break
    case 'moverNpc':
    case 'condicaoNpc':
    case 'atitudeNpc': {
      const campo = { moverNpc: 'local', condicaoNpc: 'condicao', atitudeNpc: 'atitude' }[tipo]
      dados('npc', campo)
      const alvo = e.npcs.find(n => n.id === npc)
      exigir(alvo, 'NPC inexistente')
      alvo[campo] = evento[campo]
      break
    }
    case 'moedas':
      dados('delta')
      p.dinheiro.moedas = variar(p.dinheiro.moedas, delta)
      break
    case 'inventario':
      dados('item', 'delta')
      alterarInventario(a, p, item, delta)
      break
    case 'equipar':
      dados('slot', 'item')
      exigir(typeof evento.slot === 'string' && Object.hasOwn(p.equipamento, evento.slot), 'Slot inexistente')
      p.equipamento[evento.slot] = item
      break
    case 'pv':
      dados('delta')
      p.pv.atuais = variar(p.pv.atuais, delta, p.pv.maximo)
      break
    case 'recurso': {
      dados('recurso', 'delta')
      const id = evento.recurso
      exigir(typeof id === 'string' && Object.hasOwn(p.recursos, id), 'Recurso inexistente')
      const recurso = p.recursos[id]
      recurso.atual = variar(recurso.atual, delta, recurso.maximo)
      break
    }
    case 'flag':
    case 'direito': {
      dados('id', 'valor')
      const grupo = tipo === 'flag' ? e.flags : e.direitos
      exigir(typeof evento.id === 'string' && Object.hasOwn(grupo, evento.id), 'Chave não declarada')
      exigir(typeof valor === 'boolean', 'Valor não booleano')
      if (tipo === 'direito') exigir(grupo[evento.id] !== valor, 'Direito já concedido ou já consumido')
      grupo[evento.id] = valor
      break
    }
    case 'missao': {
      dados('id', 'estado')
      exigir(typeof evento.id === 'string' && Object.hasOwn(a.missoes, evento.id), 'Missão inexistente')
      const atual = e.missoes[evento.id]
      exigir(transicoes(a.missoes[evento.id]).some(t => t.de === atual && t.para === estado),
        'Transição de missão inválida')
      e.missoes[evento.id] = estado
      break
    }
    case 'encontro':
      dados('id', 'estado')
      exigir(typeof evento.id === 'string' && Object.hasOwn(a.encontros, evento.id), 'Encontro inexistente')
      exigir(e.encontros[evento.id] === a.inicio.encontros[evento.id], 'Encontro já vencido')
      e.encontros[evento.id] = estado
      break
    case 'avancarRelogio': {
      dados('minutos')
      inteiro(evento.minutos, 1)
      const total = e.relogio.minuto + evento.minutos
      inteiro(total)
      const dia = e.relogio.dia + Math.floor(total / 1440)
      inteiro(dia, 1)
      e.relogio = { dia, minuto: total % 1440 }
      break
    }
    default:
      throw new Error('Tipo de evento desconhecido: ' + tipo)
  }
  verificar(a, e)
  return congelar(e)
}

// A ação só publica o último candidato. Cada etapa mantém as invariantes de aplicar().
function aplicarConjunto(a, anterior, eventos) {
  validarJson(eventos)
  exigir(Array.isArray(eventos) && eventos.length > 0, 'Ação sem eventos')
  let candidato = anterior
  for (const evento of eventos) candidato = aplicar(a, candidato, evento)
  return candidato
}

module.exports = { aplicar, aplicarConjunto }
