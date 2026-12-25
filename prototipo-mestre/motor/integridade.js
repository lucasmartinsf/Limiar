'use strict'

function exigir(condicao, motivo) {
  if (!condicao) throw new Error(motivo)
}

function inteiro(n, minimo = 0, maximo = Number.MAX_SAFE_INTEGER) {
  exigir(Number.isSafeInteger(n) && n >= minimo && n <= maximo, 'Inteiro fora do intervalo')
}

function campos(obj, nomes) {
  const ok = obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === nomes.length && nomes.every(k => Object.hasOwn(obj, k))
  exigir(ok, 'Campos esperados: ' + nomes.join(', '))
}

// A serialização padrão omitiria undefined e converteria valores não finitos em null.
function validarJson(valor, caminho = new Set()) {
  if (valor === null || typeof valor === 'string' || typeof valor === 'boolean') return
  if (typeof valor === 'number') {
    exigir(Number.isFinite(valor) && !Object.is(valor, -0), 'Número não representável sem perda')
    return
  }
  exigir(typeof valor === 'object' && !caminho.has(valor), 'Valor não JSON ou ciclo')
  const lista = Array.isArray(valor)
  exigir(Object.getPrototypeOf(valor) === (lista ? Array.prototype : Object.prototype), 'Objeto não JSON')
  caminho.add(valor)
  const chaves = Reflect.ownKeys(valor)
  if (lista) exigir(chaves.length === valor.length + 1, 'Lista esparsa ou com campos extras')
  for (const [indice, chave] of chaves.entries()) {
    if (lista && chave === 'length') continue
    const campo = Object.getOwnPropertyDescriptor(valor, chave)
    exigir(typeof chave === 'string' && campo.enumerable && Object.hasOwn(campo, 'value'), 'Campo não JSON')
    if (lista) exigir(String(indice) === chave, 'Índice inválido')
    validarJson(campo.value, caminho)
  }
  caminho.delete(valor)
}

function congelar(obj) {
  if (obj && typeof obj === 'object') {
    for (const valor of Object.values(obj)) congelar(valor)
    Object.freeze(obj)
  }
  return obj
}

function unicos(lista, nome) {
  exigir(Array.isArray(lista) && new Set(lista).size === lista.length, 'Lista inválida ou duplicada: ' + nome)
}

function validarRelogio(relogio) {
  campos(relogio, ['dia', 'minuto'])
  inteiro(relogio.dia, 1)
  inteiro(relogio.minuto, 0, 1439)
}

function validarNpc(a, npc) {
  exigir(a.locais.some(l => l.id === npc.local), 'Local de NPC inválido')
  exigir(['ativo', 'afastado'].includes(npc.condicao), 'Condição de NPC inválida')
  inteiro(npc.atitude, -3, 3)
}

function defesa(a, equipamento) {
  const cota = a.itens.find(i => i.id === equipamento.armadura)
  const escudo = a.itens.find(i => i.id === equipamento.escudo)
  return cota ? cota.caFixa + (escudo?.bonusCa ?? 0) : null
}

function validarPersonagem(a, p) {
  exigir(p.id === a.inicio.personagem, 'Personagem incorreto')
  campos(p.atributos, ['forca', 'destreza', 'constituicao', 'inteligencia', 'sabedoria', 'carisma'])
  for (const atributo of Object.values(p.atributos)) {
    campos(atributo, ['valor', 'modificador'])
    inteiro(atributo.valor, 1)
    exigir(atributo.modificador === Math.floor((atributo.valor - 10) / 2), 'Modificador inconsistente')
  }
  campos(p.proficiencias, ['bonus', 'pericias', 'equipamento'])
  inteiro(p.proficiencias.bonus)
  unicos(p.proficiencias.pericias, 'proficiência em perícias')
  unicos(p.proficiencias.equipamento, 'proficiência em equipamentos')
  for (const id of p.proficiencias.equipamento) {
    exigir(a.itens.some(i => i.id === id && i.slot), 'Proficiência de equipamento inválida')
  }
  campos(p.pericias, ['persuasao', 'atletismo'])
  for (const id of p.proficiencias.pericias) exigir(Object.hasOwn(p.pericias, id), 'Perícia desconhecida')
  for (const [id, pericia] of Object.entries(p.pericias)) {
    campos(pericia, ['atributo', 'bonus'])
    const atributo = pericia.atributo
    exigir(typeof atributo === 'string' && Object.hasOwn(p.atributos, atributo), 'Atributo de perícia inválido')
    const bonus = p.proficiencias.pericias.includes(id) ? p.proficiencias.bonus : 0
    exigir(pericia.bonus === p.atributos[atributo].modificador + bonus, 'Bônus de perícia inconsistente')
  }

  inteiro(p.pv.maximo, 1)
  inteiro(p.pv.atuais, 0, p.pv.maximo)
  campos(p.recursos, ['folego'])
  for (const recurso of Object.values(p.recursos)) {
    campos(recurso, ['atual', 'maximo'])
    inteiro(recurso.maximo, 1)
    inteiro(recurso.atual, 0, recurso.maximo)
  }
  campos(p.dinheiro, ['moedas'])
  inteiro(p.dinheiro.moedas)
  unicos(p.inventario.map(i => i.id), 'inventário')
  for (const item of p.inventario) {
    campos(item, ['id', 'quantidade'])
    exigir(a.itens.some(i => i.id === item.id), 'Item fora do catálogo')
    inteiro(item.quantidade, 1)
  }
  campos(p.equipamento, ['arma', 'armadura', 'escudo'])
  for (const [slot, id] of Object.entries(p.equipamento)) {
    if (id === null) continue
    exigir(p.inventario.some(i => i.id === id), 'Equipamento sem posse')
    exigir(a.itens.some(i => i.id === id && i.slot === slot), 'Slot incompatível')
  }
}

module.exports = {
  exigir, inteiro, campos, validarJson, congelar, unicos, validarRelogio, validarNpc, validarPersonagem, defesa
}
