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
  const resumo = () => ({ local: m.estado.local, dia: m.estado.relogio.dia, missoes: { ...m.estado.missoes }, onde: new Map(m.estado.pessoas.map(x => [x.id, x.local])) })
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

// Todas as palavras da descrição na mesma frase.
function descreve(frase, visto) {
  const ditas = new Set(palavras(frase).map(raiz))
  const partes = palavras(visto ?? '').filter(p => p.length > 3).map(raiz)
  return partes.length > 0 && partes.every(r => ditas.has(r))
}
const frases = t => t.split(/(?<=[.!?…])\s+|\n+/).filter(f => f.trim())
// Frase sobre quem não está ali: lembrança, busca, nome citado, retrato.
const ausente = /(?<!\p{L})(?:pens|lembr|record|imagin|sonh|procur|esquec|saudade|retrat|parec|como se|como quem|nome d|fal(?:a|am|ar|ou|ava|avam) (?:d|com voz)|não est|não v|à vista|sum(?:iu|ido|ida)|(?<!(?:vem|vêm|segue|seguem|logo) )atrás|atrás d)/iu
// Quem fica para trás também é citado na saída.
const despedida = /(?<!\p{L})(?:desped|deix|larg|sem )/iu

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

  // Uma pessoa entra pela descrição ou pelo nome, conforme o texto do mestre a mostrou ali, fora das falas.
  // Nome dito por alguém não diz quem é: “trabalho para o Otto” pode vir do próprio Otto.
  // O texto também não basta para ligar os dois: quem liga é o mestre, em `reconheceu`. Até lá são duas linhas, porque sumir com uma delas também diria quem era.
  const peloNome = new Map()
  const pelaDescricao = new Map()
  const ligados = new Set(s.pessoas.filter(x => nomeOuvido(x) && p.turnos.some(t => t.declarado?.reconheceu?.includes(x.id))).map(x => x.id))
  const descricao = x => original(x) ?? x.visto
  const partesDoNome = x => (nomeOuvido(x) ? proprios(x.nome) : [])
  const maior = Math.max(...s.pessoas.flatMap(x => [x.nome, descricao(x) ?? '']).map(t => palavras(t).length))
  // Só quem abre a frase age nela: “Otto se levanta” mostra Otto; “você pergunta por Otto”, não.
  const abre = (f, x) => { const [a, b] = palavras(f); return partesDoNome(x).includes(tratamentos.has(semAcento(a)) ? b : a) }
  const declarada = (i, x) => p.turnos[i - 1]?.declarado?.presentes?.some(y => y === x.id || [x.nome, x.visto, original(x)].some(z => z && semAcento(z) === semAcento(y)))
  // Quem ela já conhece pelo nome e mudou de lugar no motor até ficar com ela não precisa abrir a frase. Se foi junto, basta o texto falar dele;
  // se chegou depois, a frase seguinte precisa mostrá-lo: “o balaio de Otto. Ele tosse”.
  const conhecida = (i, x) => (peloNome.has(x.id) || pelaDescricao.has(x.id)) && (!descricao(x) || p.turnos.slice(0, i).some(t => t.declarado?.reconheceu?.includes(x.id)))
  const citada = (i, x, t) => {
    const [antes, depois] = [estados[i][0], estados[i].at(-1)]
    if (depois.onde.get(x.id) !== depois.local || antes.onde.get(x.id) === depois.local || !conhecida(i, x)) return null
    const junto = antes.onde.get(x.id) === antes.local && declarada(i - 1, x)
    const todas = frases(semFalas(t))
    const fala = f => f && !ausente.test(f) && !despedida.test(f)
    return todas.find((f, k) => fala(f) && partesDoNome(x).some(n => temPalavra(f, n)) && (junto || (/^\s*El[ea](?!\p{L})/u.test(todas[k + 1] ?? '') && fala(todas[k + 1]))))
  }
  let ordem = 0
  textos.forEach((t, i) => {
    const narradas = frases(semFalas(t)).filter(f => !ausente.test(f))
    // Partida antiga não traz a lista de presentes: aí a pessoa precisa abrir a frase, como quem age na cena.
    const lista = i ? p.turnos[i - 1].declarado?.presentes : undefined
    const trecho = f => (lista ? f : palavras(f).slice(0, maior + 1).join(' '))
    const vistas = []
    for (const x of s.pessoas) {
      const junto = estados[i].findLast(e => e.onde.get(x.id) === e.local)
      if (!junto || (lista && !declarada(i, x))) continue
      const age = narradas.findIndex(f => abre(f, x))
      const porNome = age < 0 && lista ? narradas.indexOf(citada(i, x, t)) : age
      const porDescricao = narradas.findIndex(f => descreve(trecho(f), descricao(x)))
      vistas.push({ x, porNome, porDescricao, visto: { lugar: lugarDe(s, junto.local).nome, dia: junto.dia, vez: i } })
    }
    // A ordem é a do texto, para a posição na lista também não dizer quem é quem.
    const anotar = (mapa, x, linha) => mapa.set(x.id, { ordem: mapa.get(x.id)?.ordem ?? ++ordem, ...linha })
    const linhas = vistas.flatMap(v => [[peloNome, v.porNome, partesDoNome(v.x)], [pelaDescricao, v.porDescricao, palavras(descricao(v.x) ?? '').filter(w => w.length > 3)]]
      .filter(([, n]) => n >= 0).map(([mapa, n, ps]) => ({ mapa, v, onde: n + Math.min(...ps.map(w => { const k = semAcento(narradas[n]).indexOf(semAcento(w).slice(0, 5)); return k < 0 ? 1e4 : k })) / 1e4 })))
    for (const { mapa, v } of linhas.sort((a, b) => a.onde - b.onde)) anotar(mapa, v.x, v.visto)
  })
  const pessoas = s.pessoas.flatMap(x => {
    const n = peloNome.get(x.id)
    const d = pelaDescricao.get(x.id)
    const linha = (y, extra) => ({ ordem: y.ordem, dados: { ...extra, lugar: y.lugar, dia: y.dia } })
    if (ligados.has(x.id) && (n || d)) {
      const ultima = !n || (d && d.vez > n.vez) ? d : n
      return [linha({ ...ultima, ordem: Math.min(n?.ordem ?? Infinity, d?.ordem ?? Infinity) }, { nome: nomeOuvido(x), nomeOuvido: true, ...(d && { descricao: descricao(x) }) })]
    }
    return [...(n ? [linha(n, { nome: nomeOuvido(x), nomeOuvido: true })] : []), ...(d ? [linha(d, { nome: descricao(x), nomeOuvido: false })] : [])]
  }).sort((a, b) => a.ordem - b.ordem).map(x => x.dados)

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
      // Nome só citado numa fala: tanto ele quanto a descrição no lugar dele poderiam dizer de quem é.
      if (partes.some(n => temPalavra(lido, n))) return null
      const troca = x.visto ?? original(x)
      if (!troca || !frases(lido).some(f => descreve(f, troca))) return null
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
  // O motor pode encerrar a missão antes de a cena contar. Até lá, ela segue em aberto.
  const fases = { aceita: 'em aberto', cumprida: 'cumprida', paga: 'cumprida', perdida: 'perdida' }
  const contada = (m, fase) => {
    const titulo = [...new Set(palavras(m.nome).filter(w => w.length > 3 && !livres.test(semAcento(w))).map(raiz))]
    let desde = p.turnos.length
    while (desde > 0 && fases[estados[desde - 1].at(-1).missoes[m.id]] === fase) desde--
    // Quem cumpriu sabe o que fez, então a frase do jogador vale. Uma perda só conta se o mestre falou dela com metade do título.
    return p.turnos.slice(Math.max(0, desde - 1)).some(t => {
      const ditas = new Set(palavras(fase === 'perdida' ? t.m : t.j + ' ' + t.m).map(raiz))
      return titulo.filter(r => ditas.has(r)).length >= (fase === 'perdida' ? Math.max(1, titulo.length / 2) : 1)
    })
  }
  const missoes = (historia.missoes ?? []).filter(m => fases[s.missoes[m.id]]).map(m => {
    const fase = fases[s.missoes[m.id]]
    return { titulo: seguro(m.nome, (w, i) => i === 0 && /r$/.test(w)), estado: fase === 'em aberto' || contada(m, fase) ? fase : 'em aberto' }
  }).filter(m => m.titulo)
  return { pessoas, combinados, missoes }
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
