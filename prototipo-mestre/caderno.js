'use strict'
// O caderno do jogador: quem a protagonista já viu, o que combinou e as missões que aceitou.
// Só entra o que o jogador já leu. Na dúvida, fica de fora: faltar uma linha é melhor que contar um segredo.
const { iniciar, passo } = require('./mesa')
const { lugarDe } = require('./regras')
const { semFalas, semAcento } = require('./mestre')

const tratamentos = new Set(['dona', 'seu', 'dom', 'frei', 'mestre'])
const palavras = t => t.split(/[^\p{L}]+/u).filter(Boolean)
const proprios = nome => palavras(nome).filter(p => /^\p{Lu}\p{L}{2,}/u.test(p) && !tratamentos.has(semAcento(p)))
const temPalavra = (t, p) => new RegExp('(?<!\\p{L})' + p + '(?!\\p{L})', 'u').test(t)
// Palavras de ligação e verbos de promessa não contam nada por si.
const livres = /^(?:(?:promet|combin|aceit|concord|deix|jur|fic|dev|oferec|pag|esper|encontr|acompanh|ajud|volt|lev|entreg|cont|guard|devolv)(?:a|e|o|ou|eu|ar|er|am|em|aram|eram|ando|endo|ara|era|aria|eria)|vai|vao|foi|ser|sera|esta|estar|tem|ter|quer|traz|trazer|faz|fazer|nao|sim|que|quem|qual|com|sem|por|para|pela|pelo|como|mais|mas|ate|antes|depois|quando|enquanto|amanha|hoje|onde|ela|ele|elas|eles|dela|dele|seu|sua|seus|suas|uma|uns|dos|das|nos|nas|aos|lhe|isso|isto|esse|essa|este)$/
const raiz = p => semAcento(p).slice(0, 5)

// Repete a partida e devolve, para cada fala que vale, por onde ela e as pessoas passaram. A primeira posição é a abertura.
function percurso(p) {
  const m = iniciar(p.motor.historiaInicial ?? p.motor.historia, p.motor.semente)
  const resumo = () => ({ local: m.estado.local, dia: m.estado.relogio.dia, onde: new Map(m.estado.pessoas.map(x => [x.id, x.local])) })
  let atual = resumo()
  const abertura = [atual]
  const pilha = []
  for (const r of p.motor.registro) {
    if (passo(m, r.cmd, r.hora).resultado !== 'feito') continue
    if (r.cmd.tipo === 'desfazer') pilha.pop()
    else pilha.push({ historia: r.cmd.tipo === 'historia', ...resumo() })
  }
  let i = 0
  return [abertura, ...p.turnos.map(t => {
    // História nova entra entre as falas e não conta como jogada de nenhuma.
    while (pilha[i]?.historia) atual = pilha[i++]
    const passos = [atual, ...pilha.slice(i, i + t.feitos)]
    i += t.feitos
    atual = passos.at(-1)
    return passos
  })]
}

// A pessoa está na frase se o nome dela, ou todas as palavras da descrição, aparecem no texto do mestre, fora das falas.
function aparece(texto, nomes, visto) {
  if (nomes.some(n => temPalavra(texto, n))) return true
  const partes = palavras(visto ?? '').filter(p => p.length > 3).map(raiz)
  return partes.length > 0 && texto.split(/(?<=[.!?])\s+/).some(f => { const ditas = new Set(palavras(f).map(raiz)); return partes.every(r => ditas.has(r)) })
}

function montar(p) {
  const { estado: s, historia } = p.motor
  const textos = [p.abertura, ...p.turnos.map(t => t.m)]
  const lido = textos.join('\n')
  const estados = percurso(p)
  const original = x => historia.pessoas.find(y => y.id === x.id)?.visto ?? p.motor.historiaInicial?.pessoas.find(y => y.id === x.id)?.visto

  // Nome só vale se o motor diz que ela ouviu e se ele já apareceu escrito. As partes que não apareceram ficam de fora.
  const nomeOuvido = x => {
    if (x.visto || !proprios(x.nome).some(n => temPalavra(lido, n))) return null
    return x.nome.split(/\s+/).filter(n => temPalavra(lido, n)).join(' ')
  }
  const chamar = x => nomeOuvido(x) ?? x.visto ?? original(x)

  // Nome e descrição só vão juntos se o próprio mestre usou os dois para alguém ali, na mesma resposta ou em duas seguidas.
  // Nome dito por alguém não basta: “trabalho para o Otto” pode vir do próprio Otto.
  const descrito = new Map()
  const nomeado = new Map()
  const ligados = new Set()
  const pessoas = new Map()
  textos.forEach((t, i) => {
    const narrado = semFalas(t)
    for (const x of s.pessoas) {
      const visto = original(x) ?? x.visto
      if (!chamar(x) || !aparece(narrado, nomeOuvido(x) ? proprios(x.nome) : [], visto)) continue
      const junto = estados[i].findLast(e => e.onde.get(x.id) === e.local)
      if (!junto) continue
      if (aparece(narrado, [], visto)) descrito.set(x.id, i)
      if (nomeOuvido(x) && aparece(narrado, proprios(x.nome))) nomeado.set(x.id, i)
      if (Math.abs(descrito.get(x.id) - nomeado.get(x.id)) <= 1) ligados.add(x.id)
      // Quem só teve o nome citado numa fala continua pela descrição: usar o nome diria quem é.
      const peloNome = nomeado.has(x.id)
      pessoas.set(x.id, { nome: peloNome ? nomeOuvido(x) : visto, nomeOuvido: peloNome, ...(ligados.has(x.id) && { descricao: visto }), lugar: lugarDe(s, junto.local).nome, dia: junto.dia })
    }
  })

  // Palavra que o jogador nunca leu nem escreveu, em título ou combinado, pode ser segredo: a linha toda fica de fora.
  const conhecido = [lido, ...p.turnos.flatMap(t => [t.j, ...t.numeros]), s.p.nome, ...estados.flat().map(e => lugarDe(s, e.local).nome),
    ...s.itens.filter(i => s.p.bolsa[i.id]).map(i => i.nome)].join('\n')
  const lidas = [...new Set(palavras(conhecido).map(semAcento))]
  const jaLida = palavra => {
    const w = semAcento(palavra)
    if (w.length < 3 || livres.test(w)) return true
    if (w.length === 3) return lidas.includes(w)
    // “leva” e “levar” são a mesma palavra; “perdão” e “perdeu”, não.
    return lidas.some(v => { const n = Math.max(4, Math.min(v.length, w.length) - 1); return v.slice(0, n) === w.slice(0, n) })
  }
  const nomes = new Set([...s.pessoas, ...s.inimigos].flatMap(x => palavras(x.nome)).map(semAcento))
  const seguro = (texto, livre = () => false) => {
    let t = texto
    for (const x of [...s.pessoas, ...s.inimigos]) {
      const partes = proprios(x.nome)
      if (nomeOuvido(x) || !partes.some(n => temPalavra(t, n))) continue
      const troca = x.visto ?? original(x)
      if (!troca || !aparece(lido, [], troca)) return null
      t = t.replaceAll(x.nome, troca)
      for (const n of partes) t = t.replace(new RegExp('(?<!\\p{L})' + n + '(?!\\p{L})', 'gu'), troca)
    }
    const ditas = palavras(t)
    // Palavras que ele já leu, juntas de um jeito que a cena não contou: parece um fato por descobrir, ou o que alguém sabe e o mestre copiou.
    const raizes = new Set(ditas.filter(w => w.length > 3).map(raiz))
    const parecido = (escondido, minimo, parte) => {
      const alvo = [...new Set(palavras(escondido).filter(w => w.length > 3 && !livres.test(semAcento(w)) && !nomes.has(semAcento(w))).map(raiz))]
      const iguais = alvo.filter(r => raizes.has(r)).length
      return iguais >= minimo && iguais / alvo.length >= parte
    }
    const segredo = (historia.fatos ?? []).some(f => !s.revelados.includes(f.id) && parecido(f.texto, 2, 0.35)) ||
      historia.pessoas.some(x => [...(x.sabe ?? []), ...(x.naoSabe ?? [])].some(k => parecido(k, 2, 0.6)))
    if (segredo) return null
    // Nome próprio que ninguém disse também não passa. No começo da frase, a maiúscula não prova nada.
    const alheio = ditas.some((w, i) => /^\p{Lu}/u.test(w) && !temPalavra(conhecido, w) && (i > 0 || (w.length < 4 && !jaLida(w))))
    return alheio || ditas.some((w, i) => !livre(w, i) && !jaLida(w)) ? null : t.charAt(0).toUpperCase() + t.slice(1)
  }

  const combinados = p.turnos.flatMap((t, i) => (t.declarado?.combinados ?? []).map(c => ({ texto: seguro(c), dia: estados[i + 1].at(-1).dia }))).filter(c => c.texto)
  const fases = { aceita: 'em aberto', cumprida: 'cumprida', paga: 'cumprida', perdida: 'perdida' }
  const missoes = (historia.missoes ?? []).filter(m => fases[s.missoes[m.id]])
    .map(m => ({ titulo: seguro(m.nome, (w, i) => i === 0 && /r$/.test(w)), estado: fases[s.missoes[m.id]] })).filter(m => m.titulo)
  return { pessoas: [...pessoas.values()], combinados, missoes }
}

// Repetir a partida custa, e a página pergunta o estado várias vezes: o resultado vale até a próxima mudança.
const feitos = new WeakMap()
function caderno(p) {
  const pronto = feitos.get(p)
  if (pronto?.mudancas === p.mudancas && pronto.motor === p.motor) return pronto.valor
  let valor = null
  // O caderno é ajuda: um erro nele não pode impedir ninguém de jogar.
  try { valor = montar(p) } catch {}
  feitos.set(p, { mudancas: p.mudancas, motor: p.motor, valor })
  return valor
}

module.exports = { caderno }
