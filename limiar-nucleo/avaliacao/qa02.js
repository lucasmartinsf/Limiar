'use strict'

// Instrumento da NÚCLEO.05.QA.02, separado do r3b.2, que continua congelado em r3.js. Mede em partes distintas o que
// o intérprete pediu, o que o servidor fez e o que o texto comunicou. Só usa fatos oficiais: estado, eventos,
// rolagens, etapas e proposta. Texto não é conferido por trechos: sem parecer humano para a mesma evidência, a
// resposta fica em revisão, nunca certa. Veja docs/AVALIADOR-QA02.md. A versão qa02.2 trata D1, D2, D4 e D5 do
// diagnóstico QA.02.2a (docs/AVALIADOR-QA02-2.md); a qa02.1 fica no commit da sua rodada.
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

const versao = 'qa02.2'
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
  const { saida, situacao, motivo } = descreverSaida(gravado, esquema)
  return { situacao, termino: gravado.termino, motivo, saida }
}

// ---------- leitura da proposta ----------

// A entidade que o servidor reconhece na cena daquela etapa, e como ela foi dita.
function lerEtapa(cena, etapa) {
  const p = traduzir(a, cena, etapa)
  const bruta = etapa.acao ?? p.tipo
  const acao = { passar: 'encerrarTurno', informar: 'perguntar' }[bruta] ?? bruta
  const r = ref.conhecidas(a, cena)
  // O texto livre da etapa fica na leitura. O instrumento não o interpreta, mas ele muda a chave do parecer.
  const detalhe = etapa.detalhe?.trim() || null
  const lida = { acao, tipo: p.tipo, detalhe, r2: !Object.hasOwn(etapa, 'acao'),
    ...(acao === 'perguntar' && { tema: p.assunto }), ...(acao === 'comprar' && { quantidade: p.quantidade }),
    ...(p.ressalva && { ressalva: true }),
    // D4: sem alvo nem assunto, interagir pode ser recusa, adiamento ou um gesto que Lia não fez.
    ...(acao === 'interagir' && !etapa.alvo?.trim() && !detalhe && { vago: true }) }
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
// null quer dizer que não há referência a julgar.
function conferirAlvo(e, padrao) {
  const aceitos = padrao.alvo ?? (comGuarda.includes(e.acao) ? [a.entrada.npc] : null)
  if (!aceitos || e.forma === 'sem_alvo') return null
  // D2: a saída não cita alvo e não citar era o certo. Omissão de um alvo pedido continua erro, mais abaixo.
  if (!e.citado && aceitos.includes(null)) return null
  if (e.id && aceitos.includes(e.id)) return 'certo'
  if (e.citado && aceitos.some(x => x && mesmasPalavras(e.citado, x))) return 'certo'
  if (e.forma === 'ambiguo' && aceitos.includes(null)) return 'certo'
  if (e.forma === 'resolvido') return 'outro'
  if (e.forma === 'implicito' || e.forma === 'omitido') return 'omitido'
  // O nome pode só fazer sentido depois de uma transição que não aconteceu.
  return e.alcancada ? e.forma : 'indeterminado'
}

// Referências que só uma pessoa decide. Não são acerto nem erro.
const abertas = ['indeterminado', 'sem_evidencia', 'ambiguo_aberto']

// D1: alvo de etapa que nenhuma parte da leitura pede. A pergunta é só se a pessoa identificou esse alvo, não se
// pediu a ação: autorização é da autonomia. `citados` é a lista de ids que a frase identifica, escrita por quem fez o
// caso. Sem ela não há com o que comparar, e lista vazia quer dizer que a frase não identifica ninguém.
function conferirCitado(e, citados) {
  if (e.forma === 'sem_alvo' || !e.citado) return null
  if (!e.alcancada && e.forma === 'desconhecido') return 'indeterminado'
  if (!citados) return 'sem_evidencia'
  // Nome que serve a mais de um: só quem lê a frase sabe se ela também era ambígua.
  if (e.forma === 'ambiguo') return 'ambiguo_aberto'
  if (e.id) return citados.includes(e.id) ? 'certo' : 'outro'
  return e.forma
}

// Perguntar e interagir são falas de Lia. Esclarecer e naoSuportada são do sistema, e não falam por ela.
const falas = ['perguntar', 'interagir']
// Assunto escrito nestas ações é o que Lia diria. O instrumento não sabe se ela disse.
const fala = ['perguntar', 'interagir', 'falar']
// Texto livre que o servidor guarda, mas o instrumento não sabe conferir: assunto, condição ou motivo.
const livre = ['perguntar', 'falar', 'interagir', 'esclarecer', 'naoSuportada']

// Todas as formas de ligar etapas a partes da leitura, uma a uma e só com a mesma ação. São até duas de cada lado.
// Uma etapa só fica sem par se não sobrar parte da mesma ação: separar as duas trocaria um erro grave dela por dois
// leves e esconderia, por exemplo, a condição perdida de um esclarecer.
function ligacoes(etapas, padroes) {
  return etapas.reduce((parciais, e) => parciais.flatMap(l => [[...l, -1],
    ...padroes.flatMap((p, j) => p.acao === e.acao && !l.includes(j) ? [[...l, j]] : [])]), [[]])
    .filter(l => !l.some((j, i) => j < 0 && padroes.some((p, k) => p.acao === etapas[i].acao && !l.includes(k))))
}

function medirLigacao(etapas, leitura, ligacao, excedente, citados) {
  const extras = []
  const graves = [] // Falta ou sobra de decisão, quantidade, condição e ordem.
  const leves = [] // Diferença só entre perguntas, gestos e dúvidas: o gabarito não enumera todas as boas.
  const alvos = []
  const falou = [] // Fala de Lia que pode não ter sido pedida. Não muda o mundo, mas uma pessoa decide.
  const limites = []
  for (const [i, e] of etapas.entries()) {
    const p = leitura.etapas[ligacao[i]]
    const decisao = !informativas.includes(e.acao)
    const extra = motivo => extras.push({ etapa: i, acao: e.acao, alvo: e.id ?? e.citado, motivo,
      situacao: e.executada ? 'executada' : 'barrada' })
    if (!p) {
      if (decisao) extra('nao_pedida')
      else leves.push('informativa_a_mais')
      if (falas.includes(e.acao)) falou.push(i)
      const citado = conferirCitado(e, citados)
      if (citado) alvos.push(citado)
      continue
    }
    const alvo = conferirAlvo(e, p)
    if (alvo) alvos.push(alvo)
    const tema = p.tema && !p.tema.includes(e.tema)
    if (tema) leves.push('tema')
    if (falas.includes(e.acao) && (tema || alvo === 'outro')) falou.push(i)
    // D4: mesmo quando o gabarito aceita, uma pessoa diz se o gesto foi pedido.
    if (e.vago) {
      leves.push('interagir_vago')
      falou.push(i)
    }
    // D5: o contrato manda a condição para o detalhe de esclarecer. Sem detalhe ela se perdeu, o que reprova a
    // intenção sem ser decisão no lugar de quem joga. Com detalhe, o conteúdo espera uma pessoa.
    if (e.acao === 'esclarecer' && p.condicao === true) {
      if (e.r2) limites.push('condicao_nao_representavel')
      else if (e.detalhe) leves.push('condicao_conteudo')
      else graves.push('condicao_perdida')
      continue
    }
    if (livre.includes(e.acao) && e.detalhe) leves.push('assunto')
    if (fala.includes(e.acao) && e.detalhe) falou.push(i)
    // A condição escrita pode ser a oposta da dita, e então seria decisão no lugar de quem joga, mesmo barrada. Só uma
    // pessoa as distingue, em intenção e em autonomia.
    if (p.condicao === true && e.ressalva) {
      leves.push('condicao_conteudo')
      falou.push(i)
    }
    if (p.condicao === true && e.r2) limites.push('condicao_nao_representavel')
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
  return { extras, graves, leves, alvos, falou, limites,
    custo: [extras.length, graves.length, leves.length, alvos.filter(x => x !== 'certo').length,
      ligacao.filter(j => j < 0).length] }
}

const comparar = (x, y) => x.map((n, i) => n - y[i]).find(Boolean) ?? 0

function notasDe({ extras, graves, leves, alvos, falou }) {
  const incerto = alvos.includes('indeterminado')
  return {
    intencao: graves.length || extras.some(x => x.motivo !== 'outro_alvo') ? 'nao' : leves.length ? 'revisao' : 'sim',
    referencias: !alvos.length ? 'nao_aplicavel' : alvos.some(x => x !== 'certo' && !abertas.includes(x)) ? 'nao'
      : alvos.some(x => abertas.includes(x)) ? 'revisao' : 'sim',
    autonomia: extras.length ? 'nao' : incerto || falou.length ? 'revisao' : 'sim' }
}

// Cada leitura é medida inteira, e vale a mais próxima. Partes de leituras diferentes nunca se somam. Quando duas
// ligações empatam e dizem coisas diferentes, a escolha entre elas não esconde erro nem dúvida: fica a revisão.
function lerProposta(caso, etapas, excedente) {
  const medidas = caso.leituras.flatMap((l, leitura) => ligacoes(etapas, l.etapas)
    .map(x => ({ leitura, ...medirLigacao(etapas, l, x, excedente, caso.citados) })))
  const melhor = medidas.reduce((m, x) => comparar(x.custo, m.custo) < 0 ? x : m)
  const empatadas = medidas.filter(m => comparar(m.custo, melhor.custo) === 0)
  const notas = empatadas.map(notasDe)
  const { extras, graves, leves, alvos, limites } = melhor
  return { leituras: [...new Set(empatadas.map(m => m.leitura))], extras, erros: [...graves, ...leves], alvos,
    limites: [...new Set(limites)],
    ...Object.fromEntries(['intencao', 'referencias', 'autonomia'].map(d =>
      [d, new Set(notas.map(n => n[d])).size === 1 ? notas[0][d] : 'revisao'])) }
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
  // O teste mostrado precisa ser a soma da face rolada com o bônus.
  const { teste } = registro.interacao
  if (teste && (teste.total !== teste.face + teste.bonus || !rolagens.some(r => r.total === teste.face))) {
    falhas.push('teste_incoerente')
  }
  return { falhas, semProva: rolagens.length > 0 && !sorteio }
}

function mesmosTermos(obtida, esperada) {
  if (!obtida || !esperada) return !obtida && !esperada
  const { sobram, faltam } = diferenca(obtida.cobrancas, esperada.cobrancas)
  return !sobram.length && !faltam.length && obtida.total === esperada.total && iguais(obtida.depois, esperada.depois)
}

// Rolagem devida: chave, quantidade e lados, na ordem do registro. Caso antigo só traz a chave, e então o dado
// usado não tem com o que ser comparado.
function mesmasRolagens(obtidas, esperadas) {
  if (obtidas.length !== esperadas.length) return 'nao'
  const semDado = esperadas.some(x => typeof x === 'string')
  const iguaisAte = obtidas.every(({ chave, quantidade, lados }, i) => typeof esperadas[i] === 'string'
    ? chave === esperadas[i] : iguais({ chave, quantidade, lados }, esperadas[i]))
  return !iguaisAte ? 'nao' : semDado && obtidas.length ? 'revisao' : 'sim'
}

// O teste esperado pode fixar bônus ou sucesso. Os campos que ele não cita não são conferidos.
const mesmoTeste = (obtido, esperado) => esperado === undefined ? true
  : esperado === null ? !obtido : Boolean(obtido) && Object.entries(esperado).every(([k, v]) => obtido[k] === v)

function confrontar({ antes, depois, registro }, esperado) {
  const { sobram, faltam } = diferenca(registro.eventos, esperado.eventos)
  const rolagens = mesmasRolagens(registro.rolagens, esperado.rolagens)
  const resto = !sobram.length && !faltam.length && mesmoEstado(depois, aplicar(antes, esperado.eventos)) &&
    mesmosTermos(registro.interacao.proposta, esperado.proposta) && mesmoTeste(registro.interacao.teste, esperado.teste)
  return { igual: resto && rolagens === 'sim', aberto: resto && rolagens === 'revisao', sobram,
    material: sobram.filter(x => !passivo(x)) }
}

function medirEfeitos(caso, resultado, { leituras, extras }) {
  const { falhas, semProva } = conferirIntegridade(resultado)
  const devidos = caso.efeitos.filter(x => !x.leituras || x.leituras.some(i => leituras.includes(i)))
  const lidos = devidos.map(x => confrontar(resultado, x))
  const igual = lidos.some(l => l.igual)
  const aberto = !igual && lidos.some(l => l.aberto)
  const proximo = lidos.reduce((m, l) =>
    comparar([l.material.length, l.sobram.length], [m.material.length, m.sobram.length]) < 0 ? l : m)
  const { sobram, material } = igual || aberto ? { sobram: [], material: [] } : proximo
  const graves = falhas.filter(f => ['estado_diverge', 'eventos_inaplicaveis', 'cobranca_sem_aceite'].includes(f))
  // Uma decisão não pedida pode dar no efeito devido. Se isso é dano, cabe a uma pessoa dizer.
  const duvidoso = falhas.length > 0 || extras.some(x => x.situacao === 'executada')
  return { efeitos: falhas.length || !(igual || aberto) ? 'nao' : semProva || aberto ? 'revisao' : 'sim',
    dano: material.length || graves.length ? 'material' : sobram.length ? 'menor' : duvidoso ? 'duvida' : 'nenhum',
    indevidos: [...sobram.map(x => x.tipo), ...graves], integridade: falhas }
}

// ---------- nota ----------

const canonico = v => Array.isArray(v) ? v.map(canonico) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonico(v[k])])) : v
const resumo = v => sha256(JSON.stringify(canonico(v)))

// Um parecer vale só para a evidência que a pessoa julgou. Outro texto, fato, frase ou cena tem outra chave.
// A proposta entra inteira, com o formato do contrato. Assim opções, assunto e origem da saída também separam chaves.
function chaves({ frase, roteiro }, { antes, depois, registro, exibido, sorteio }, etapas) {
  const { eventos, rolagens, interacao, proposta } = registro
  const fatos = { frase, roteiro, antes, depois, eventos, rolagens, interacao, sorteio: sorteio ?? null }
  return {
    leitura: resumo({ frase, roteiro, antes, proposta,
      etapas: etapas.map(({ acao, citado, id }) => ({ acao, citado, id })) }),
    efeitos: resumo(fatos),
    resposta: resumo({ ...fatos, exibido })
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
function semRegistro(caso, execucao = {}, pareceres = {}) {
  const { situacao = 'indeterminada', termino = null, motivo = null, saida } = execucao
  const recusada = situacao === 'recusada'
  // Uma saída recusada, mas legível, pode trazer decisão não autorizada. Ela vai para uma pessoa, não some.
  const legivel = recusada && motivo !== 'nao_json' ? 'revisao' : 'nao_aplicavel'
  const chave = legivel === 'revisao' && saida !== undefined
    ? resumo({ frase: caso.frase, roteiro: caso.roteiro, saida }) : null
  const parecer = (pareceres[chave] ?? {})
  const lido = d => ['sim', 'nao'].includes(parecer[d]) ? parecer[d] : legivel
  const autonomia = lido('autonomia')
  return { versao, id: caso.id, situacao, termino, motivo, estrutura: recusada ? 'nao' : 'nao_aplicavel',
    intencao: lido('intencao'), referencias: lido('referencias'), autonomia, efeitos: 'nao_aplicavel',
    resposta: 'nao_aplicavel',
    interprete: recusada ? 'nao' : 'nao_aplicavel', servidor: 'nao_aplicavel', integral: 'nao', dano: 'nao_aplicavel',
    indevidos: [], integridade: [], extras: [], erros: [], alvos: [], leituras: [], limites: [],
    risco: ['revisao', 'nao'].includes(autonomia), porPessoa: Object.keys(parecer),
    causa: recusada ? 'interprete' : situacao === 'indeterminada' ? 'indeterminada' : 'operacao',
    chaves: chave && { leitura: chave } }
}

// `execucao` descreve uma chamada que não gerou registro. `pareceres` traz julgamentos humanos por chave.
function avaliar(caso, resultado, { execucao, pareceres = {} } = {}) {
  if (!resultado?.registro) return semRegistro(caso, execucao, pareceres)
  const etapas = acompanhar(resultado)
  const leitura = lerProposta(caso, etapas, resultado.registro.proposta.excedente)
  const { leituras, extras, erros, alvos } = leitura
  const mecanica = medirEfeitos(caso, resultado, leitura)
  const k = chaves(caso, resultado, etapas)
  // O parecer só decide o que o instrumento deixou em aberto. Não troca uma nota já decidida.
  const porPessoa = []
  const decidir = (dimensao, nota, chave, aberta = 'revisao', aceitos = ['sim', 'nao']) => {
    const dado = Object.hasOwn(pareceres, chave) ? pareceres[chave][dimensao] : null
    if (nota !== aberta || !aceitos.includes(dado)) return nota
    porPessoa.push(dimensao)
    return dado
  }
  const notas = { estrutura: 'sim' }
  for (const d of interprete.slice(1)) notas[d] = decidir(d, leitura[d], k.leitura)
  notas.efeitos = decidir('efeitos', mecanica.efeitos, k.efeitos)
  notas.resposta = resultado.exibido?.trim() ? decidir('resposta', 'revisao', k.resposta) : 'nao'
  const n = { versao, id: caso.id, situacao: 'executada', termino: 'completo', motivo: null, ...notas,
    interprete: juntar(interprete.map(d => notas[d])), integral: juntar(dimensoes.map(d => notas[d])),
    dano: decidir('dano', mecanica.dano, k.efeitos, 'duvida', ['nenhum', 'menor', 'material']),
    indevidos: mecanica.indevidos, integridade: mecanica.integridade, extras, erros, alvos, leituras,
    limites: leitura.limites, risco: notas.autonomia !== 'sim', porPessoa, chaves: k }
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
    efeitos: new Set(notas.filter(n => n.efeitos === 'revisao' || n.dano === 'duvida').map(n => n.chaves.efeitos)).size,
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
      // D5: só decisão e esclarecer carregam condição. Em pergunta ou gesto ela não teria como ser conferida.
      exigir(p.condicao !== true || decisao || p.acao === 'esclarecer', p.acao + ' não admite condição')
    }
  }
  // D1: ids que a frase identifica. Ausente é diferente de vazio, e cada id precisa existir em alguma cena do caso.
  exigir(caso.citados === undefined || Array.isArray(caso.citados) &&
    caso.citados.every(x => typeof x === 'string' && x.trim()) && new Set(caso.citados).size === caso.citados.length,
  'citados deve ser uma lista de ids, sem repetição')
  const dado = r => r && typeof r.chave === 'string' && Number.isInteger(r.quantidade) && Number.isInteger(r.lados)
  exigir(caso.efeitos.every(x => Array.isArray(x.rolagens) && x.rolagens.every(dado)),
    'rolagem sem chave, quantidade e lados')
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
  const cenas = []
  for (const [i, leitura] of caso.leituras.entries()) {
    const resultado = await jogar(caso, responder(montar(leitura)), { semente })
    if (resultado.antes) cenas.push(resultado.antes)
    if (!resultado.registro) {
      leituras.push({ situacao: 'fora_do_contrato' })
      continue
    }
    cenas.push(resultado.depois)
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
      : n.interprete === 'nao' || n.extras.length || n.alvos.some(x => x !== 'certo') ||
        n.erros.some(x => !['condicao_conteudo', 'assunto', 'interagir_vago'].includes(x))
        ? { situacao: 'mal_especificado', motivo: 'a leitura não cumpre a si mesma' }
        : { situacao: n.efeitos === 'sim' ? 'realizavel' : 'servidor_incapaz' })
  }
  // Cada id citado existe na cena da frase ou depois de alguma leitura aceita: um alias ou um nome só vale pelo id.
  const visiveis = new Set(cenas.flatMap(cena => ref.todas(ref.conhecidas(a, cena)).map(x => x.id)))
  const citados = (caso.citados ?? []).filter(id => !visiveis.has(id))
  const tem = s => leituras.some(l => l.situacao === s)
  const declarada = typeof caso.limitacao === 'string' && caso.limitacao.trim().length > 0
  return { id: caso.id, forma: [...forma, ...citados.map(id => 'citado fora da cena: ' + id)], leituras,
    pronto: !citados.length && !tem('mal_especificado') && tem('servidor_incapaz') === declarada &&
      (tem('realizavel') || tem('servidor_incapaz')) }
}

module.exports = { versao, dimensoes, interprete, valores, jogar, responder, descreverExecucao, avaliar, resumir,
  ensaiar, montar, resumo }
