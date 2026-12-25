'use strict'

const {
  exigir, inteiro, campos, validarJson, unicos, validarRelogio, validarNpc, validarPersonagem, defesa
} = require('./integridade')

const etapas = ['oferta', 'aceite', 'objetivo', 'recompensa']

function transicoes(missao) {
  return etapas.map(etapa => missao[etapa])
}

function validar(a, ficha) {
  validarJson(a)
  validarJson(ficha)
  const { inicio, missoes, encontros, entrada, comercio, descanso } = a
  for (const grupo of ['missoes', 'encontros']) {
    const chaves = Object.keys(a[grupo])
    exigir(chaves.length > 0 && !Array.isArray(a[grupo]), 'Coleção autoral inválida')
    campos(inicio[grupo], chaves)
  }
  const inimigos = Object.values(encontros).flatMap(e => e.inimigos)
  const entidades = [...a.locais, ...a.npcs, ...a.itens, ...inimigos, ficha, a]
  const ids = [...entidades, ...comercio.ofertas].map(o => o.id)
  ids.push(...Object.keys(missoes), ...Object.keys(encontros))
  for (const id of ids) exigir(typeof id === 'string' && id.trim() === id && id.length, 'ID vazio ou inválido')
  unicos(ids, 'IDs de conteúdo')
  for (const o of [...entidades, ...Object.values(missoes)]) {
    exigir(typeof o.nome === 'string' && o.nome.trim(), 'Nome ausente')
  }

  const local = id => exigir(a.locais.some(l => l.id === id), 'Local inexistente')
  const npc = id => exigir(a.npcs.some(n => n.id === id), 'NPC inexistente')
  local(inicio.local)
  validarRelogio(inicio.relogio)
  exigir(inicio.flags && typeof inicio.flags === 'object' && !Array.isArray(inicio.flags), 'Declaração de flags')
  campos(inicio.direitos, ['hospedagem'])
  for (const valor of [...Object.values(inicio.flags), ...Object.values(inicio.direitos)]) {
    exigir(typeof valor === 'boolean', 'Valor inicial não booleano')
  }
  function flag(ref) {
    campos(ref, ['flag', 'valor'])
    exigir(typeof ref.flag === 'string' && Object.hasOwn(inicio.flags, ref.flag), 'Flag não declarada')
    exigir(typeof ref.valor === 'boolean', 'Valor de flag inválido')
  }
  for (const n of a.npcs) validarNpc(a, n)
  npc(entrada.npc)
  flag(entrada.exige)
  flag(entrada.persuasao.exige)
  flag(entrada.persuasao.tentativa)
  flag(entrada.persuasao.sucesso)
  flag(entrada.suborno.concede)
  inteiro(entrada.suborno.preco, 1)
  inteiro(entrada.persuasao.cd, 1)
  inteiro(entrada.persuasao.dado, 2)
  exigir(entrada.persuasao.pericia === 'persuasao', 'Perícia da entrada inválida')

  const fases = ['disponivel', 'oferecida', 'ativa', 'pronta', 'concluida']
  for (const [id, missao] of Object.entries(missoes)) {
    npc(missao.npc)
    local(missao.recompensa.local)
    inteiro(missao.recompensa.moedas, 1)
    exigir(inicio.missoes[id] === fases[0], 'Início da missão inválido')
    transicoes(missao).forEach(({ de, para }, i) => {
      exigir(de === fases[i] && para === fases[i + 1], 'Transição autoral inválida')
    })
    const objetivo = missao.objetivo
    exigir(typeof objetivo.encontro === 'string' && Object.hasOwn(encontros, objetivo.encontro), 'Encontro ausente')
    const alvo = encontros[objetivo.encontro]
    exigir(alvo.exige.missao === id && objetivo.resultado === alvo.vitoria.estado, 'Objetivo de missão inválido')
  }
  for (const [id, encontro] of Object.entries(encontros)) {
    local(encontro.local)
    const ref = encontro.exige.missao
    exigir(typeof ref === 'string' && Object.hasOwn(missoes, ref), 'Missão ausente')
    exigir(missoes[ref].objetivo.encontro === id && encontro.exige.estado === missoes[ref].aceite.para,
      'Missão do encontro inválida')
    const inicial = inicio.encontros[id]
    exigir(inicial === 'intacto' && encontro.exige.estadoEncontro === inicial &&
      encontro.derrota.estado === inicial && encontro.vitoria.estado === 'vencido', 'Resultado de encontro inválido')
    npc(encontro.derrota.resgate)
    local(encontro.derrota.destino)
    inteiro(encontro.derrota.pvAposResgate, 1, ficha.pv.maximo)
    inteiro(encontro.derrota.personagemPv, 0, 0)
    inteiro(encontro.vitoria.todosInimigosPv, 0, 0)
    exigir(encontro.rodada.primeiro === ficha.id, 'Participante inicial inválido')
    exigir(encontro.rodada.ordemInimigos === 'lista', 'Desempate inválido')
    inteiro(encontro.rodada.acoesPorTurno, 1, 1)
    inteiro(encontro.ataque.dado, 2, 1000)
    exigir(encontro.ataque.dano === 'fixo-experimental' && encontro.ataque.defesa === 'ca',
      'Perfil de ataque inválido')
    unicos(encontro.rodada.acoes, 'ações do encontro')
    for (const acao of encontro.rodada.acoes) {
      exigir(['atacar', 'folego', 'passar'].includes(acao), 'Ação do encontro desconhecida')
    }
    exigir(encontro.inimigos.length > 0, 'Encontro vazio')
    for (const inimigo of encontro.inimigos) {
      inteiro(inimigo.ca, 1)
      inteiro(inimigo.pv, 1)
      inteiro(inimigo.ataque)
      inteiro(inimigo.danoFixo, 1)
    }
  }

  for (const lugar of a.locais) {
    unicos(lugar.saidas.map(s => s.para), 'saídas')
    for (const saida of lugar.saidas) {
      const { para, exige } = saida
      local(para)
      exigir(para !== lugar.id, 'Saída circular')
      campos(saida, exige === undefined ? ['para'] : ['para', 'exige'])
      if (exige === undefined) continue
      if (Object.hasOwn(exige, 'flag')) {
        flag(exige)
      } else if (Object.hasOwn(exige, 'missao')) {
        campos(exige, ['missao', 'estado'])
        exigir(typeof exige.missao === 'string' && Object.hasOwn(missoes, exige.missao) &&
          fases.includes(exige.estado), 'Missão de saída inválida')
      } else {
        campos(exige, ['encontro', 'estado'])
        const id = exige.encontro
        exigir(typeof id === 'string' && Object.hasOwn(encontros, id) &&
          [inicio.encontros[id], encontros[id].vitoria.estado].includes(exige.estado), 'Encontro de saída inválido')
      }
    }
  }

  for (const item of a.itens) {
    if (item.slot === 'arma') {
      exigir(typeof item.atributo === 'string' && Object.hasOwn(ficha.atributos, item.atributo), 'Atributo da arma')
      inteiro(item.danoFixo, 1)
    } else if (item.slot === 'armadura') inteiro(item.caFixa, 1)
    else if (item.slot === 'escudo') inteiro(item.bonusCa, 1)
    else exigir(!Object.hasOwn(item, 'slot'), 'Slot desconhecido')
    if (Object.hasOwn(item, 'uso')) {
      inteiro(item.uso.consumir, 1)
      inteiro(item.uso.curarPv, 1)
    }
  }
  exigir(comercio.moeda === 'moedas', 'Moeda desconhecida')
  for (const oferta of comercio.ofertas) {
    npc(oferta.npc)
    inteiro(oferta.preco, 1)
    const entrega = oferta.entrega
    if (Object.hasOwn(entrega, 'item')) {
      campos(entrega, ['item', 'quantidade'])
      exigir(a.itens.some(i => i.id === entrega.item), 'Item da oferta inexistente')
      inteiro(entrega.quantidade, 1)
    } else {
      campos(entrega, ['direito', 'valor'])
      exigir(entrega.direito === 'hospedagem' && entrega.valor === true, 'Direito da oferta inválido')
      inteiro(oferta.limite, 1, 1)
    }
  }
  local(descanso.local)
  exigir(descanso.consumirDireito === 'hospedagem', 'Direito de descanso inválido')
  unicos(descanso.restaurarRecursos, 'recursos de descanso')
  for (const recurso of descanso.restaurarRecursos) {
    exigir(typeof recurso === 'string' && Object.hasOwn(ficha.recursos, recurso), 'Recurso de descanso inválido')
  }

  validarPersonagem(a, ficha)
  inteiro(ficha.nivel, 1)
  inteiro(ficha.pv.base, 1)
  exigir(ficha.pv.maximo === ficha.pv.base + ficha.atributos.constituicao.modificador, 'PV iniciais inconsistentes')
  inteiro(ficha.ca, 1)
  exigir(ficha.ca === defesa(a, ficha.equipamento), 'CA inicial inconsistente')
  inteiro(a.usoFolego.custo, 1, ficha.recursos.folego.maximo)
  inteiro(a.usoFolego.curarPv, 1)
  exigir(typeof descanso.restaurarPv === 'boolean', 'Recuperação de PV inválida')
}

module.exports = { validar, transicoes }
