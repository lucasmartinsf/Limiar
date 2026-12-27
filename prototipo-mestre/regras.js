'use strict'
// Regras da mesa de teste. Dados, defesa, iniciativa, alcance e movimento vêm do motor do Limiar (pasta motor/,
// master a8af193). Ações improvisadas, testes livres e mundo aberto só existem aqui.
const { defesa } = require('./motor/integridade')
const { iniciativa, alcance, movimento, distanciaInicial } = require('./motor/estado')
const ficha = require('./motor/ficha.json')

class Recusa extends Error {}
const recusar = texto => { throw new Recusa(texto) }
const exigir = (ok, texto) => { if (!ok) recusar(texto) }

const base = [
  { id: 'espada', nome: 'Espada', slot: 'arma', dano: 4 }, { id: 'cota', nome: 'Cota', slot: 'armadura', caFixa: 14 },
  { id: 'escudo', nome: 'Escudo', slot: 'escudo', bonusCa: 2 }, { id: 'tonico', nome: 'Tônico', cura: 4 }
]
const lutaPadrao = { pv: 4, ca: 10, ataque: 1, dano: 1 }
const cds = { facil: 8, media: 12, dificil: 16 }
const improviso = { ferir: 2, guarda: 4, todos: 4 }
const efeitos = ['ferir', 'abalar', 'desarmar', 'proteger', 'render', 'atitude', 'abrir', 'revelar', 'vantagem', 'nenhum']
const riscos = ['nenhum', 'pv', 'atitude', 'tempo']
const curaFolego = 5
const tetoMoedas = 5
const tetoPv = 4

const sinal = n => (n < 0 ? '- ' : '+ ') + Math.abs(n)
const plural = n => n + (n === 1 ? ' moeda' : ' moedas')
const palavras = t => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .split(/[^a-z0-9]+/).filter(p => p.length > 2 && !['uma', 'uns', 'das', 'dos', 'com', 'para'].includes(p))
const slug = t => palavras(t).join('-')

// ---------------------------------------------------------------- história
function validar(h) {
  const erros = []
  const erro = (onde, t) => erros.push(onde + ': ' + t)
  const texto = v => typeof v === 'string' && v.trim().length > 0
  const int = (v, min, max = 999) => Number.isSafeInteger(v) && v >= min && v <= max
  const conhecidos = (o, onde, nomes) => {
    for (const k of Object.keys(o)) if (!nomes.includes(k)) erro(onde, 'campo desconhecido "' + k + '"')
  }
  if (!h || typeof h !== 'object' || h.formato !== 'mesa-1') return ['formato: esperado "mesa-1"']
  conhecidos(h, 'raiz', ['formato', 'titulo', 'inicio', 'protagonista', 'lugares', 'pessoas', 'inimigos', 'itens', 'vendas',
    'descanso', 'missoes', 'fatos', 'derrota', 'objetivos'])
  const lista = nome => {
    if (h[nome] === undefined) return []
    if (!Array.isArray(h[nome])) { erro(nome, 'precisa ser uma lista'); return [] }
    return h[nome].filter((x, i) => x && typeof x === 'object' || erro(nome + '[' + i + ']', 'precisa ser um objeto'))
  }
  const ids = new Set(base.map(i => i.id).concat('lia', 'todos'))
  for (const grupo of ['lugares', 'pessoas', 'inimigos', 'itens', 'missoes', 'fatos']) {
    lista(grupo).forEach((x, i) => {
      const onde = grupo + '[' + i + ']'
      if (typeof x.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.id)) erro(onde, 'id inválido')
      else if (ids.has(x.id)) erro(onde, 'id repetido ou reservado')
      ids.add(x.id)
      if (!texto(grupo === 'fatos' ? x.texto : x.nome)) erro(onde, grupo === 'fatos' ? 'texto ausente' : 'nome ausente')
    })
  }
  const em = (grupo, id) => lista(grupo).some(x => x.id === id)
  const lugar = (id, onde) => { if (!em('lugares', id)) erro(onde, 'lugar inexistente') }
  const numeros = (x, onde) => {
    if (!int(x.pv, 1)) erro(onde, 'pv precisa ser inteiro de 1 em diante')
    if (!int(x.ca, 1, 30)) erro(onde, 'ca de 1 a 30')
    if (!int(x.ataque, 0, 20)) erro(onde, 'ataque de 0 a 20')
    if (!int(x.dano, 1)) erro(onde, 'dano precisa ser inteiro de 1 em diante')
  }
  if (!texto(h.titulo)) erro('titulo', 'ausente')
  if (!h.inicio) erro('inicio', 'ausente')
  else {
    conhecidos(h.inicio, 'inicio', ['local', 'dia', 'minuto', 'moedas'])
    lugar(h.inicio.local, 'inicio')
    if (h.inicio.dia !== undefined && !int(h.inicio.dia, 1)) erro('inicio', 'dia inválido')
    if (h.inicio.minuto !== undefined && !int(h.inicio.minuto, 0, 1439)) erro('inicio', 'minuto de 0 a 1439')
    if (h.inicio.moedas !== undefined && !int(h.inicio.moedas, 0)) erro('inicio', 'moedas inválidas')
  }
  if (h.protagonista !== undefined && !texto(h.protagonista?.nome)) erro('protagonista', 'nome ausente')
  if (!lista('lugares').length) erro('lugares', 'lista vazia')
  lista('lugares').forEach((l, i) => {
    const onde = 'lugares[' + i + ']'
    conhecidos(l, onde, ['id', 'nome', 'descricao', 'chegada', 'saidas'])
    if (l.chegada !== undefined && !texto(l.chegada)) erro(onde, 'chegada vazia')
    if (l.saidas !== undefined && !Array.isArray(l.saidas)) return erro(onde, 'saidas precisa ser uma lista')
    for (const s of l.saidas ?? []) {
      const para = typeof s === 'string' ? s : s?.para
      lugar(para, onde + '.saidas')
      if (para === l.id) erro(onde + '.saidas', 'saída para o próprio lugar')
      if (typeof s !== 'string' && s?.fechada !== undefined && !texto(s.fechada)) erro(onde + '.saidas', 'motivo vazio')
    }
  })
  lista('pessoas').forEach((p, i) => {
    const onde = 'pessoas[' + i + ']'
    conhecidos(p, onde, ['id', 'nome', 'papel', 'local', 'atitude', 'quer', 'sabe', 'naoSabe', 'luta', 'apelido', 'visto'])
    if (p.apelido !== undefined && !texto(p.apelido)) erro(onde, 'apelido vazio')
    if (p.visto !== undefined && !texto(p.visto)) erro(onde, 'visto vazio')
    lugar(p.local, onde)
    if (p.atitude !== undefined && !int(p.atitude, -3, 3)) erro(onde, 'atitude de -3 a 3')
    for (const k of ['sabe', 'naoSabe']) if (p[k] !== undefined && !Array.isArray(p[k])) erro(onde, k + ' precisa ser uma lista')
    if (p.luta !== undefined) numeros(p.luta ?? {}, onde + '.luta')
  })
  lista('inimigos').forEach((x, i) => {
    const onde = 'inimigos[' + i + ']'
    conhecidos(x, onde, ['id', 'nome', 'local', 'pv', 'ca', 'ataque', 'dano', 'apelido', 'visto'])
    if (x.apelido !== undefined && !texto(x.apelido)) erro(onde, 'apelido vazio')
    if (x.visto !== undefined && !texto(x.visto)) erro(onde, 'visto vazio')
    lugar(x.local, onde)
    numeros(x, onde)
  })
  lista('itens').forEach((x, i) => {
    const onde = 'itens[' + i + ']'
    conhecidos(x, onde, ['id', 'nome', 'local', 'pessoa', 'cura', 'dano'])
    if (x.local !== undefined) lugar(x.local, onde)
    if (x.pessoa !== undefined && !em('pessoas', x.pessoa) && !em('inimigos', x.pessoa)) erro(onde, 'pessoa inexistente')
    if (x.local !== undefined && x.pessoa !== undefined) erro(onde, 'use local ou pessoa, não os dois')
    if (x.cura !== undefined && x.dano !== undefined) erro(onde, 'use cura ou dano, não os dois')
    for (const k of ['cura', 'dano']) if (x[k] !== undefined && !int(x[k], 1)) erro(onde, k + ' inválido')
  })
  const existe = id => em('itens', id) || base.some(b => b.id === id)
  lista('vendas').forEach((v, i) => {
    if (!em('pessoas', v.pessoa)) erro('vendas[' + i + ']', 'pessoa inexistente')
    if (!existe(v.item)) erro('vendas[' + i + ']', 'item inexistente')
    if (!int(v.preco, 1)) erro('vendas[' + i + ']', 'preço inválido')
  })
  lista('descanso').forEach((d, i) => {
    lugar(d.local, 'descanso[' + i + ']')
    if (!int(d.preco, 0)) erro('descanso[' + i + ']', 'preço inválido')
  })
  lista('missoes').forEach((m, i) => {
    if (!em('pessoas', m.pessoa)) erro('missoes[' + i + ']', 'pessoa inexistente')
    if (!int(m.recompensa, 0)) erro('missoes[' + i + ']', 'recompensa inválida')
  })
  lista('fatos').forEach((f, i) => { if (f.local !== undefined) lugar(f.local, 'fatos[' + i + ']') })
  lista('objetivos').forEach((o, i) => {
    const onde = 'objetivos[' + i + ']'
    conhecidos(o, onde, ['texto', 'motivo', 'quando'])
    if (!texto(o.texto) || !texto(o.motivo)) erro(onde, 'precisa de texto e motivo')
    if (i ? !em('fatos', o.quando) && !em('missoes', o.quando) && !existe(o.quando) : o.quando !== undefined) erro(onde, i ? 'quando precisa ser o id de um fato, item ou missão' : 'o primeiro vale desde o começo, sem quando')
  })
  if (!h.derrota) erro('derrota', 'ausente')
  else lugar(h.derrota.local, 'derrota')
  if (!erros.length) {
    const vistos = new Set([h.inicio.local])
    for (const id of vistos) {
      for (const s of h.lugares.find(l => l.id === id).saidas ?? []) vistos.add(s.para ?? s)
    }
    for (const [i, l] of h.lugares.entries()) if (!vistos.has(l.id)) erro('lugares[' + i + ']', 'nenhum caminho chega aqui')
  }
  return erros
}

function criar(h) {
  const p = structuredClone(ficha)
  return {
    relogio: { dia: h.inicio.dia ?? 1, minuto: h.inicio.minuto ?? 480 }, local: h.inicio.local, visitados: [h.inicio.local],
    p: {
      id: 'lia', nome: h.protagonista?.nome ?? 'Lia', atributos: p.atributos, pericias: p.pericias, prof: p.proficiencias.bonus,
      pv: { atuais: p.pv.atuais, maximo: p.pv.maximo }, folego: { ...p.recursos.folego }, equipamento: p.equipamento,
      moedas: h.inicio.moedas ?? p.dinheiro.moedas,
      bolsa: Object.fromEntries(p.inventario.map(i => [i.id, i.quantidade]))
    },
    itens: [...base, ...(h.itens ?? []).map(({ id, nome, cura, dano }) =>
      ({ id, nome, ...(cura && { cura }), ...(dano && { slot: 'arma', dano }) }))],
    onde: Object.fromEntries((h.itens ?? []).filter(i => i.local || i.pessoa).map(i => [i.id, i.local ?? i.pessoa])),
    lugares: h.lugares.map(l => ({ id: l.id, nome: l.nome,
      saidas: (l.saidas ?? []).map(s => ({ para: s.para ?? s, fechada: s.fechada ?? null })) })),
    pessoas: (h.pessoas ?? []).map(n => {
      const luta = { ...lutaPadrao, ...n.luta }
      return { id: n.id, nome: n.nome, apelido: n.apelido ?? '', papel: n.papel ?? '', local: n.local, atitude: n.atitude ?? 0, ...luta, max: luta.pv, fora: null, ...(n.visto && { visto: n.visto }) }
    }),
    inimigos: (h.inimigos ?? []).map(x => ({ id: x.id, nome: x.nome, apelido: x.apelido ?? '', local: x.local, pv: x.pv, ca: x.ca, ataque: x.ataque,
      dano: x.dano, max: x.pv, fora: null, ...(x.visto && { visto: x.visto }) })),
    missoes: Object.fromEntries((h.missoes ?? []).map(m => [m.id, 'disponivel'])),
    revelados: [], sabem: {}, lembrar: [], diario: [], vantagem: false, combate: null
  }
}

// Uma história corrigida ou ampliada no meio da partida. O que a partida já mudou fica como está;
// o que ela ainda não tocou recebe o valor novo.
function ampliar(anterior, nova, inicial) {
  const erros = validar(nova)
  for (const grupo of ['lugares', 'pessoas', 'inimigos', 'itens', 'missoes', 'fatos']) {
    for (const x of anterior[grupo] ?? []) if (!(nova[grupo] ?? []).some(y => y.id === x.id)) erros.push(grupo + ': falta ' + x.id + ', que já existe na partida')
  }
  if (erros.length) recusar('A história nova não serve para esta partida:\n- ' + erros.join('\n- '))
  let s = structuredClone(inicial)
  const base = criar(anterior)
  const cru = criar(nova)
  // O mestre criou na mesa algo com um id que a história nova usa para outra coisa: o da mesa muda de id, em todo lugar.
  const grupos = ['lugares', 'pessoas', 'inimigos', 'itens']
  const usados = new Set([...Object.keys(cru.missoes), ...grupos.flatMap(g => [...s[g], ...cru[g]].map(x => x.id))])
  for (const g of grupos) for (const { id } of cru[g]) {
    if (s[g].some(x => x.id === id) || !grupos.some(o => s[o].some(x => x.id === id))) continue
    let n = 2
    while (usados.has(id + '-' + n)) n++
    usados.add(id + '-' + n)
    s = JSON.parse(JSON.stringify(s).replaceAll(JSON.stringify(id), JSON.stringify(id + '-' + n)))
  }
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const trocar = (alvo, velho, novo, k) => {
    if (!igual(alvo[k], velho?.[k]) || igual(alvo[k], novo[k])) return
    if (novo[k] === undefined) delete alvo[k]
    else alvo[k] = structuredClone(novo[k])
  }
  for (const grupo of grupos) {
    for (const x of cru[grupo]) {
      const atual = s[grupo].find(y => y.id === x.id)
      if (!atual) {
        s[grupo].push(x)
        continue
      }
      // Sem versão antiga, foi o mestre que criou na mesa alguém com esse id: é a mesma pessoa ou coisa, agora com ficha.
      const velho = base[grupo].find(y => y.id === x.id) ?? {}
      // Nome já ouvido não volta a ser segredo, e quem está lutando não some da luta.
      for (const k of new Set([...Object.keys(velho), ...Object.keys(x)])) if (k !== 'saidas' && (k !== 'visto' || atual.visto) && !(k === 'local' && s.combate?.ordem.includes(x.id))) trocar(atual, velho, x, k)
      if (atual.pv > atual.max) atual.pv = atual.max
      for (const saida of x.saidas ?? []) {
        const minha = atual.saidas.find(i => i.para === saida.para)
        if (minha) trocar(minha, velho.saidas?.find(i => i.para === saida.para), saida, 'fechada')
        else atual.saidas.push(saida)
      }
    }
  }
  for (const id of new Set([...Object.keys(base.onde), ...Object.keys(cru.onde)])) if (!s.p.bolsa[id]) trocar(s.onde, base.onde, cru.onde, id)
  for (const id of Object.keys(cru.missoes)) s.missoes[id] ??= cru.missoes[id]
  return s
}

// ---------------------------------------------------------------- referências
// Nunca trava por falta do nome completo: devolve todos os que mais combinam com o texto.
function combinar(lista, texto) {
  const exato = lista.find(x => x.id === texto)
  if (exato) return [exato]
  const alvo = palavras(texto)
  const nota = x => { const p = palavras(x.nome + ' ' + x.id + ' ' + (x.papel ?? '') + ' ' + (x.apelido ?? '')); return alvo.filter(a => p.includes(a)).length }
  const melhor = Math.max(0, ...lista.map(nota))
  return melhor ? lista.filter(x => nota(x) === melhor) : []
}

// Pessoas usam `quem`: se só há uma possível, é ela. Itens e lugares nunca são adivinhados.
function quem(lista, texto, que) {
  return lista.length === 1 ? lista[0] : um(lista, texto, que)
}

function um(lista, texto, que) {
  const achados = combinar(lista, texto)
  exigir(achados.length, 'Não achei ' + que + ' "' + (texto ?? '') + '". Há: ' + (lista.map(x => x.nome + ' (' + x.id + ')').join(', ') || 'nada') + '.')
  exigir(achados.length === 1, 'Mais de uma opção para ' + que + ': ' + achados.map(x => x.nome + ' (' + x.id + ')').join(', ') + '.')
  return achados[0]
}

const ca = s => defesa({ itens: s.itens }, s.p.equipamento) ?? 10 + s.p.atributos.destreza.modificador
const gente = s => [...s.pessoas, ...s.inimigos]
const aqui = s => gente(s).filter(x => x.local === s.local)
// Dano de quem luta: a melhor arma que guarda ou o dano próprio.
const armasDe = (s, x) => s.itens.filter(i => i.dano && s.onde[i.id] === x.id)
const danoDe = (s, x) => Math.max(...armasDe(s, x).map(i => i.dano), 0) || (x.desarmado ? Math.min(1, x.dano) : x.dano)
const semArma = (s, x) => Boolean(x.desarmado) && !armasDe(s, x).length
const lugarDe = (s, id) => s.lugares.find(l => l.id === id)

// ---------------------------------------------------------------- execução
function executar(h, inicial, d20s, cmd) {
  const s = structuredClone(inicial)
  const p = s.p
  const linhas = []
  const diz = t => linhas.push(t)
  const d20 = () => d20s(1, 20).total
  const { tipo, args = [], op = {} } = cmd
  const motivo = i => { const t = args.slice(i).join(' ').trim(); exigir(t, 'Diga o motivo entre aspas.'); return t }
  const avancar = min => {
    const total = s.relogio.minuto + min
    s.relogio = { dia: s.relogio.dia + Math.floor(total / 1440), minuto: total % 1440 }
  }
  const foraDeCombate = () => exigir(!s.combate, 'Há uma luta em andamento. Use atacar, improvisar, folego, usar, passar, fugir ou encerrar.')
  const somar = (item, n) => {
    const total = (p.bolsa[item] ?? 0) + n
    if (total > 0) p.bolsa[item] = total
    else delete p.bolsa[item]
  }

  function bonusDe(com) {
    const chave = palavras(com)[0]
    if (Object.hasOwn(p.pericias, chave ?? '')) return { nome: chave, n: p.pericias[chave].bonus }
    if (Object.hasOwn(p.atributos, chave ?? '')) return { nome: chave, n: p.atributos[chave].modificador }
    return recusar('Use --com com um destes: ' + [...Object.keys(p.pericias), ...Object.keys(p.atributos)].join(', ') + '.')
  }
  function dificuldade(v = 'media') {
    const cd = cds[palavras(v)[0]] ?? Number(v)
    exigir(Number.isSafeInteger(cd) && cd >= 5 && cd <= 25, 'Dificuldade: facil (8), media (12), dificil (16) ou um número de 5 a 25.')
    return cd
  }
  function lance(bonus, contra, rotulo, extra = false, ruim = false) {
    const melhor = (extra || op.vantagem) && !(ruim || op.desvantagem)
    const pior = (ruim || op.desvantagem) && !(extra || op.vantagem)
    const a = d20()
    const b = melhor || pior ? d20() : null
    const face = b === null ? a : melhor ? Math.max(a, b) : Math.min(a, b)
    const total = face + bonus
    const dado = b === null ? 'd20 ' + face : 'd20 ' + a + ' e ' + b + ' (' + (melhor ? 'vantagem' : 'desvantagem') + ', vale ' + face + ')'
    diz(rotulo + ': ' + dado + ' ' + sinal(bonus) + ' = ' + total + ' contra ' + contra + '. ' + (total >= contra ? 'SUCESSO.' : 'FALHA.'))
    return total >= contra
  }

  // ---- combate
  const c = () => s.combate
  function entrar(x) {
    exigir(x.pv > 0, x.nome + ' está fora de combate (PV 0).')
    x.fora = null
  }
  function lado(t = 'inimigo') {
    exigir(['inimigo', 'aliado'].includes(t), 'Lado: inimigo ou aliado.')
    return t === 'aliado'
  }
  const lutador = id => gente(s).find(x => x.id === id)
  const lutam = () => c().ordem.filter(id => id !== p.id).map(lutador).filter(x => !x.fora)
  const vivos = () => lutam().filter(x => !c().campo[x.id].aliado)
  const aliados = () => lutam().filter(x => c().campo[x.id].aliado)
  const minhaVez = () => { exigir(c(), 'Não há luta em andamento. Comece com: combate <quem>.') }
  function alvoDe(texto) {
    const lista = vivos()
    const achados = combinar(lista, texto)
    // Nunca trocar de alvo quando o citado já caiu, está ao lado dela ou nem entrou na luta.
    const outro = texto && !achados.length ? combinar(gente(s), texto)[0] : null
    exigir(!outro, outro?.nome + ' não é adversário de pé nesta luta. De pé: ' + lista.map(x => x.nome + ' (' + x.id + ')').join(', ') + '.')
    const opcoes = achados.length ? achados : lista
    const escolhido = opcoes.length === 1 ? opcoes[0] : opcoes.find(x => x.id === c().foco) ??
      [...opcoes].sort((a, b) => c().campo[a.id].distancia - c().campo[b.id].distancia)[0]
    if (escolhido.id !== texto) diz('Alvo entendido: ' + escolhido.nome + ' (' + escolhido.id + ').')
    c().foco = escolhido.id
    return escolhido
  }
  function andar(x, quem) {
    const campo = c().campo[x.id]
    const pes = Math.min(c().movimento, campo.distancia - alcance)
    if (pes <= 0) return
    campo.distancia -= pes
    c().movimento -= pes
    diz(quem === p.id ? p.nome + ' avança ' + pes + ' pés até ' + x.nome + '.' : x.nome + ' avança ' + pes + ' pés.')
  }
  function ferir(x, n) {
    const dano = Math.min(n, x.pv)
    x.pv -= dano
    diz(x.nome + ' sofre ' + dano + ' de dano (PV ' + x.pv + '/' + x.max + ').')
    if (!x.pv) sair(x, 'derrotado', ' está fora da luta: derrota.')
  }
  function sair(x, como, texto) {
    x.fora = como
    diz(x.nome + texto)
  }
  // Quem lutou ao lado dela e caiu volta a ficar de pé quando a luta termina.
  function fecharLuta() {
    for (const x of c().ordem.map(lutador)) if (x && x.fora === 'derrotado' && c().campo[x.id].aliado) {
      x.fora = null
      x.pv = 1
      diz(x.nome + ' se levanta, com 1 PV.')
    }
    s.combate = null
  }
  function acabou() {
    if (!c() || vivos().length) return false
    fecharLuta()
    diz('A luta acabou. PV de ' + p.nome + ': ' + p.pv.atuais + '/' + p.pv.maximo + '.')
    return true
  }
  function derrota() {
    for (const x of lutam()) x.pv = x.max
    fecharLuta()
    s.local = h.derrota.local
    if (!s.visitados.includes(s.local)) s.visitados.push(s.local)
    p.pv.atuais = 1
    avancar(60)
    diz('DERROTA. ' + p.nome + ' cai e acorda em ' + lugarDe(s, s.local).nome + ' com 1 PV. ' + (h.derrota.texto ?? ''))
  }
  function inimigos() {
    for (let n = 0; n <= c().ordem.length; n++) {
      c().turno = (c().turno + 1) % c().ordem.length
      if (!c().turno) c().rodada++
      c().movimento = movimento
      if (c().ordem[c().turno] === p.id) break
      if (!agir(lutador(c().ordem[c().turno]))) return
    }
    c().bonus = true
    c().guarda = false
    for (const campo of Object.values(c().campo)) if (campo.exposto) campo.exposto--
    diz('Vez de ' + p.nome + ' (rodada ' + c().rodada + ', PV ' + p.pv.atuais + '/' + p.pv.maximo + ').')
  }
  const maos = x => semArma(s, x) ? ' de mãos vazias' : ''
  function agir(x) {
    if (x.fora) return true
    const campo = c().campo[x.id]
    if (campo.abalado) {
      campo.abalado = false
      diz(x.nome + ' ainda se recompõe e perde o ataque.')
      return true
    }
    if (campo.aliado) {
      const alvo = vivos().find(i => i.id === c().foco) ?? vivos()[0]
      const face = d20()
      const acertou = face + x.ataque >= alvo.ca
      diz(x.nome + ' (ao seu lado) ataca ' + alvo.nome + maos(x) + ': d20 ' + face + ' ' + sinal(x.ataque) + ' = ' + (face + x.ataque) + ' contra ' + alvo.ca + '. ' + (acertou ? 'ACERTO.' : 'ERRO.'))
      if (acertou) ferir(alvo, danoDe(s, x))
      return !acabou()
    }
    // Com aliados em pé, os inimigos alternam o alvo a cada rodada, em ordem fixa.
    const grupo = [p, ...aliados()]
    const alvo = grupo[(vivos().indexOf(x) + c().rodada) % grupo.length]
    if (grupo.length > 1 && alvo !== p) {
      const face = d20()
      const acertou = face + x.ataque >= alvo.ca
      diz(x.nome + ' ataca ' + alvo.nome + maos(x) + ': d20 ' + face + ' ' + sinal(x.ataque) + ' = ' + (face + x.ataque) + ' contra ' + alvo.ca + '. ' + (acertou ? 'ACERTO.' : 'ERRO.'))
      if (acertou) ferir(alvo, danoDe(s, x))
      return true
    }
    andar(x, x.id)
    if (campo.distancia > alcance) return true
    const contra = ca(s) + (c().guarda ? improviso.guarda : 0)
    const face = d20()
    const acertou = face + x.ataque >= contra
    diz(x.nome + ' ataca' + maos(x) + ': d20 ' + face + ' ' + sinal(x.ataque) + ' = ' + (face + x.ataque) + ' contra defesa ' + contra + '. ' + (acertou ? 'ACERTO.' : 'ERRO.'))
    if (!acertou) return true
    const dano = Math.min(danoDe(s, x), p.pv.atuais)
    p.pv.atuais -= dano
    diz(p.nome + ' sofre ' + dano + ' de dano (PV ' + p.pv.atuais + '/' + p.pv.maximo + ').')
    if (p.pv.atuais) return true
    derrota()
    return false
  }
  const fimDoTurno = () => { if (!acabou()) inimigos() }
  function alcancar(x) {
    andar(x, p.id)
    if (c().campo[x.id].distancia <= alcance) return true
    diz(x.nome + ' ainda está a ' + c().campo[x.id].distancia + ' pés. A aproximação gastou o turno.')
    return false
  }

  // ---- efeitos de uma ação improvisada
  const exigirArma = x => exigir(armasDe(s, x).length, x.nome + ' não tem arma na mão. Use ' + (c() ? 'abalar.' : 'o efeito nenhum.'))
  function desarmar(x) {
    for (const arma of armasDe(s, x)) { s.onde[arma.id] = s.local; diz(x.nome + ' larga ' + arma.nome + ', que cai no chão.') }
    x.desarmado = true
    diz(x.nome + ' está sem arma (dano ' + danoDe(s, x) + ').')
  }
  function efeitoEmLuta(efeito, alvos, bom) {
    if (efeito === 'proteger') { c().guarda = true; diz('Defesa ' + (ca(s) + improviso.guarda) + ' até o próximo turno.') }
    for (const x of alvos) {
      const campo = c().campo[x.id]
      if (efeito === 'ferir') ferir(x, improviso.ferir)
      else if (efeito === 'desarmar') desarmar(x)
      else if (efeito === 'render' && (campo.exposto || x.pv * 2 <= x.max || vivos().length === 1)) {
        sair(x, 'rendido', ' desiste da luta: rende-se ou foge, como couber na cena.')
      } else if (efeito === 'abalar' && campo.exposto) sair(x, 'dominado', ' está dominado e fora da luta.')
      else if (['abalar', 'render'].includes(efeito)) {
        campo.abalado = true
        campo.exposto = 2
        diz(x.nome + ' perde o próximo ataque, e o próximo golpe que receber vem com vantagem.')
      }
    }
    if (efeito === 'vantagem') { s.vantagem = true; diz('O próximo teste ou ataque tem vantagem.') }
    return bom
  }
  function improvisar() {
    const jeito = motivo(0)
    const efeito = op.efeito ?? 'nenhum'
    const risco = op.risco ?? 'nenhum'
    exigir(efeitos.includes(efeito), 'Efeitos: ' + efeitos.join(', ') + '.')
    exigir(riscos.includes(risco), 'Riscos: ' + riscos.join(', ') + '.')
    const daLuta = ['ferir', 'abalar', 'proteger', 'render']
    const doMundo = ['atitude', 'abrir', 'revelar']
    if (c()) exigir(!doMundo.includes(efeito), 'Em luta, use ' + [...daLuta, 'desarmar', 'vantagem', 'nenhum'].join(', ') + '.')
    else exigir(!daLuta.includes(efeito), 'Fora de luta, use ' + [...doMundo, 'desarmar', 'vantagem', 'nenhum'].join(', ') + '. Para lutar, comece com: combate <quem>.')
    const bonus = bonusDe(op.com ?? (efeito === 'render' ? 'persuasao' : ['atitude'].includes(efeito) ? 'persuasao' : efeito === 'proteger' ? 'destreza' : 'atletismo'))
    diz(p.nome + ': ' + jeito + '.')
    if (c()) {
      exigir(risco === 'nenhum', 'Em luta o risco já é perder o turno.')
      const todos = op.alvo === 'todos'
      const precisa = ['ferir', 'abalar', 'desarmar', 'render'].includes(efeito)
      const alvos = !precisa ? [] : todos ? vivos() : [alvoDe(op.alvo)]
      if (efeito === 'desarmar') {
        exigir(!todos, 'Desarme uma pessoa por vez.')
        exigirArma(alvos[0])
      }
      if (['ferir', 'abalar', 'desarmar'].includes(efeito)) {
        if (!todos && !alcancar(alvos[0])) return inimigos()
        if (todos) alvos.splice(0, alvos.length, ...alvos.filter(x => c().campo[x.id].distancia <= alcance))
        exigir(alvos.length, 'Ninguém está ao alcance para um golpe em todos. Aproxime-se primeiro.')
      }
      const cd = (efeito === 'ferir' && op.dificuldade === undefined ? Math.max(...alvos.map(x => x.ca)) : dificuldade(op.dificuldade)) +
        (todos ? improviso.todos : 0)
      const exposto = alvos.length === 1 && c().campo[alvos[0].id].exposto > 0
      const extra = exposto || s.vantagem
      s.vantagem = false
      if (lance(bonus.n, cd, 'Teste de ' + bonus.nome, extra)) efeitoEmLuta(efeito, alvos)
      else diz('Nada muda, e o turno foi gasto.')
      return fimDoTurno()
    }
    const cd = dificuldade(op.dificuldade)
    let aplicar = () => {}
    if (efeito === 'atitude') {
      exigir(!['forca', 'atletismo', 'constituicao'].includes(bonus.nome), 'À força ninguém passa a gostar mais de você. Para empurrar ou segurar, use --efeito nenhum --risco atitude.')
      const x = quem(aqui(s).filter(n => s.pessoas.includes(n)), op.alvo, 'a pessoa')
      diz('Com ' + x.nome + '.')
      aplicar = () => mudarAtitude(x, 1)
    } else if (efeito === 'desarmar') {
      const x = quem(aqui(s), op.alvo, 'quem está armado')
      exigirArma(x)
      aplicar = () => desarmar(x)
    } else if (efeito === 'abrir') {
      const saida = um(lugarDe(s, s.local).saidas.filter(i => i.fechada).map(i => lugarDe(s, i.para)), op.alvo, 'a passagem fechada')
      aplicar = () => abrir(saida.id)
    } else if (efeito === 'revelar') {
      const f = um((h.fatos ?? []).filter(i => !s.revelados.includes(i.id)).map(i => ({ ...i, nome: i.id })), op.alvo, 'o fato')
      aplicar = () => { s.revelados.push(f.id); diz('Revelado: ' + f.texto) }
    } else if (efeito === 'vantagem') aplicar = () => { s.vantagem = true; diz('O próximo teste ou ataque tem vantagem.') }
    const pessoa = risco === 'atitude' ? quem(aqui(s).filter(n => s.pessoas.includes(n)), op.alvo, 'a pessoa em risco') : null
    const extra = s.vantagem
    s.vantagem = false
    if (lance(bonus.n, cd, 'Teste de ' + bonus.nome, extra)) return aplicar()
    if (risco === 'pv') {
      const dano = Math.min(2, p.pv.atuais - 1)
      p.pv.atuais -= dano
      diz('Consequência: ' + p.nome + ' perde ' + dano + ' PV (' + p.pv.atuais + '/' + p.pv.maximo + ').')
    } else if (pessoa) mudarAtitude(pessoa, -1)
    else if (risco === 'tempo') { avancar(30); diz('Consequência: 30 minutos perdidos.') }
    else diz('Sem custo além da tentativa.')
  }
  function mudarAtitude(x, n) {
    const nova = Math.max(-3, Math.min(3, x.atitude + n))
    diz('Atitude de ' + x.nome + ': ' + x.atitude + ' → ' + nova + '.')
    x.atitude = nova
  }
  function abrir(para) {
    for (const [de, ate] of [[s.local, para], [para, s.local]]) {
      const saida = lugarDe(s, de).saidas.find(i => i.para === ate)
      if (saida) saida.fechada = null
    }
    diz('Passagem aberta: ' + lugarDe(s, para).nome + '.')
  }

  const comandos = {
    teste: improvisarSimples,
    improvisar,
    combate() {
      foraDeCombate()
      exigir(args.length, 'Diga quem luta: combate <id> [<id>...]. Aqui: ' + (aqui(s).map(x => x.id).join(', ') || 'ninguém') + '.')
      const lista = args[0] === 'todos' ? s.inimigos.filter(x => x.local === s.local && !x.fora) : args.map(t => quem(aqui(s), t, 'o adversário'))
      for (const x of lista) entrar(x)
      exigir(lista.length && new Set(lista).size === lista.length, 'Lista de adversários vazia ou repetida.')
      exigir(p.pv.atuais > 0, 'Sem PV para lutar.')
      const faces = {}
      for (const x of [p, ...lista]) faces[x.id] = d20()
      const ordem = iniciativa({ id: p.id, atributos: p.atributos }, { rodada: { primeiro: p.id }, inimigos: lista }, faces).map(t => t.id)
      const distancia = op.perto ? alcance : distanciaInicial
      s.combate = { ordem, turno: -1, rodada: 1, movimento, bonus: true, guarda: false, foco: null,
        campo: Object.fromEntries(lista.map(x => [x.id, { distancia, abalado: false, exposto: 0, aliado: false }])) }
      diz('Iniciativa: ' + ordem.map(id => (id === p.id ? p.nome + ' ' + faces[id] + ' ' + sinal(p.atributos.destreza.modificador) : lutador(id).nome + ' ' + faces[id])).join(', ') + '. Distância: ' + distancia + ' pés.')
      // O índice -1 avança para 0 sem contar rodada nova.
      c().rodada = 0
      inimigos()
    },
    entrar() {
      minhaVez()
      const x = quem(aqui(s).filter(i => !c().ordem.includes(i.id) || i.fora), args[0], 'quem entra')
      entrar(x)
      if (!c().ordem.includes(x.id)) c().ordem.push(x.id)
      c().campo[x.id] = { distancia: op.perto ? alcance : distanciaInicial, abalado: false, exposto: 0, aliado: lado(args[1]) }
      diz(x.nome + ' entra na luta como ' + (args[1] ?? 'inimigo') + ' e age por último na rodada.')
    },
    lado() {
      minhaVez()
      const x = um(lutam(), args[0], 'quem muda de lado')
      c().campo[x.id].aliado = lado(args[1])
      diz(x.nome + ' agora luta como ' + (args[1] ?? 'inimigo') + '.')
      acabou()
    },
    sair() {
      minhaVez()
      const x = um(lutam(), args[0], 'quem sai')
      const t = motivo(1)
      sair(x, 'saiu', ' sai da luta: ' + t + '.')
      acabou()
    },
    atacar() {
      minhaVez()
      const x = alvoDe(args.join(' ') || op.alvo)
      if (!alcancar(x)) return inimigos()
      const arma = s.itens.find(i => i.id === p.equipamento.arma)
      exigir(arma, 'Sem arma na mão. Use equipar ou improvisar.')
      const extra = c().campo[x.id].exposto > 0 || s.vantagem
      s.vantagem = false
      if (lance(p.atributos.forca.modificador + p.prof, x.ca, p.nome + ' ataca ' + x.nome + ' com ' + arma.nome, extra)) ferir(x, arma.dano)
      fimDoTurno()
    },
    aproximar() {
      minhaVez()
      const x = alvoDe(args.join(' '))
      exigir(c().campo[x.id].distancia > alcance && c().movimento, 'Já está ao alcance ou sem movimento.')
      andar(x, p.id)
    },
    folego() {
      if (c()) exigir(c().bonus, 'O fôlego já foi usado neste turno.')
      exigir(p.folego.atual > 0, 'Sem fôlego. Volta com um descanso longo.')
      exigir(p.pv.atuais < p.pv.maximo, 'Os PV já estão completos.')
      const cura = Math.min(curaFolego, p.pv.maximo - p.pv.atuais)
      p.folego.atual--
      p.pv.atuais += cura
      if (c()) c().bonus = false
      diz(p.nome + ' recupera ' + cura + ' PV (' + p.pv.atuais + '/' + p.pv.maximo + ').' + (c() ? ' Ainda pode agir neste turno.' : ''))
    },
    passar() { minhaVez(); diz(p.nome + ' espera.'); inimigos() },
    fugir() {
      minhaVez()
      const saidas = lugarDe(s, s.local).saidas
      const lugares = lista => lista.map(i => lugarDe(s, i.para))
      const para = args.length ? um(lugares(saidas), args.join(' '), 'a saída') : lugares(saidas.filter(i => !i.fechada))[0]
      exigir(para, 'Não há saída aberta. Por uma passagem fechada, diga qual: fugir <lugar>.')
      const fechada = saidas.find(i => i.para === para.id).fechada
      const extra = s.vantagem
      s.vantagem = false
      if (!lance(p.atributos.destreza.modificador, dificuldade(op.dificuldade ?? (fechada ? 'dificil' : undefined)), 'Fuga (destreza)', extra)) return inimigos()
      fecharLuta()
      if (fechada) diz('Ela passou, mas a passagem continua fechada atrás dela.')
      chegar(para)
    },
    encerrar() {
      minhaVez()
      const t = motivo(0)
      fecharLuta()
      diz('A luta termina sem vencedor: ' + t + '.')
    },
    mover() {
      foraDeCombate()
      exigir(args.join(' ') !== s.local, s.p.nome + ' já está em ' + lugarDe(s, s.local).nome + '.')
      const destino = um(s.lugares.filter(l => l.id !== s.local), args.join(' '), 'o lugar')
      const rota = caminho(destino.id)
      exigir(rota, 'Não há caminho aberto até ' + destino.nome + '. Saídas daqui: ' + saidas() + '.')
      for (const id of rota) { avancar(10); chegar(lugarDe(s, id)) }
    },
    abrir() { foraDeCombate(); abrir(um(lugarDe(s, s.local).saidas.filter(i => i.fechada).map(i => lugarDe(s, i.para)), args[0], 'a passagem fechada').id); diz('Motivo: ' + motivo(1) + '.') },
    lugar() {
      foraDeCombate()
      const nome = motivo(0)
      const id = novoId(nome)
      s.lugares.push({ id, nome, saidas: [{ para: s.local, fechada: null }] })
      lugarDe(s, s.local).saidas.push({ para: id, fechada: null })
      diz('Lugar criado, ligado a ' + lugarDe(s, s.local).nome + ': ' + nome + ' (' + id + ').')
    },
    pessoa() {
      const nome = motivo(0)
      const id = novoId(nome)
      s.pessoas.push({ id, nome, papel: op.papel ?? '', local: s.local, atitude: 0, ...lutaPadrao, max: lutaPadrao.pv, fora: null })
      diz('Pessoa criada aqui: ' + nome + ' (' + id + ').')
    },
    matar() {
      const x = um(aqui(s), args[0], 'a pessoa')
      exigir(['derrotado', 'dominado', 'rendido'].includes(x.fora), x.nome + ' ainda está de pé. Primeiro é preciso vencer: combate ou atacar.')
      const t = motivo(1)
      x.pv = 0
      sair(x, 'morto', ' morre. Motivo: ' + t + '.')
    },
    levar() {
      const x = um(gente(s), args[0], 'a pessoa')
      exigir(!c()?.ordem.includes(x.id) || x.fora, x.nome + ' está na luta.')
      const l = um(s.lugares, args.slice(1).join(' '), 'o lugar')
      x.local = l.id
      diz(x.nome + ' agora está em ' + l.nome + '.')
    },
    atitude() {
      const x = quem(aqui(s).filter(n => s.pessoas.includes(n)), args[0], 'a pessoa')
      const n = Number(args[1])
      exigir([1, -1].includes(n), 'Mude a atitude em +1 ou -1 por vez.')
      mudarAtitude(x, n)
      diz('Motivo: ' + motivo(2) + '.')
    },
    comprar() {
      foraDeCombate()
      const vendas = (h.vendas ?? []).filter(v => aqui(s).some(x => x.id === v.pessoa && !['derrotado', 'morto'].includes(x.fora)))
        .map(v => ({ ...s.itens.find(i => i.id === v.item), preco: v.preco }))
      const x = um(vendas, args[0], 'a oferta')
      const n = Number(args[1] ?? 1)
      exigir(Number.isSafeInteger(n) && n > 0, 'Quantidade inválida.')
      exigir(x.preco * n <= p.moedas, 'Saldo insuficiente: custa ' + plural(x.preco * n) + ' e há ' + plural(p.moedas) + '.')
      p.moedas -= x.preco * n
      somar(x.id, n)
      diz('Comprou ' + x.nome + ' × ' + n + ' por ' + plural(x.preco * n) + '. Restam ' + plural(p.moedas) + '.')
    },
    moedas() {
      const n = Number(args[0])
      exigir(Number.isSafeInteger(n) && n, 'Use moedas +2 "motivo" ou moedas -2 "motivo".')
      exigir(n <= tetoMoedas, 'Um acordo rende no máximo ' + tetoMoedas + ' moedas. Recompensa maior vem de missão.')
      exigir(p.moedas + n >= 0, 'Saldo insuficiente: há ' + plural(p.moedas) + '.')
      const t = motivo(1)
      p.moedas += n
      diz((n > 0 ? 'Recebeu ' : 'Pagou ') + plural(Math.abs(n)) + ': ' + t + '. Saldo: ' + plural(p.moedas) + '.')
    },
    pegar() {
      const texto = args[0] ?? ''
      const porque = args.length > 1 ? ' Motivo: ' + motivo(1) + '.' : ''
      const perto = [s.local, ...aqui(s).map(x => x.id)]
      const [x] = combinar(s.itens.filter(i => perto.includes(s.onde[i.id])), texto)
      if (x) {
        delete s.onde[x.id]
        somar(x.id, 1)
        return diz(p.nome + ' agora tem ' + x.nome + '.' + porque)
      }
      const conhecido = s.itens.find(i => i.id === texto || i.nome === texto)
      exigir(!conhecido, conhecido?.nome + ' não está aqui.')
      const nome = texto.trim()
      exigir(nome, 'Diga o item.')
      const id = novoId(nome)
      s.itens.push({ id, nome })
      somar(id, 1)
      diz(p.nome + ' guarda ' + nome + ' (' + id + '). Sem efeito nas regras.' + porque)
    },
    entregar() {
      const x = um(bolsa(), args[0], 'o item')
      const dest = args[1] ? quem(aqui(s), args[1], 'a pessoa') : null
      soltar(x)
      if (!p.bolsa[x.id]) s.onde[x.id] = dest?.id ?? s.local
      diz(dest ? p.nome + ' entrega ' + x.nome + ' a ' + dest.nome + '.' : p.nome + ' deixa ' + x.nome + ' aqui.')
      if (args.length > 2) diz('Motivo: ' + motivo(2) + '.')
    },
    usar() {
      const x = um(bolsa(), args.join(' '), 'o item')
      exigir(!x.slot, x.nome + ' não se gasta. Use equipar ou atacar.')
      if (x.cura) {
        exigir(p.pv.atuais < p.pv.maximo, 'Os PV já estão completos.')
        const cura = Math.min(x.cura, p.pv.maximo - p.pv.atuais)
        p.pv.atuais += cura
        diz(x.nome + ' usado: +' + cura + ' PV (' + p.pv.atuais + '/' + p.pv.maximo + ').')
      } else diz(x.nome + ' usado, sem efeito nas regras.')
      somar(x.id, -1)
      if (c()) { diz('Usar um item gasta o turno.'); inimigos() }
    },
    equipar() {
      const x = um(bolsa().filter(i => i.slot), args.join(' '), 'o equipamento')
      p.equipamento[x.slot] = x.id
      diz(p.nome + ' equipa ' + x.nome + '. Defesa: ' + ca(s) + '.')
    },
    descansar() {
      foraDeCombate()
      const d = (h.descanso ?? []).find(i => i.local === s.local)
      const t = args.join(' ').trim()
      exigir(d || t, 'Aqui não há descanso à venda. Se a cena oferece um, diga o motivo: descansar "motivo".')
      const preco = t ? 0 : d.preco
      exigir(preco <= p.moedas, 'Saldo insuficiente: a noite custa ' + plural(preco) + '.')
      p.moedas -= preco
      p.pv.atuais = p.pv.maximo
      p.folego.atual = p.folego.maximo
      avancar(480)
      // Quem caiu ou se machucou numa luta amanhece de pé, com pelo menos metade da vida.
      for (const x of s.pessoas) if (x.fora !== 'morto') {
        x.fora = null
        x.pv = Math.max(x.pv, Math.ceil(x.max / 2))
      }
      diz('Descanso de 8 horas' + (preco ? ' por ' + plural(preco) : ', sem custo: ' + t) + '. PV e fôlego completos.')
    },
    tempo() {
      foraDeCombate()
      const n = Number(args[0])
      exigir(Number.isSafeInteger(n) && n > 0 && n <= 1440, 'Minutos de 1 a 1440.')
      avancar(n)
      diz('Passam ' + n + ' minutos.')
    },
    missao() {
      const m = um(h.missoes ?? [], args[0], 'a missão')
      const fases = { aceitar: ['disponivel', 'aceita'], cumprir: ['aceita', 'cumprida'], pagar: ['cumprida', 'paga'], recusar: ['disponivel', 'recusada'], falhar: ['aceita', 'perdida'] }
      const f = fases[args[1]]
      exigir(f, 'Use missao <id> aceitar | cumprir | pagar | recusar | falhar.')
      exigir(s.missoes[m.id] === f[0], m.nome + ' está ' + s.missoes[m.id] + '.')
      s.missoes[m.id] = f[1]
      diz('Missão ' + m.nome + ': ' + f[1] + '.')
      if (args[1] === 'pagar') {
        const valor = op.valor === undefined ? m.recompensa : Number(op.valor)
        exigir(Number.isSafeInteger(valor) && valor >= 0 && valor <= m.recompensa + tetoMoedas, 'Valor de 0 a ' + (m.recompensa + tetoMoedas) + '.')
        p.moedas += valor
        diz('Recebeu ' + plural(valor) + '. Saldo: ' + plural(p.moedas) + '.')
      }
    },
    revelar() {
      const f = um((h.fatos ?? []).filter(i => !s.revelados.includes(i.id)).map(i => ({ ...i, nome: i.id })), args[0], 'o fato')
      s.revelados.push(f.id)
      diz('Revelado: ' + f.texto)
    },
    soube() {
      const x = um(gente(s), args[0], 'a pessoa')
      const f = (h.fatos ?? []).find(i => i.id === args[1])
      const t = f ? f.texto : motivo(1)
      const lista = (s.sabem[x.id] ??= [])
      exigir(!lista.includes(t), x.nome + ' já sabe disso.')
      lista.push(t)
      diz(x.nome + ' agora sabe: ' + t)
    },
    pv() {
      foraDeCombate()
      const n = Number(args[0])
      exigir(Number.isSafeInteger(n) && n && Math.abs(n) <= tetoPv, 'Mude de 1 a ' + tetoPv + ' PV por vez: pv -2 "motivo".')
      const t = motivo(1)
      const x = op.alvo ? um(aqui(s), op.alvo, 'a pessoa') : null
      exigir(x?.fora !== 'morto', x?.nome + ' morreu.')
      const antes = x ? x.pv : p.pv.atuais
      const nova = Math.max(x ? 0 : 1, Math.min(x ? x.max : p.pv.maximo, antes + n))
      exigir(nova !== antes, 'Os PV já estão no limite.')
      if (x) {
        x.pv = nova
        x.fora = nova ? (x.fora === 'derrotado' ? null : x.fora) : 'derrotado'
      } else p.pv.atuais = nova
      diz((x?.nome ?? p.nome) + ': PV ' + antes + ' → ' + nova + '. Motivo: ' + t + '.')
    },
    nome() { const t = motivo(0); diz(p.nome + ' agora se chama ' + t + '.'); p.nome = t },
    conhecer() {
      const x = um(gente(s), args[0], 'a pessoa')
      exigir(x.visto, 'O nome de ' + x.nome + ' já é conhecido.')
      delete x.visto
      diz(p.nome + ' agora sabe o nome de ' + x.nome + '.')
    },
    diario() { (s.diario ??= []).push(motivo(0)); diz('Anotado no diário.') },
    lembrar() { const t = motivo(0); s.lembrar.push(t); diz('Anotado: ' + t + '.') },
    rolar() {
      const m = /^(\d{1,2})?d(\d{1,3})$/.exec(args[0] ?? '')
      exigir(m && Number(m[2]) >= 2 && Number(m[1] ?? 1) >= 1, 'Use rolar 1d6 "motivo".')
      const t = motivo(1)
      const r = d20s(Number(m[1] ?? 1), Number(m[2]))
      diz(t + ': ' + args[0] + ' → ' + r.faces.join(', ') + ' (total ' + r.total + ').')
    }
  }
  function improvisarSimples() {
    foraDeCombate()
    const jeito = motivo(0)
    const b = bonusDe(op.com)
    const cd = dificuldade(op.dificuldade)
    const extra = s.vantagem
    s.vantagem = false
    diz(p.nome + ': ' + jeito + '.')
    lance(b.n, cd, 'Teste de ' + b.nome, extra)
  }
  const bolsa = () => s.itens.filter(i => p.bolsa[i.id])
  function soltar(x) {
    somar(x.id, -1)
    for (const [slot, id] of Object.entries(p.equipamento)) if (id === x.id && !p.bolsa[x.id]) p.equipamento[slot] = null
  }
  function novoId(nome) {
    const raiz = slug(nome) || 'novo'
    const usados = new Set([...s.lugares, ...gente(s), ...s.itens].map(x => x.id).concat(Object.keys(s.missoes), 'lia', 'todos'))
    let id = raiz
    for (let n = 2; usados.has(id); n++) id = raiz + '-' + n
    return id
  }
  function chegar(l) {
    s.local = l.id
    if (!s.visitados.includes(l.id)) s.visitados.push(l.id)
    diz('Chega a ' + l.nome + '.')
  }
  const saidas = () => lugarDe(s, s.local).saidas.map(i => lugarDe(s, i.para).nome + (i.fechada ? ' (fechada: ' + i.fechada + ')' : '')).join(', ') || 'nenhuma'
  function caminho(destino) {
    const antes = new Map([[s.local, null]])
    for (const id of antes.keys()) {
      for (const i of lugarDe(s, id).saidas) if (!i.fechada && !antes.has(i.para)) antes.set(i.para, id)
    }
    if (!antes.has(destino)) return null
    const rota = []
    for (let x = destino; x !== s.local; x = antes.get(x)) rota.unshift(x)
    return rota
  }

  exigir(Object.hasOwn(comandos, tipo), 'Comando desconhecido: ' + tipo + '. Veja: ajuda.')
  comandos[tipo]()
  return { estado: s, linhas }
}

// O que o jogador vê como objetivo. Vale o último da lista cujo fato foi descoberto, item está na bolsa ou missão foi cumprida.
const objetivo = (h, s) => (h.objetivos ?? []).findLast(o => !o.quando || s.revelados.includes(o.quando) || s.p.bolsa[o.quando] > 0 || ['cumprida', 'paga'].includes(s.missoes[o.quando])) ?? null

module.exports = { objetivo, validar, criar, ampliar, semArma, executar, Recusa, ca, aqui, lugarDe, danoDe, um, gente, cds, efeitos, riscos, tetoMoedas }
