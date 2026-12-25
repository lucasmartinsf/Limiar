'use strict'

const conteudo = require('./conteudo')
const {
  exigir, campos, inteiro, validarJson, congelar, unicos, validarRelogio, validarNpc, validarPersonagem, defesa
} = require('./integridade')

// Distâncias relativas a Lia, em pés. Cada aproximação afeta somente o par escolhido.
const alcance = 5
const movimento = 15
const distanciaInicial = 20

function iniciativa(p, encontro, faces) {
  const ids = [encontro.rodada.primeiro, ...encontro.inimigos.map(i => i.id)]
  campos(faces, ids)
  const total = t => t.face + (t.id === p.id ? p.atributos.destreza.modificador : 0)
  for (const id of ids) inteiro(faces[id], 1, 20)
  // Ordenação estável mantém a prioridade autoral nos empates.
  return ids.map(id => ({ id, face: faces[id] })).sort((a, b) => total(b) - total(a))
}

function verificarCombate(a, e) {
  const c = e.combate
  const p = e.personagem
  campos(c, ['encontro', 'ordem', 'turno', 'rodada', 'inimigos', 'movimento', 'acao', 'bonus'])
  exigir(typeof c.encontro === 'string' && Object.hasOwn(a.encontros, c.encontro), 'Encontro desconhecido')
  const m = a.encontros[c.encontro]
  exigir(!e.pendencia && p.local === m.local && ca(a, e) !== null, 'Combate incompatível com a personagem')
  exigir(e.encontros[c.encontro] === m.exige.estadoEncontro && e.missoes[m.exige.missao] === m.exige.estado,
    'Combate incompatível com a missão ou encontro')
  campos(c.inimigos, m.inimigos.map(i => i.id))
  for (const i of m.inimigos) {
    const alvo = c.inimigos[i.id]
    campos(alvo, ['pv', 'distancia'])
    inteiro(alvo.pv, 0, i.pv)
    inteiro(alvo.distancia, alcance, distanciaInicial)
  }
  exigir(Array.isArray(c.ordem) && c.ordem.length === m.inimigos.length + 1, 'Ordem incompleta')
  const faces = Object.fromEntries(c.ordem.map(t => {
    campos(t, ['id', 'face'])
    return [t.id, t.face]
  }))
  const ordem = iniciativa(p, m, faces)
  exigir(ordem.every((t, i) => t.id === c.ordem[i].id), 'Iniciativa inconsistente')
  inteiro(c.turno, 0, c.ordem.length - 1)
  inteiro(c.rodada, 1)
  inteiro(c.movimento, 0, movimento)
  exigir(typeof c.acao === 'boolean' && typeof c.bonus === 'boolean', 'Economia inválida')
  const ativo = c.ordem[c.turno].id
  exigir(ativo === p.id ? p.pv.atuais > 0 : c.inimigos[ativo].pv > 0, 'Participante ativo derrotado')
}

function criar(a, ficha) {
  conteudo.validar(a, ficha)
  const { inicio } = a
  const { id, atributos, proficiencias, pericias, pv, recursos, dinheiro, inventario, equipamento } = ficha
  const estado = structuredClone({
    formato: 'limiar-nucleo',
    versao: 1,
    aventura: a.id,
    relogio: inicio.relogio,
    personagem: {
      id, local: inicio.local, atributos, proficiencias, pericias,
      pv: { atuais: pv.atuais, maximo: pv.maximo },
      recursos, dinheiro, inventario, equipamento
    },
    conhecidos: [inicio.local],
    visitados: [inicio.local],
    npcs: a.npcs.map(({ id, local, condicao, atitude }) => ({ id, local, condicao, atitude })),
    missoes: inicio.missoes,
    encontros: inicio.encontros,
    flags: inicio.flags,
    direitos: inicio.direitos,
    combate: null,
    pendencia: null
  })
  verificar(a, estado)
  return congelar(estado)
}

function verificar(a, e) {
  validarJson(e)
  campos(e, [
    'formato', 'versao', 'aventura', 'relogio', 'personagem', 'conhecidos', 'visitados',
    'npcs', 'missoes', 'encontros', 'flags', 'direitos', 'combate', 'pendencia'
  ])
  exigir(e.formato === 'limiar-nucleo' && e.versao === 1 && e.aventura === a.id, 'Formato ou aventura incompatível')
  validarRelogio(e.relogio)
  const p = e.personagem
  campos(p, [
    'id', 'local', 'atributos', 'proficiencias', 'pericias', 'pv', 'recursos', 'dinheiro', 'inventario', 'equipamento'
  ])
  campos(p.pv, ['atuais', 'maximo'])
  validarPersonagem(a, p)
  unicos(e.conhecidos, 'conhecidos')
  unicos(e.visitados, 'visitados')
  for (const id of e.conhecidos) exigir(a.locais.some(l => l.id === id), 'Local inexistente')
  for (const id of e.visitados) exigir(e.conhecidos.includes(id), 'Visita sem descoberta')
  exigir(e.visitados.includes(p.local), 'Personagem fora dos locais visitados')

  unicos(e.npcs.map(n => n.id), 'NPCs')
  exigir(e.npcs.length === a.npcs.length, 'Elenco incompleto')
  for (const npc of e.npcs) {
    campos(npc, ['id', 'local', 'condicao', 'atitude'])
    exigir(a.npcs.some(n => n.id === npc.id), 'NPC desconhecido')
    validarNpc(a, npc)
  }
  for (const grupo of ['flags', 'direitos']) {
    campos(e[grupo], Object.keys(a.inicio[grupo]))
    for (const valor of Object.values(e[grupo])) exigir(typeof valor === 'boolean', 'Esperado booleano')
  }
  if (e.pendencia !== null) {
    campos(e.pendencia, ['tipo'])
    const { exige } = a.entrada.persuasao
    exigir(e.pendencia.tipo === 'persuasao' && entradaDisponivel(a, e) && e.flags[exige.flag] === exige.valor,
      'Pendência de entrada inválida')
  }
  campos(e.missoes, Object.keys(a.missoes))
  campos(e.encontros, Object.keys(a.encontros))
  if (e.combate !== null) verificarCombate(a, e)
  for (const [id, encontro] of Object.entries(a.encontros)) {
    exigir([a.inicio.encontros[id], encontro.vitoria.estado].includes(e.encontros[id]), 'Encontro inválido')
  }
  for (const [id, missao] of Object.entries(a.missoes)) {
    const fase = e.missoes[id]
    exigir(fase === a.inicio.missoes[id] || conteudo.transicoes(missao).some(t => t.para === fase), 'Fase inválida')
    const objetivo = missao.objetivo
    if (fase === objetivo.para || fase === missao.recompensa.para) {
      exigir(e.encontros[objetivo.encontro] === objetivo.resultado, 'Objetivo de missão não cumprido')
    }
  }
}

// Nenhum turno automático ou desfecho intermediário pode chegar ao disco.
function verificarConfirmado(a, e) {
  verificar(a, e)
  const c = e.combate
  if (!c) return
  exigir(c.ordem[c.turno].id === e.personagem.id && c.acao && Object.values(c.inimigos).some(i => i.pv > 0),
    'Resolução de combate incompleta')
}

function restaurar(a, json) {
  const e = JSON.parse(json)
  verificarConfirmado(a, e)
  return congelar(e)
}

function entidade(e, id) {
  return e.personagem.id === id ? e.personagem : e.npcs.find(n => n.id === id)
}

function presentes(e, local = e.personagem.local) {
  return e.npcs.filter(n => n.local === local && n.condicao === 'ativo')
}

function saidas(a, e) {
  return structuredClone(a.locais.find(l => l.id === e.personagem.local).saidas)
}

function ca(a, e) {
  return defesa(a, e.personagem.equipamento)
}

function entradaDisponivel(a, e) {
  const { npc, exige } = a.entrada
  const passagem = saidas(a, e).some(s => s.exige?.flag === exige.flag)
  return passagem && presentes(e).some(n => n.id === npc) &&
    e.flags[exige.flag] === exige.valor
}

module.exports = {
  criar, verificar, verificarConfirmado, restaurar, entidade, presentes, saidas, ca, entradaDisponivel,
  alcance, movimento, distanciaInicial, iniciativa
}
