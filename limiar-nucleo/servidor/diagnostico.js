'use strict'

// NÚCLEO.QA.01. Exportação local, somente leitura, do diagnóstico de uma campanha após um playtest.
// O relatório é montado por allowlist: nada de estado, registro, proposta ou métrica é copiado por inteiro.
const fs = require('node:fs/promises')
const path = require('node:path')
const arquivos = require('./arquivos')
const { criarServico, ErroOperacao } = require('./campanhas')
const referencias = require('../nucleo/referencias')
const { assuntos, temas } = require('../nucleo/intencoes')

const VERSAO = 'diagnostico-qa01.2'
const LIMITE_REGISTROS = 16 * 1024 * 1024
const omitido = '[omitido]'

const tiposAcao = new Set(['mover', 'examinar', 'falar', 'persuadir', 'subornar', 'comprar', 'usar', 'descansar',
  'aceitar', 'entregar', 'aproximar', 'atacar', 'passar', 'folego', 'rolar', 'cancelar', 'informar', 'interagir',
  'esclarecer', 'naoSuportada', 'confirmar'])
// Resultados públicos das interações (acoes.resposta, combate e intencoes, contratos R1 e R2).
const resultados = new Set(['sucesso', 'falha', 'interacao', 'informacao', 'pendencia', 'esclarecimento',
  'confirmacao', 'naoSuportada'])
const situacoesGateway = new Set(['OK', 'INVALID', 'TIMEOUT', 'PROVIDER', 'CONFIG', 'AUTH', 'REJECTED', 'CANCELLED',
  'UNSUPPORTED', 'ORCAMENTO'])
const chavesTokens = ['input_tokens', 'output_tokens', 'cached_input_tokens', 'cache_write_tokens',
  'reasoning_output_tokens', 'total_tokens']
// Campo de referência de passos e botões e o tipo de entidade que ele aceita.
const camposId = { destino: 'locais', npc: 'npcs', item: 'itens', oferta: 'ofertas', missao: 'missoes',
  alvo: 'inimigos', sobre: 'todos' }

const limitacoes = [
  'Os registros do intérprete não trazem o ID da campanha. Por padrão nenhuma métrica é atribuída à campanha.',
  'Com escopo declarado, o vínculo é uma hipótese do mantenedor por ID de operação, não uma verificação.',
  'Registros sem operação no diário nunca são atribuídos, mesmo que sejam falhas desta campanha.',
  'Erros HTTP, repetições atendidas pelo cache, tempo de sessão e latência de botões não são registrados.',
  'Repetições idempotentes não criam entrada no diário e não aparecem como novas operações.',
  'Efeitos privados (flags, atitudes, posição de NPCs, estado de encontros, PV e dano de inimigos) são omitidos.',
  'Rolagens aparecem só como indicação; faces apenas quando o teste foi exibido ao jogador.',
  'Custos somam somente registros correlacionados e não equivalem ao consumo total da sessão.',
  'Um aceite, por botão ou pela lista fechada, não chama o intérprete; a métrica dele consta como não aplicável.',
  'O narrador não está integrado ao gameplay; não há prosa gerada a diagnosticar.'
]

const avisoTexto = 'Este relatório inclui textos livres digitados ou exibidos durante a sessão. Eles podem conter ' +
  'dados pessoais ou segredos. Nada foi anonimizado automaticamente: revise o arquivo antes de compartilhar.'

const inteiro = n => Number.isSafeInteger(n)
const numero = n => typeof n === 'number' && Number.isFinite(n) && n >= 0
const textoCurto = (t, max = 500) => typeof t === 'string' ? t.slice(0, max) : null

class ErroDiagnostico extends Error {}

// IDs de conteúdo por tipo e o subconjunto que já foi revelado ao jogador nesta campanha.
function catalogo(a, c) {
  const porTipo = {
    locais: new Set(a.locais.map(l => l.id)), npcs: new Set(a.npcs.map(n => n.id)),
    itens: new Set(a.itens.map(i => i.id)), ofertas: new Set(a.comercio.ofertas.map(o => o.id)),
    missoes: new Set(Object.keys(a.missoes)),
    inimigos: new Set(Object.values(a.encontros).flatMap(m => m.inimigos.map(i => i.id)))
  }
  const reveladas = new Set(referencias.todas(referencias.conhecidas(a, c.estado)).map(x => x.id))
  for (const r of c.diario) {
    // Só campos de eventos públicos. Eventos privados (moverNpc, flags, encontros) nunca revelam IDs.
    for (const e of Array.isArray(r.eventos) ? r.eventos : []) {
      const campo = { mover: 'local', descobrir: 'local', inventario: 'item', equipar: 'item', missao: 'id',
        aproximar: 'inimigo', danoInimigo: 'id' }[e?.tipo]
      if (campo && typeof e[campo] === 'string') reveladas.add(e[campo])
      if (e?.tipo === 'iniciarCombate') a.encontros[e.id]?.inimigos.forEach(i => reveladas.add(i.id))
    }
    for (const t of Array.isArray(r.interacao?.termos) ? r.interacao.termos : []) reveladas.add(t?.oferta)
  }
  return (tipo, id) => {
    if (id === null) return null
    const conjunto = tipo === 'todos' ? Object.values(porTipo).find(s => s.has(id)) : porTipo[tipo]
    return typeof id === 'string' && conjunto?.has(id) && reveladas.has(id) ? id : omitido
  }
}

// Ação de botão ou passo de proposta, por campos conhecidos. Referências livres só no modo texto.
function passo(p, id, comTexto) {
  if (!p || typeof p !== 'object') return { tipo: omitido }
  const saida = { tipo: tiposAcao.has(p.tipo) ? p.tipo : omitido }
  for (const [campo, tipo] of Object.entries(camposId)) {
    if (Object.hasOwn(p, campo)) saida[campo] = id(tipo, p[campo])
  }
  if (Object.hasOwn(p, 'assunto')) {
    saida.assunto = assuntos.includes(p.assunto) || temas.includes(p.assunto) ? p.assunto : omitido
  }
  for (const campo of ['quantidade', 'total']) {
    if (Object.hasOwn(p, campo)) saida[campo] = p[campo] === null ? null : inteiro(p[campo]) ? p[campo] : omitido
  }
  if (Array.isArray(p.opcoes)) saida.opcoes = p.opcoes.slice(0, 8).map(x => id('todos', x))
  if (Object.hasOwn(p, 'referencia')) {
    const livre = typeof p.referencia === 'string'
    saida.referencia = !livre ? null : comTexto ? textoCurto(p.referencia, 80) : '[texto]'
  }
  return saida
}

function proposta(p, id, comTexto) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.passos)) return null
  const saida = { contrato: Object.hasOwn(p, 'excedente') ? 'nucleo-05r2' : 'nucleo-05',
    passos: p.passos.slice(0, 4).map(x => passo(x, id, comTexto)) }
  if (typeof p.excedente === 'boolean') saida.excedente = p.excedente
  return saida
}

// Proposta comercial exibida ao jogador: os comandos que um aceite executaria, sem o texto mostrado.
function comercial(p, id, comTexto) {
  const { cobrancas, depois, total } = p
  return { cobrancas: (Array.isArray(cobrancas) ? cobrancas : []).slice(0, 4).map(x => passo(x, id, comTexto)),
    depois: depois ? passo(depois, id, comTexto) : null, total: inteiro(total) ? total : null }
}

// Somente efeitos que o jogador vê na ficha, no mapa, nas missões ou no combate público.
function efeito(a, e, id) {
  const sinal = d => inteiro(d) ? d : omitido
  switch (e?.tipo) {
    case 'mover': case 'descobrir': return { tipo: e.tipo, local: id('locais', e.local) }
    case 'moedas': case 'pv': return { tipo: e.tipo, delta: sinal(e.delta) }
    case 'inventario': return { tipo: e.tipo, item: id('itens', e.item), delta: sinal(e.delta) }
    case 'equipar': return { tipo: e.tipo, slot: textoCurto(e.slot, 20), item: id('itens', e.item) }
    case 'recurso': return e.recurso === 'folego' ? { tipo: e.tipo, recurso: 'folego', delta: sinal(e.delta) } : null
    case 'missao': return { tipo: e.tipo, id: id('missoes', e.id), estado: textoCurto(e.estado, 20) }
    case 'avancarRelogio': return { tipo: e.tipo, minutos: sinal(e.minutos) }
    case 'direito': return e.id === a.descanso.consumirDireito ? { tipo: 'hospedagem', valor: e.valor === true } : null
    case 'pendencia': return { tipo: e.tipo, aberta: Boolean(e.valor) }
    case 'iniciarCombate': case 'encerrarCombate': case 'proximoTurno': return { tipo: e.tipo }
    case 'gastar': return { tipo: e.tipo, parte: ['acao', 'bonus'].includes(e.parte) ? e.parte : omitido }
    case 'aproximar': return { tipo: e.tipo, inimigo: id('inimigos', e.inimigo), pes: sinal(e.pes) }
    case 'danoInimigo': return { tipo: e.tipo, alvo: id('inimigos', e.id) }
    default: return null
  }
}

function teste(t) {
  if (!t || typeof t !== 'object') return undefined
  const { face, bonus, total, sucesso } = t
  return { face: inteiro(face) ? face : null, bonus: inteiro(bonus) ? bonus : null,
    total: inteiro(total) ? total : null, sucesso: typeof sucesso === 'boolean' ? sucesso : null }
}

// Lê as linhas JSON do observador do intérprete. Nada da linha é copiado sem validação campo a campo.
function lerLinha(linha) {
  let m
  try {
    m = JSON.parse(linha)
  } catch {
    return { tipo: 'naoReconhecida' }
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { tipo: 'naoReconhecida' }
  const operacao = typeof m.operacao === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(m.operacao) ? m.operacao : null
  if (!operacao || !situacoesGateway.has(m.status) || typeof m.provider !== 'string' ||
    !/^[a-z]{1,20}$/.test(m.provider) || typeof m.model !== 'string') {
    return { tipo: 'malformada' }
  }
  const modelo = /^[A-Za-z0-9._:-]{1,80}(\/[A-Za-z0-9._:-]{1,80})?$/.test(m.model) ? m.model : omitido
  let tokens = null
  if (m.tokens && typeof m.tokens === 'object') {
    tokens = Object.fromEntries(chavesTokens.filter(k => inteiro(m.tokens[k]) && m.tokens[k] >= 0)
      .map(k => [k, m.tokens[k]]))
    if (!Object.keys(tokens).length) tokens = null
  }
  const metrica = {
    provedor: m.provider, modelo, status: m.status, ms: inteiro(m.ms) && m.ms >= 0 ? m.ms : null, tokens,
    custoEfetivo: numero(m.usd) ? m.usd : null,
    custoEstimado: numero(m.estimativa) ? m.estimativa : null,
    custoReservado: numero(m.financeiro?.reserva) ? m.financeiro.reserva : null
  }
  return { tipo: 'valida', operacao, metrica, chave: JSON.stringify(metrica) }
}

function somar(lista, campo) {
  const conhecidos = lista.map(x => x[campo]).filter(v => v !== null)
  // Sem nenhum valor conhecido a soma é nula: ausente não é zero.
  return { soma: conhecidos.length ? conhecidos.reduce((s, v) => s + v, 0) : null, registros: conhecidos.length,
    ausentes: lista.length - conhecidos.length }
}

function agregar(metricas) {
  const status = {}
  for (const m of metricas) status[m.status] = (status[m.status] ?? 0) + 1
  const tokens = {}
  for (const m of metricas) for (const [k, v] of Object.entries(m.tokens ?? {})) tokens[k] = (tokens[k] ?? 0) + v
  const ms = metricas.map(m => m.ms).filter(v => v !== null)
  const efetivo = somar(metricas, 'custoEfetivo')
  return {
    registros: metricas.length, status,
    provedores: [...new Set(metricas.map(m => m.provedor + ':' + m.modelo))].sort(),
    latenciaMs: { registros: ms.length, ausentes: metricas.length - ms.length,
      total: ms.length ? ms.reduce((s, v) => s + v, 0) : null, maximo: ms.length ? Math.max(...ms) : null },
    tokens: { registros: metricas.filter(m => m.tokens).length, ausentes: metricas.filter(m => !m.tokens).length,
      soma: tokens },
    custo: {
      efetivo: { ...efetivo, todosConhecidos: efetivo.ausentes === 0 },
      estimado: somar(metricas, 'custoEstimado'), reservado: somar(metricas, 'custoReservado')
    }
  }
}

// Texto que foi ao intérprete. Um aceite da lista fechada também é texto, mas nunca gerou inferência nem custo.
const porInterprete = r => r.tipo === 'acao' && r.acao?.tipo === 'texto' && !r.proposta?.aceite

// Correlação estrita pelo ID da operação. Nunca por ordem ou proximidade temporal.
function correlacionar(texto, diario) {
  const linhas = { total: 0, vazias: 0, naoReconhecidas: 0, malformadas: 0, validas: 0 }
  const porOperacao = new Map()
  const fora = { foraDoDiario: 0, operacaoSemInterprete: 0 }
  const elegivel = new Map(diario.map(r => [r.operacao, porInterprete(r)]))
  for (const bruta of texto.split(/\r?\n/)) {
    linhas.total++
    if (!bruta.trim()) {
      linhas.vazias++
      continue
    }
    const r = lerLinha(bruta.trim())
    if (r.tipo !== 'valida') {
      linhas[r.tipo + 's']++
      continue
    }
    linhas.validas++
    if (!elegivel.has(r.operacao)) fora.foraDoDiario++
    else if (!elegivel.get(r.operacao)) fora.operacaoSemInterprete++
    else {
      if (!porOperacao.has(r.operacao)) porOperacao.set(r.operacao, [])
      porOperacao.get(r.operacao).push(r)
    }
  }
  if (texto.endsWith('\n')) {
    linhas.total--
    linhas.vazias--
  }
  return { linhas, porOperacao, fora }
}

function metricasOperacao(lista) {
  const distintas = [...new Map(lista.map(r => [r.chave, r.metrica])).values()]
  const sucessos = lista.filter(r => r.metrica.status === 'OK').length
  const duplicatas = lista.length - distintas.length
  const resumo = agregar(distintas)
  // Mais de uma resposta válida para a mesma operação não identifica qual gerou a proposta confirmada.
  const ambigua = sucessos > 1
  return {
    registros: lista.length, distintos: distintas.length, duplicatasIdenticas: duplicatas,
    tentativas: { minimo: distintas.length, maximo: lista.length }, sucessos, falhas: lista.length - sucessos,
    ambigua, ...(ambigua && { motivo: 'Mais de uma resposta válida com o mesmo ID de operação.' }),
    status: resumo.status, latenciaMs: resumo.latenciaMs, tokens: resumo.tokens, custo: resumo.custo,
    _distintas: distintas
  }
}

function gerar(a, c, publico, { registros = null, comTexto = false, escopoDeclarado = false } = {}) {
  const id = catalogo(a, c)
  const local = new Map(c.diario.map((r, i) => [r.operacao, 'O' + String(i + 1).padStart(3, '0')]))
  const ref = op => local.get(op) ?? omitido
  const revertidaPor = new Map()
  const ocultadaPor = new Map()
  for (const r of c.diario) {
    if (r.tipo !== 'desfazer') continue
    revertidaPor.set(r.alvo, r.operacao)
    for (const o of Array.isArray(r.ocultas) ? r.ocultas : []) ocultadaPor.set(o, r.operacao)
  }
  const log = registros === null ? null : correlacionar(registros, c.diario)

  const linha = c.diario.map((r, i) => {
    const item = { id: ref(r.operacao), revisao: i + 1, tipo: r.tipo, origem: null }
    if (revertidaPor.has(r.operacao)) {
      item.situacao = 'revertida'
      item.revertidaPor = ref(revertidaPor.get(r.operacao))
    } else if (ocultadaPor.has(r.operacao)) {
      item.situacao = 'oculta'
      item.ocultadaPor = ref(ocultadaPor.get(r.operacao))
    } else {
      item.situacao = 'vigente'
    }
    if (r.tipo === 'desfazer') {
      item.desfaz = { alvo: ref(r.alvo), ocultas: (Array.isArray(r.ocultas) ? r.ocultas : []).map(ref) }
      return item
    }
    if (r.tipo !== 'acao') return item
    const porTexto = r.acao?.tipo === 'texto'
    item.origem = porTexto ? 'texto' : 'botao'
    item.solicitado = porTexto ? { tipo: 'texto' } : passo(r.acao, id, comTexto)
    if (porTexto) item.proposta = proposta(r.proposta, id, comTexto)
    const aceite = porTexto ? r.proposta?.aceite : r.acao?.tipo === 'confirmar' ? r.acao.proposta : null
    if (aceite) item.aceita = ref(aceite)
    const it = r.interacao
    if (it) {
      item.resultado = resultados.has(it.resultado) ? it.resultado : omitido
      if (Array.isArray(it.etapas)) {
        item.etapas = it.etapas.map(p => ({ tipo: tiposAcao.has(p?.tipo) ? p.tipo : omitido,
          resultado: resultados.has(p?.resultado) ? p.resultado : omitido }))
        if (item.proposta) item.naoExecutadas = Math.max(0, item.proposta.passos.length - it.etapas.length)
      }
      const t = teste(it.teste)
      if (t) item.teste = t
      if (Array.isArray(it.termos)) {
        item.termos = it.termos.map(x => ({ oferta: id('ofertas', x?.oferta),
          quantidade: inteiro(x?.quantidade) ? x.quantidade : null, total: inteiro(x?.total) ? x.total : null }))
      }
      if (it.proposta && typeof it.proposta === 'object') item.comercial = comercial(it.proposta, id, comTexto)
    }
    const eventos = Array.isArray(r.eventos) ? r.eventos : []
    const rolagens = Array.isArray(r.rolagens) ? r.rolagens : []
    item.efeitos = eventos.map(e => efeito(a, e, id)).filter(Boolean)
    item.rolagem = rolagens.length > 0
    item.snapshotNaConfirmacao = eventos.length > 0 || rolagens.length > 0
    if (comTexto) {
      item.texto = { pedido: porTexto ? textoCurto(r.acao.texto) : textoCurto(it?.pedido, 200),
        exibido: textoCurto(it?.texto, 4000) }
    }
    if (log && escopoDeclarado) {
      if (!log.porOperacao.has(r.operacao)) {
        item.metricas = porInterprete(r) ? 'sem_registro' : 'nao_aplicavel'
      } else {
        const { _distintas, ...m } = metricasOperacao(log.porOperacao.get(r.operacao))
        item.metricas = m
      }
    }
    return item
  })

  const contar = (lista, chave) => {
    const saida = {}
    for (const x of lista) if (x[chave] !== undefined) saida[x[chave]] = (saida[x[chave]] ?? 0) + 1
    return saida
  }
  const acoesItens = linha.filter(x => x.tipo === 'acao')
  const comInteracao = acoesItens.filter(x => x.resultado !== undefined)
  const textos = acoesItens.filter(x => x.origem === 'texto')
  const resumo = {
    operacoes: {
      total: linha.length,
      porTipo: { criar: linha.filter(x => x.tipo === 'criar').length,
        botao: acoesItens.filter(x => x.origem === 'botao').length, texto: textos.length,
        desfazer: linha.filter(x => x.tipo === 'desfazer').length },
      porSituacao: { vigente: 0, revertida: 0, oculta: 0, ...contar(linha, 'situacao') }
    },
    interacoes: { total: comInteracao.length, visiveis: comInteracao.filter(x => x.situacao === 'vigente').length,
      ocultas: comInteracao.filter(x => x.situacao !== 'vigente').length },
    resultados: contar(comInteracao, 'resultado'),
    acoes: { comEfeitoPublico: acoesItens.filter(x => x.efeitos.length).length,
      semEfeitoPublico: acoesItens.filter(x => !x.efeitos.length).length,
      comRolagem: acoesItens.filter(x => x.rolagem).length,
      rolagemSemEfeitoPublico: acoesItens.filter(x => x.rolagem && !x.efeitos.length).length },
    etapas: {
      propostas: textos.reduce((s, x) => s + (x.proposta?.passos.length ?? 0), 0),
      executadas: acoesItens.reduce((s, x) => s + (x.etapas?.length ?? 0), 0),
      naoExecutadas: textos.reduce((s, x) => s + (x.naoExecutadas ?? 0), 0),
      textoSemProposta: textos.filter(x => !x.proposta && !x.aceita).length
    }
  }

  const textoTotal = c.diario.filter(porInterprete).length
  let metricas = { disponivel: false, motivo: 'Nenhum arquivo de registros do intérprete foi fornecido.' }
  if (log && !escopoDeclarado) {
    // Sem proveniência de campanha, igualdade de ID não comprova origem: só contagens anônimas.
    const possiveis = [...log.porOperacao.values()]
    metricas = {
      disponivel: true, atribuicao: 'nao_atribuida',
      motivo: 'O arquivo não comprova a campanha de origem; um ID de operação só é único dentro da campanha.',
      linhas: log.linhas,
      possiveisCorrespondencias: { registros: possiveis.reduce((s, l) => s + l.length, 0),
        operacoesDeTexto: possiveis.length, textoTotal }
    }
  }
  if (log && escopoDeclarado) {
    const correlacionadas = []
    const operacoes = [...log.porOperacao.values()].map(metricasOperacao)
    for (const m of operacoes) if (!m.ambigua) correlacionadas.push(...m._distintas)
    const geral = agregar(correlacionadas)
    metricas = {
      disponivel: true, atribuicao: 'escopo_declarado',
      motivo: 'O mantenedor declarou que o arquivo contém só registros desta campanha. Vínculo por hipótese, ' +
        'não verificado: mesmo ID de operação de um texto que foi ao intérprete.',
      linhas: log.linhas,
      correlacao: {
        registrosCorrelacionados: operacoes.reduce((s, m) => s + m.registros, 0),
        operacoesComRegistro: operacoes.length,
        operacoesAmbiguas: operacoes.filter(m => m.ambigua).length,
        duplicatasIdenticas: operacoes.reduce((s, m) => s + m.duplicatasIdenticas, 0),
        textoSemRegistro: textos.filter(x => x.metricas === 'sem_registro').length,
        textoComSucessoRegistrado: operacoes.filter(m => m.sucessos === 1).length,
        textoTotal,
        naoCorrelacionaveis: log.fora
      },
      agregado: {
        observacao: 'Registros distintos de operações não ambíguas. Não representa o consumo completo da sessão.',
        ...geral
      }
    }
  }
  resumo.metricas = !metricas.disponivel ? { disponivel: false } : !escopoDeclarado ? {
    disponivel: true, atribuicao: 'nao_atribuida', registrosValidos: metricas.linhas.validas,
    possiveisCorrespondencias: metricas.possiveisCorrespondencias.registros
  } : {
    disponivel: true, atribuicao: 'escopo_declarado',
    registrosCorrelacionados: metricas.correlacao.registrosCorrelacionados,
    naoCorrelacionaveis: metricas.correlacao.naoCorrelacionaveis.foraDoDiario +
      metricas.correlacao.naoCorrelacionaveis.operacaoSemInterprete,
    falhasCorrelacionadas: Object.entries(metricas.agregado.status).filter(([s]) => s !== 'OK')
      .reduce((s, [, n]) => s + n, 0)
  }

  const e = publico.estado
  const p = e.personagem
  return {
    formato: 'limiar-diagnostico', versao: VERSAO,
    privacidade: comTexto ? { modo: 'texto', aviso: avisoTexto } :
      { modo: 'estruturado', aviso: 'Sem textos livres de jogador, modelo ou NPC. Revise antes de compartilhar.' },
    campanha: { ref: 'C1', formatoSave: c.formato, revisao: c.revisao, aventura: { id: a.id, hash: c.hashAventura } },
    limitacoes,
    resumo,
    linhaDoTempo: linha,
    estadoFinal: {
      relogio: { dia: e.relogio.dia, minuto: e.relogio.minuto }, local: id('locais', p.local),
      pv: { atuais: p.pv.atuais, maximo: p.pv.maximo }, moedas: p.dinheiro.moedas,
      folego: { atual: p.recursos.folego.atual, maximo: p.recursos.folego.maximo },
      inventario: p.inventario.map(x => ({ item: id('itens', x.id), quantidade: x.quantidade,
        equipado: Object.keys(p.equipamento).find(s => p.equipamento[s] === x.id) ?? null })),
      missoes: Object.entries(a.missoes).filter(([k, m]) => e.missoes[k] !== m.oferta.de)
        .map(([k]) => ({ id: k, fase: e.missoes[k] })),
      pendencia: Boolean(e.pendencia), combate: Boolean(e.combate), podeDesfazer: publico.podeDesfazer
    },
    narrador: { disponivel: false, motivo: 'Narrador não integrado ao gameplay; nenhuma prosa gerada ou avaliada.' },
    metricas
  }
}

// Markdown derivado do mesmo objeto, sem nenhum dado extra.
function markdown(r) {
  const j = x => '`' + JSON.stringify(x) + '`'
  const linhas = [
    '# Diagnóstico de sessão', '',
    `Formato ${r.versao}. Campanha ${r.campanha.ref}, revisão ${r.campanha.revisao}, aventura ` +
      `${r.campanha.aventura.id} (${r.campanha.aventura.hash.slice(0, 12)}).`, '',
    `**Privacidade:** ${r.privacidade.modo}. ${r.privacidade.aviso}`, '',
    '## Limitações', '', ...r.limitacoes.map(l => '- ' + l), '',
    '## Resumo', '',
    `- Operações: ${j(r.resumo.operacoes)}`, `- Interações: ${j(r.resumo.interacoes)}`,
    `- Resultados: ${j(r.resumo.resultados)}`, `- Ações: ${j(r.resumo.acoes)}`, `- Etapas: ${j(r.resumo.etapas)}`,
    `- Métricas: ${j(r.resumo.metricas)}`, '',
    '## Linha do tempo', '',
    '| Op. | Rev. | Origem | Situação | Solicitado / proposta | Resultado e etapas | Efeitos públicos | Notas |',
    '|---|---|---|---|---|---|---|---|'
  ]
  const celula = x => x === undefined ? '' : String(typeof x === 'string' ? x : JSON.stringify(x))
    .replace(/\|/g, '\\|').replace(/\n/g, ' ')
  for (const x of r.linhaDoTempo) {
    const notas = []
    if (x.desfaz) notas.push('desfaz ' + x.desfaz.alvo + (x.desfaz.ocultas.length ? ', oculta ' +
      x.desfaz.ocultas.join(', ') : ''))
    if (x.revertidaPor) notas.push('revertida por ' + x.revertidaPor)
    if (x.ocultadaPor) notas.push('oculta por ' + x.ocultadaPor)
    if (x.naoExecutadas) notas.push(x.naoExecutadas + ' passo(s) não executado(s)')
    if (x.rolagem) notas.push('rolagem')
    if (x.teste) notas.push('teste ' + JSON.stringify(x.teste))
    if (x.termos) notas.push('termos ' + JSON.stringify(x.termos))
    if (x.comercial) notas.push('proposta comercial ' + JSON.stringify(x.comercial))
    if (x.aceita) notas.push('aceita a proposta de ' + x.aceita)
    if (x.metricas) notas.push('métricas ' + (typeof x.metricas === 'string' ? x.metricas
      : JSON.stringify({ registros: x.metricas.registros, status: x.metricas.status, ambigua: x.metricas.ambigua })))
    const pedido = x.proposta ? x.proposta : x.solicitado
    const etapas = x.etapas ? x.etapas.map(p => p.tipo + ':' + p.resultado).join(', ') : x.resultado
    linhas.push('| ' + [x.id, x.revisao, x.origem ?? x.tipo, x.situacao, celula(pedido), celula(etapas),
      celula(x.efeitos?.length ? x.efeitos : undefined), celula(notas.join('; '))].join(' | ') + ' |')
    if (x.texto) {
      linhas.push('', `> ${x.id} pedido: ${celula(x.texto.pedido)}`, `> ${x.id} exibido: ${celula(x.texto.exibido)}`,
        '')
    }
  }
  linhas.push('', '## Estado final público', '', j(r.estadoFinal), '', '## Narrador', '', r.narrador.motivo, '',
    '## Métricas do intérprete', '', '```json', JSON.stringify(r.metricas, null, 2), '```', '')
  return linhas.join('\n')
}

// Lê e valida a campanha com o mesmo caminho do servidor, sem gravar, migrar ou reparar.
async function exportar({ diretorio, id, registros = null, comTexto = false, escopoDeclarado = false, servico } = {}) {
  if (!arquivos.idValido(id)) throw new ErroDiagnostico('ID de campanha inválido.')
  const s = servico ?? criarServico({ diretorio })
  const disco = arquivos.abrir(diretorio)
  let c
  let publico
  try {
    c = await disco.ler(id)
    if (!c) throw new ErroDiagnostico('Campanha inexistente.')
    publico = await s.carregar(id)
  } catch (erro) {
    if (erro instanceof ErroDiagnostico) throw erro
    if (erro instanceof ErroOperacao && erro.message === 'aventura_incompativel') {
      throw new ErroDiagnostico('Campanha incompatível com a aventura atual.')
    }
    if (erro instanceof ErroOperacao && erro.message === 'campanha_inexistente') {
      throw new ErroDiagnostico('Campanha inexistente.')
    }
    throw new ErroDiagnostico('Campanha corrompida ou em formato não suportado.')
  }
  if (publico.revisao !== c.revisao) throw new ErroDiagnostico('A campanha mudou durante a leitura. Tente novamente.')
  try {
    return gerar(s.aventura, c, publico, { registros, comTexto, escopoDeclarado })
  } catch {
    throw new ErroDiagnostico('Campanha com registro em formato não suportado.')
  }
}

async function lerRegistros(arquivo) {
  try {
    const info = await fs.stat(arquivo)
    if (!info.isFile()) throw Error()
    if (info.size > LIMITE_REGISTROS) throw new ErroDiagnostico('Arquivo de registros acima de 16 MB.')
    const bytes = await fs.readFile(arquivo)
    // Tee-Object e redirecionamento do Windows PowerShell 5.1 gravam UTF-16 LE com BOM.
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le')
    return bytes.toString('utf8').replace(/^﻿/, '')
  } catch (erro) {
    if (erro instanceof ErroDiagnostico) throw erro
    throw new ErroDiagnostico('Arquivo de registros inacessível.')
  }
}

// Grava somente em <armazenamento>/diagnosticos, sem sobrescrever nada.
async function salvar(diretorio, nome, conteudos) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(nome)) throw new ErroDiagnostico('Nome de relatório inválido.')
  const pasta = path.join(path.resolve(diretorio), 'diagnosticos')
  await fs.mkdir(pasta, { recursive: true, mode: 0o700 })
  const criados = []
  try {
    for (const [extensao, texto] of conteudos) {
      const destino = path.join(pasta, nome + extensao)
      await fs.writeFile(destino, texto, { flag: 'wx', mode: 0o600 })
      criados.push(destino)
    }
  } catch (erro) {
    await Promise.all(criados.map(f => fs.unlink(f).catch(() => {})))
    if (erro.code === 'EEXIST') throw new ErroDiagnostico('Relatório com esse nome já existe; nada foi sobrescrito.')
    throw new ErroDiagnostico('Não foi possível gravar o relatório.')
  }
  return criados
}

const uso = [
  'Uso:',
  '  node limiar-nucleo/servidor/diagnostico.js listar [--armazenamento DIR]',
  '  node limiar-nucleo/servidor/diagnostico.js exportar <id> [--registros ARQUIVO [--registros-exclusivos]]',
  '       [--texto] [--markdown] [--nome NOME] [--armazenamento DIR]'
].join('\n')

function argumentos(lista) {
  const [comando, ...resto] = lista
  const opcoes = { comando, texto: false, markdown: false }
  for (let i = 0; i < resto.length; i++) {
    const a = resto[i]
    if (a === '--texto') opcoes.texto = true
    else if (a === '--markdown') opcoes.markdown = true
    else if (a === '--registros-exclusivos') opcoes.exclusivos = true
    else if (['--registros', '--nome', '--armazenamento'].includes(a) && i + 1 < resto.length) {
      opcoes[a.slice(2)] = resto[++i]
    } else if (!a.startsWith('--') && opcoes.id === undefined) opcoes.id = a
    else throw new ErroDiagnostico('Argumento não reconhecido.\n' + uso)
  }
  return opcoes
}

async function principal(lista, saida = console) {
  const o = argumentos(lista)
  const diretorio = o.armazenamento ?? path.join(__dirname, '..', 'armazenamento')
  if (o.comando === 'listar') {
    const ids = await arquivos.abrir(diretorio).listar()
    saida.log(ids.length ? ids.join('\n') : 'Nenhuma campanha encontrada.')
    return
  }
  if (o.comando !== 'exportar' || !o.id) throw new ErroDiagnostico(uso)
  if (o.exclusivos && !o.registros) throw new ErroDiagnostico('--registros-exclusivos exige --registros.')
  const registros = o.registros ? await lerRegistros(o.registros) : null
  const escopoDeclarado = Boolean(o.exclusivos)
  const r = await exportar({ diretorio, id: o.id, registros, comTexto: o.texto, escopoDeclarado })
  const nome = o.nome ?? 'diagnostico-' + new Date().toISOString().replace(/\D/g, '').slice(0, 14) +
    (o.texto ? '-texto' : '')
  const conteudos = [['.json', JSON.stringify(r, null, 2) + '\n']]
  if (o.markdown) conteudos.push(['.md', markdown(r)])
  const criados = await salvar(diretorio, nome, conteudos)
  if (o.texto) saida.error('Aviso: ' + avisoTexto)
  if (o.exclusivos) {
    saida.error('Aviso: escopo declarado. As métricas supõem que o arquivo tem só registros desta campanha; ' +
      'um arquivo misto atribui registros de outras campanhas.')
  }
  const { operacoes, interacoes, metricas } = r.resumo
  const situacoes = JSON.stringify(operacoes.porSituacao)
  saida.log(`Revisão ${r.campanha.revisao}: ${operacoes.total} operações (${situacoes}), ` +
    `${interacoes.visiveis} interações visíveis e ${interacoes.ocultas} ocultas. Métricas: ` +
    (!metricas.disponivel ? 'indisponíveis.' : metricas.atribuicao === 'nao_atribuida'
      ? `${metricas.registrosValidos} registros válidos, nenhum atribuído (escopo não declarado).`
      : `${metricas.registrosCorrelacionados} registros atribuídos por escopo declarado, ` +
        `${metricas.naoCorrelacionaveis} não correlacionáveis.`))
  saida.log('Relatório local, não enviado a nenhum serviço. Revise antes de compartilhar:')
  for (const f of criados) saida.log('  ' + path.relative(process.cwd(), f))
}

if (require.main === module) {
  principal(process.argv.slice(2)).catch(erro => {
    console.error(erro instanceof ErroDiagnostico ? erro.message : 'Falha inesperada na exportação.')
    process.exitCode = 1
  })
}

module.exports = { exportar, gerar, markdown, principal, ErroDiagnostico, VERSAO }
