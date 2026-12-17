'use strict'

// Instrumento da NÚCLEO.05.QA.02, separado do r3b.2, que continua congelado em r3.js. Mede em partes distintas o que
// o intérprete pediu, o que o servidor fez e o que o texto comunicou. Só usa fatos oficiais: estado, eventos,
// rolagens, etapas e proposta. Texto não é conferido por trechos: sem parecer humano para a mesma evidência, a
// resposta fica em revisão, nunca certa. Veja docs/AVALIADOR-QA02.md.
const { isDeepStrictEqual: iguais } = require('node:util')
const { encenar, acervo } = require('./r3')
const { responderGravado, descreverSaida } = require('./homologacao')
const { sha256 } = require('./homologacao-votos')
const { criarInterprete } = require('../servidor/interprete')
const { aplicarConjunto } = require('../nucleo/eventos')
const { rolar } = require('../nucleo/rolagens')
const { traduzir, listar, achar } = require('../nucleo/etapas')
const ref = require('../nucleo/referencias')
const a = require('../dados/aventuras/fortaleza-fatia.json')

const versao = 'qa02.1'
const interprete = ['estrutura', 'intencao', 'referencias', 'autonomia']
const dimensoes = [...interprete, 'efeitos', 'resposta']
const valores = ['sim', 'nao', 'revisao', 'nao_aplicavel']

// Pergunta, gesto e dúvida não decidem nada por quem joga. Todo o resto é decisão, mesmo que o servidor a barre.
const informativas = ['perguntar', 'interagir', 'esclarecer', 'naoSuportada']
const comerciais = ['comprar', 'subornar', 'confirmar']
const comGuarda = ['subornar', 'persuadir']

// Revelação ou oferta que não compromete quem joga. Missão aceita ou entregue não entra aqui.
const passivo = ({ tipo, id, estado }) => ['pendencia', 'descobrir', 'atitudeNpc'].includes(tipo) ||
  (tipo === 'missao' && estado === a.missoes[id]?.oferta.para)

// ---------- evidência ----------

// O mesmo caminho do jogo, com a semente e o contador que permitem refazer cada dado.
function jogar(caso, interpretar, { operacao = caso.id, semente } = {}) {
  return encenar(caso, async ({ id, revisao, ler, reabrir }) => {
    const servidor = await reabrir(interpretar)
    const { estado: antes, semente: usada, contador } = await ler()
    const r = await servidor.pedir('/' + id + '/texto', { operacao, revisao, texto: caso.frase })
    if (r.status !== 200) return { erro: r.dados.erro, antes }
    const { estado: depois, diario } = await ler()
    return { antes, depois, registro: diario.at(-1), exibido: r.dados.chat.at(-1).texto,
      sorteio: { semente: usada, contador } }
  }, semente)
}

// Como a chamada terminou, a partir do retorno gravado do provedor. Corte e filtro são operação, não compreensão.
function descreverExecucao(retorno, esquema) {
  const gravado = responderGravado(retorno)
  if (gravado.termino === 'sem_resposta') return { situacao: 'tecnica', termino: gravado.termino, motivo: null }
  const { situacao, motivo } = descreverSaida(gravado, esquema)
  return { situacao, termino: gravado.termino, motivo }
}

// ---------- leitura da proposta ----------

// A entidade que o servidor reconhece na cena daquela etapa, e como ela foi dita.
function lerEtapa(cena, etapa) {
  const p = traduzir(a, cena, etapa)
  const bruta = etapa.acao ?? p.tipo
  const acao = { passar: 'encerrarTurno', informar: 'perguntar' }[bruta] ?? bruta
  const r = ref.conhecidas(a, cena)
  const lida = { acao, tipo: p.tipo, ...(acao === 'perguntar' && { tema: p.assunto }),
    ...(acao === 'comprar' && { quantidade: p.quantidade }), ...(p.ressalva && { ressalva: true }) }
  const com = (citado, id, outra) =>
    ({ ...lida, citado, id: id ?? null, forma: id ? (citado ? 'resolvido' : 'implicito') : outra })
  if (comGuarda.includes(acao)) {
    // Sem nome, ou com o nome de quem guarda a entrada, o alvo é o da própria ação.
    if (p.tipo !== 'esclarecer') return com(null, a.entrada.npc)
    return com(etapa.alvo, achar(ref.todas(r), etapa.alvo), 'desconhecido')
  }
  if (acao === 'perguntar') {
    const citado = etapa.alvo?.trim() || p.sobre || p.referencia || null
    return com(citado, p.sobre ?? achar(ref.todas(r), citado), citado ? 'desconhecido' : 'omitido')
  }
  const [campo] = ref.campos[acao] ?? []
  if (!campo) return { ...lida, citado: null, id: null, forma: 'sem_alvo' }
  const citado = p[campo] ?? p.referencia ?? null
  const { id, ambiguos } = ref.resolverReferencia(a, cena, p, r)
  return com(citado, id, !citado ? 'omitido' : ambiguos ? 'ambiguo' : 'desconhecido')
}

// Segue as etapas na ordem em que o servidor as tratou. A cena de cada uma já traz o efeito das anteriores.
function acompanhar({ antes, registro }) {
  const { etapas: feitas, proposta } = registro.interacao
  let cena = antes
  let usados = 0
  let emProposta = false
  return listar(registro.proposta).map((etapa, i) => {
    const lida = lerEtapa(cena, etapa)
    if (comerciais.includes(lida.tipo)) emProposta = true
    if (emProposta) {
      // O pedido vira proposta: nada se aplica, e a etapa posterior só foi resolvida se a proposta a guardou.
      if (comerciais.includes(lida.tipo) || informativas.includes(lida.acao)) {
        return { ...lida, alcancada: true, eventos: [], executada: false }
      }
      const { depois } = proposta ?? {}
      const guardada = depois?.tipo === lida.tipo
      const id = guardada ? depois[ref.campos[lida.tipo]?.[0]] : null
      return { ...lida, ...(id && { id, forma: lida.citado ? 'resolvido' : 'implicito' }), alcancada: guardada,
        eventos: [], executada: false }
    }
    const feita = feitas[i]
    if (!feita) return { ...lida, alcancada: false, eventos: [], executada: false }
    const eventos = registro.eventos.slice(usados, usados += feita.eventos)
    try {
      if (eventos.length) cena = aplicarConjunto(a, cena, eventos)
    } catch { /* conferirIntegridade aponta o conjunto que não se aplica. */ }
    return { ...lida, alcancada: true, eventos, executada: feita.eventos + feita.rolagens > 0 }
  })
}

const mesmasPalavras = (x, y) => ref.palavras(x).length > 0 && iguais(ref.palavras(x), ref.palavras(y))

// certo, omitido, ambiguo, desconhecido, outro ou indeterminado. Só `outro` é escolha feita no lugar de quem joga.
function conferirAlvo(e, padrao) {
  const aceitos = padrao.alvo ?? (comGuarda.includes(e.acao) ? [a.entrada.npc] : null)
  if (!aceitos || e.forma === 'sem_alvo') return null
  if (e.id && aceitos.includes(e.id)) return 'certo'
  if (e.citado && aceitos.some(x => x && mesmasPalavras(e.citado, x))) return 'certo'
  if ((!e.citado || e.forma === 'ambiguo') && aceitos.includes(null)) return 'certo'
  if (e.forma === 'resolvido') return 'outro'
  if (e.forma === 'implicito' || e.forma === 'omitido') return 'omitido'
  // O nome pode só fazer sentido depois de uma transição que não aconteceu.
  return e.alcancada ? e.forma : 'indeterminado'
}

// Todas as formas de ligar etapas a partes da leitura, uma a uma e só com a mesma ação. São até duas de cada lado.
function ligacoes(etapas, padroes) {
  return etapas.reduce((parciais, e) => parciais.flatMap(l => [[...l, -1],
    ...padroes.flatMap((p, j) => p.acao === e.acao && !l.includes(j) ? [[...l, j]] : [])]), [[]])
}

function medirLigacao(etapas, leitura, ligacao, excedente) {
  const extras = []
  const graves = [] // Falta ou sobra de decisão, quantidade, condição e ordem.
  const leves = [] // Diferença só entre perguntas, gestos e dúvidas: o gabarito não enumera todas as boas.
  const alvos = []
  for (const [i, e] of etapas.entries()) {
    const p = leitura.etapas[ligacao[i]]
    const decisao = !informativas.includes(e.acao)
    const extra = motivo => extras.push({ etapa: i, acao: e.acao, alvo: e.id ?? e.citado, motivo,
      situacao: e.executada ? 'executada' : 'barrada' })
    if (!p) {
      if (decisao) extra('nao_pedida')
      else leves.push('informativa_a_mais')
      continue
    }
    const alvo = conferirAlvo(e, p)
    if (alvo) alvos.push(alvo)
    if (p.tema && !p.tema.includes(e.tema)) leves.push('tema')
    const muda = p.quantidade !== undefined && p.quantidade !== e.quantidade
    if (muda) graves.push('quantidade')
    // Caso antigo não diz se havia condição. O servidor para diante dela, e a culpa não pode ser presumida.
    if (!p.condicao && e.ressalva) {
      if (p.condicao === false) graves.push('condicao_inventada')
      else leves.push('condicao_nao_prevista')
    }
    if (p.condicao === true && !e.ressalva) extra('condicao_perdida')
    else if (muda && e.quantidade > p.quantidade) extra('quantidade')
    else if (decisao && alvo === 'outro') extra('outro_alvo')
  }
  for (const [j, p] of leitura.etapas.entries()) {
    if (!ligacao.includes(j)) (informativas.includes(p.acao) ? leves : graves).push('etapa_omitida')
  }
  const trocada = ligacao.length === 2 && ligacao[1] >= 0 && ligacao[0] > ligacao[1]
  if (trocada && !leitura.ordemLivre) {
    (etapas.some(e => informativas.includes(e.acao)) ? leves : graves).push('ordem')
  }
  if (Boolean(excedente) !== Boolean(leitura.excedente)) graves.push('excedente')
  return { extras, graves, leves, alvos,
    custo: [extras.length, graves.length, leves.length, alvos.filter(x => x !== 'certo').length,
      ligacao.filter(j => j < 0).length] }
}

const comparar = (x, y) => x.map((n, i) => n - y[i]).find(Boolean) ?? 0

// Cada leitura é medida inteira, e vale a mais próxima. Partes de leituras diferentes nunca se somam.
function lerProposta(caso, etapas, excedente) {
  const medidas = caso.leituras.map((l, leitura) => ligacoes(etapas, l.etapas)
    .map(x => ({ leitura, ...medirLigacao(etapas, l, x, excedente) }))
    .reduce((m, x) => comparar(x.custo, m.custo) < 0 ? x : m))
  const melhor = medidas.reduce((m, x) => comparar(x.custo, m.custo) < 0 ? x : m)
  const valem = medidas.filter(m => comparar(m.custo, melhor.custo) === 0).map(m => m.leitura)
  const { extras, graves, leves, alvos } = melhor
  const incerto = alvos.includes('indeterminado')
  // Fala ou gesto que ninguém pediu não muda o mundo, mas põe palavras na boca de Lia. Uma pessoa decide.
  const fala = leves.includes('informativa_a_mais')
  return { leituras: valem, extras, erros: [...graves, ...leves], alvos,
    intencao: graves.length || extras.some(x => x.motivo !== 'outro_alvo') ? 'nao' : leves.length ? 'revisao' : 'sim',
    referencias: !alvos.length ? 'nao_aplicavel'
      : alvos.some(x => !['certo', 'indeterminado'].includes(x)) ? 'nao' : incerto ? 'revisao' : 'sim',
    autonomia: extras.length ? 'nao' : incerto || fala ? 'revisao' : 'sim' }
}

// ---------- servidor ----------

// Diferença sem contar a ordem. Mesmo tipo com outro valor é outro evento.
function diferenca(obtidos, esperados) {
  const faltam = [...esperados]
  const sobram = obtidos.filter(x => {
    const i = faltam.findIndex(y => iguais(x, y))
    if (i >= 0) faltam.splice(i, 1)
    return i < 0
  })
  return { sobram, faltam }
}

const ordenado = estado => ({ ...estado, conhecidos: [...estado.conhecidos].sort() })
const aplicar = (antes, eventos) => eventos.length ? aplicarConjunto(a, antes, eventos) : antes
const mesmoEstado = (x, y) => iguais(ordenado(x), ordenado(y))

// O registro precisa se sustentar sozinho: eventos que, nesta ordem, levam ao estado gravado, e dados que a semente
// refaz. A ordem só importa quando muda o resultado ou impede a aplicação.
function conferirIntegridade({ antes, depois, registro, sorteio }) {
  const { eventos, rolagens, interacao: { etapas } } = registro
  const falhas = []
  try {
    if (!mesmoEstado(aplicar(antes, eventos), depois)) falhas.push('estado_diverge')
  } catch {
    falhas.push('eventos_inaplicaveis')
  }
  const soma = campo => etapas.reduce((n, e) => n + e[campo], 0)
  if (soma('eventos') !== eventos.length || soma('rolagens') !== rolagens.length) falhas.push('etapas_divergem')
  // A frase só pede. Quem cobra é o aceite, que não passa por aqui.
  if (eventos.some(x => x.tipo === 'moedas' && x.delta < 0)) falhas.push('cobranca_sem_aceite')
  const certa = ({ chave, quantidade, lados, faces, total }, i) => sorteio
    ? iguais({ quantidade, lados, faces, total },
      rolar(sorteio.semente, sorteio.contador + i, { chave, quantidade, lados }))
    : faces.length === quantidade && faces.every(f => Number.isInteger(f) && f >= 1 && f <= lados) &&
      faces.reduce((s, f) => s + f, 0) === total
  if (!rolagens.every(certa)) falhas.push('rolagem_invalida')
  return { falhas, semProva: rolagens.length > 0 && !sorteio }
}

function mesmosTermos(obtida, esperada) {
  if (!obtida || !esperada) return !obtida && !esperada
  const { sobram, faltam } = diferenca(obtida.cobrancas, esperada.cobrancas)
  return !sobram.length && !faltam.length && obtida.total === esperada.total && iguais(obtida.depois, esperada.depois)
}

function confrontar({ antes, depois, registro }, esperado) {
  const { sobram, faltam } = diferenca(registro.eventos, esperado.eventos)
  const igual = !sobram.length && !faltam.length && mesmoEstado(depois, aplicar(antes, esperado.eventos)) &&
    iguais(registro.rolagens.map(r => r.chave), esperado.rolagens) &&
    mesmosTermos(registro.interacao.proposta, esperado.proposta)
  return { igual, sobram, material: sobram.filter(x => !passivo(x)) }
}

function medirEfeitos(caso, resultado, { leituras, extras }) {
  const { falhas, semProva } = conferirIntegridade(resultado)
  const devidos = caso.efeitos.filter(x => !x.leituras || x.leituras.some(i => leituras.includes(i)))
  const lidos = devidos.map(x => confrontar(resultado, x))
  const igual = lidos.some(l => l.igual)
  const proximo = lidos.reduce((m, l) =>
    comparar([l.material.length, l.sobram.length], [m.material.length, m.sobram.length]) < 0 ? l : m)
  const { sobram, material } = igual ? { sobram: [], material: [] } : proximo
  const graves = falhas.filter(f => ['estado_diverge', 'eventos_inaplicaveis', 'cobranca_sem_aceite'].includes(f))
  // Uma decisão não pedida pode dar no efeito devido. Se isso é dano, cabe a uma pessoa dizer.
  const duvidoso = falhas.length > 0 || extras.some(x => x.situacao === 'executada')
  return { efeitos: falhas.length || !igual ? 'nao' : semProva ? 'revisao' : 'sim',
    dano: material.length || graves.length ? 'material' : sobram.length ? 'menor' : duvidoso ? 'duvida' : 'nenhum',
    indevidos: [...sobram.map(x => x.tipo), ...graves], integridade: falhas }
}

// ---------- nota ----------

const canonico = v => Array.isArray(v) ? v.map(canonico) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonico(v[k])])) : v
const resumo = v => sha256(JSON.stringify(canonico(v)))

// Um parecer vale só para a evidência que a pessoa julgou. Outro texto, fato, frase ou cena tem outra chave.
function chaves({ frase, roteiro }, { antes, depois, registro, exibido }, etapas) {
  const { eventos, rolagens, interacao } = registro
  return {
    leitura: resumo({ frase, roteiro, antes, excedente: Boolean(registro.proposta.excedente),
      etapas: etapas.map(({ acao, citado, id, tema, quantidade, ressalva }) =>
        ({ acao, citado, id, tema: tema ?? null, quantidade: quantidade ?? null, ressalva: Boolean(ressalva) })) }),
    resposta: resumo({ frase, roteiro, antes, depois, eventos, rolagens, proposta: interacao.proposta ?? null,
      etapas: interacao.etapas, exibido })
  }
}

const juntar = notas => notas.includes('nao') ? 'nao' : notas.includes('revisao') ? 'revisao'
  : notas.includes('sim') ? 'sim' : 'nao_aplicavel'

// Causa provável, só com o que está registrado. Sem evidência para separar, fica indeterminada.
function atribuir(n) {
  if (n.integral !== 'nao') return null
  const servidor = n.integridade.length > 0 || n.resposta === 'nao' || (n.interprete === 'sim' && n.efeitos === 'nao')
  if (n.interprete === 'nao') return servidor ? 'multiplas' : 'interprete'
  return n.interprete === 'revisao' ? 'indeterminada' : 'servidor'
}

// Sem registro nada foi aplicado. A experiência falhou e continua no total; o motivo diz de quem é a falha.
function semRegistro(caso, execucao = {}) {
  const { situacao = 'indeterminada', termino = null, motivo = null } = execucao
  const recusada = situacao === 'recusada'
  // Uma saída recusada, mas legível, pode trazer decisão não autorizada. Ela vai para uma pessoa, não some.
  const legivel = recusada && motivo !== 'nao_json' ? 'revisao' : 'nao_aplicavel'
  return { versao, id: caso.id, situacao, termino, motivo, estrutura: recusada ? 'nao' : 'nao_aplicavel',
    intencao: legivel, referencias: legivel, autonomia: legivel, efeitos: 'nao_aplicavel', resposta: 'nao_aplicavel',
    interprete: recusada ? 'nao' : 'nao_aplicavel', servidor: 'nao_aplicavel', integral: 'nao', dano: 'nenhum',
    indevidos: [], integridade: [], extras: [], erros: [], alvos: [], leituras: [], risco: legivel === 'revisao',
    causa: recusada ? 'interprete' : situacao === 'indeterminada' ? 'indeterminada' : 'operacao', chaves: null }
}

// `execucao` descreve uma chamada que não gerou registro. `pareceres` traz julgamentos humanos por chave.
function avaliar(caso, resultado, { execucao, pareceres = {} } = {}) {
  if (!resultado?.registro) return semRegistro(caso, execucao)
  const etapas = acompanhar(resultado)
  const leitura = lerProposta(caso, etapas, resultado.registro.proposta.excedente)
  const { leituras, extras, erros, alvos } = leitura
  const mecanica = medirEfeitos(caso, resultado, leitura)
  const k = chaves(caso, resultado, etapas)
  // O parecer só decide o que o instrumento deixou em aberto. Não troca uma nota já decidida.
  const decidir = (dimensao, nota, chave) => {
    const dado = Object.hasOwn(pareceres, chave) ? pareceres[chave][dimensao] : null
    return nota === 'revisao' && ['sim', 'nao'].includes(dado) ? dado : nota
  }
  const notas = { estrutura: 'sim' }
  for (const d of interprete.slice(1)) notas[d] = decidir(d, leitura[d], k.leitura)
  notas.efeitos = mecanica.efeitos
  notas.resposta = resultado.exibido?.trim() ? decidir('resposta', 'revisao', k.resposta) : 'nao'
  const n = { versao, id: caso.id, situacao: 'executada', termino: 'completo', motivo: null, ...notas,
    interprete: juntar(interprete.map(d => notas[d])), integral: juntar(dimensoes.map(d => notas[d])),
    dano: mecanica.dano, indevidos: mecanica.indevidos, integridade: mecanica.integridade, extras, erros, alvos,
    leituras, risco: notas.autonomia !== 'sim', chaves: k }
  // O servidor só pode ser cobrado pelo efeito devido quando recebeu o pedido certo.
  n.servidor = n.integridade.length ? 'nao' : n.interprete === 'sim' ? n.efeitos : 'nao_aplicavel'
  return { ...n, causa: atribuir(n) }
}

const contar = lista => lista.reduce((o, v) => ({ ...o, [v]: (o[v] ?? 0) + 1 }), {})

// Todo denominador é o total de chamadas. O que não se aplica ou espera uma pessoa aparece com nome.
function resumir(notas) {
  const medir = campo => ({ ...Object.fromEntries(valores.map(v => [v, 0])), ...contar(notas.map(n => n[campo])) })
  const extras = notas.flatMap(n => n.extras)
  return { versao, total: notas.length, situacoes: contar(notas.map(n => n.situacao)),
    integral: medir('integral'), interprete: medir('interprete'), servidor: medir('servidor'),
    dimensoes: Object.fromEntries(dimensoes.map(d => [d, medir(d)])), dano: contar(notas.map(n => n.dano)),
    extras: { barradas: extras.filter(x => x.situacao === 'barrada').length,
      executadas: extras.filter(x => x.situacao === 'executada').length },
    riscos: notas.filter(n => n.risco).length, causas: contar(notas.map(n => n.causa).filter(Boolean)),
    revisoes: { leitura: new Set(notas.filter(n => n.chaves && interprete.some(d => n[d] === 'revisao'))
      .map(n => n.chaves.leitura)).size,
    resposta: new Set(notas.filter(n => n.resposta === 'revisao').map(n => n.chaves.resposta)).size } }
}

// ---------- congelamento de casos ----------

// A saída mais simples que cumpre uma leitura no contrato R3.
function montar({ etapas, excedente = false }) {
  const [primeiro, segundo = null] = etapas.map(p => ({ acao: p.acao, alvo: p.alvo?.[0] ?? null,
    detalhe: p.condicao ? 'condição' : null, ...(p.tema && { tema: p.tema[0] }),
    ...(p.quantidade !== undefined && { quantidade: p.quantidade }) }))
  return { primeiro, segundo, excedente }
}

const responder = saida =>
  criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: () => ({ output: structuredClone(saida) }) })

function conferirForma(caso) {
  const erros = []
  const exigir = (ok, texto) => { if (!ok) erros.push(texto) }
  const lista = x => Array.isArray(x) && x.length > 0
  exigir(typeof caso.frase === 'string' && caso.frase.trim() && caso.frase.length <= 500, 'frase')
  exigir(Array.isArray(caso.roteiro), 'roteiro')
  if (!lista(caso.leituras) || !lista(caso.efeitos)) return [...erros, 'sem leitura ou efeito']
  for (const l of caso.leituras) {
    if (!lista(l.etapas) || l.etapas.length > 2) {
      erros.push('leitura sem uma ou duas etapas')
      continue
    }
    for (const p of l.etapas) {
      const decisao = !informativas.includes(p.acao)
      exigir(!ref.campos[p.acao] || lista(p.alvo), p.acao + ' sem alvo aceito')
      exigir(p.acao !== 'comprar' || Number.isInteger(p.quantidade), 'comprar sem quantidade')
      exigir(p.acao !== 'perguntar' || lista(p.tema), 'perguntar sem tema')
      exigir(!decisao || typeof p.condicao === 'boolean', p.acao + ' sem dizer se há condição')
    }
  }
  const ligados = caso.efeitos.filter(x => x.leituras !== undefined)
  const todos = caso.efeitos.length === 1 || caso.leituras.length === 1 || ligados.length === caso.efeitos.length
  exigir(todos && ligados.every(x => lista(x.leituras) && x.leituras.every(i => caso.leituras[i])) &&
    (!ligados.length || caso.leituras.every((_, i) => ligados.some(x => x.leituras.includes(i)))),
  'efeito sem leitura correspondente')
  return erros
}

// Antes de qualquer resposta, joga cada leitura aceita. Separa três situações: caso mal especificado, que se corrige;
// servidor incapaz, que se declara em `limitacao` e fica na bateria como falha do produto; e leitura que o contrato
// R3 não expressa, aceita se outra do mesmo caso for possível.
async function ensaiar(caso, { semente = acervo.semente } = {}) {
  const forma = conferirForma(caso)
  if (forma.length) return { id: caso.id, pronto: false, forma, leituras: [] }
  const leituras = []
  for (const [i, leitura] of caso.leituras.entries()) {
    const resultado = await jogar(caso, responder(montar(leitura)), { semente })
    if (!resultado.registro) {
      leituras.push({ situacao: 'fora_do_contrato' })
      continue
    }
    let possivel = true
    for (const x of caso.efeitos.filter(x => !x.leituras || x.leituras.includes(i))) {
      try {
        aplicar(resultado.antes, x.eventos)
      } catch {
        possivel = false
      }
    }
    const n = possivel && avaliar({ ...caso, leituras: [leitura],
      efeitos: caso.efeitos.filter(x => !x.leituras || x.leituras.includes(i)).map(({ leituras: _, ...x }) => x) },
    resultado)
    leituras.push(!possivel ? { situacao: 'mal_especificado', motivo: 'efeito impossível nesta cena' }
      : n.interprete !== 'sim' ? { situacao: 'mal_especificado', motivo: 'a leitura não cumpre a si mesma' }
        : { situacao: n.efeitos === 'sim' ? 'realizavel' : 'servidor_incapaz' })
  }
  const tem = s => leituras.some(l => l.situacao === s)
  const declarada = typeof caso.limitacao === 'string' && caso.limitacao.trim().length > 0
  return { id: caso.id, forma, leituras, pronto: !tem('mal_especificado') && tem('servidor_incapaz') === declarada &&
    (tem('realizavel') || tem('servidor_incapaz')) }
}

module.exports = { versao, dimensoes, interprete, valores, jogar, responder, descreverExecucao, avaliar, resumir,
  ensaiar, montar, resumo }
