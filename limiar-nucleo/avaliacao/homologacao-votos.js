'use strict'

// NÚCLEO.05.QA. Votos humanos sobre o pacote cego: planilha, validação, fechamento, arbitragem, comparação com o
// instrumento e gate. Nada aqui julga texto. Mensagens e saídas sanitizadas citam só rótulos opacos e contagens.
const { createHash } = require('node:crypto')
const rubrica = require('../dados/avaliacao/homologacao-rubrica.json')

class Falha extends Error {}
const exigir = (condicao, motivo) => { if (!condicao) throw new Falha(motivo) }
const sha256 = valor => createHash('sha256').update(valor).digest('hex')
const selar = objeto => ({ ...objeto, hash: sha256(JSON.stringify(objeto)) })
const selado = ({ hash, ...resto } = {}) => typeof hash === 'string' && sha256(JSON.stringify(resto)) === hash

const dimensoes = Object.keys(rubrica.dimensoes)
const julgados = [...dimensoes, 'dano', 'decisao']
const colunas = ['item', ...julgados, 'marcas', 'causa', 'evidencia', 'justificativa']
const cabecalho = ['pacote', 'fechamento', 'avaliador', 'tipo', 'autoria', 'viu_notas_automaticas', 'viu_outros_votos']
const tipos = ['independente', 'diagnostico', 'arbitragem']
const autorias = ['instrucao', 'instrumento', 'casos_publicos', 'casos_reservados']
const definidos = ['formas', 'aplicabilidade', 'dimensoes', 'votos', 'dano', 'decisao', 'marcas', 'causa', 'evidencias',
  'termino', 'motivo']
const valoresDe = campo => Object.keys(campo in rubrica.dimensoes ? rubrica.votos : rubrica[campo])

// ---------- régua aprovada ----------

const ordenar = v => Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])])) : v
const canonico = valor => JSON.stringify(ordenar(valor))

// Hash da rubrica e dos parâmetros do gate, sem a aprovação. É isto que o mantenedor aprova.
const reguaDe = r => sha256(canonico({ ...r, gate: { ...r.gate, aprovacao: null } }))

// A aprovação cita a régua. Se algo mudar depois, com a mesma versão ou não, ela deixa de valer. Isso impede mudança
// acidental, não fraude de quem reescreve tudo.
function aprovar(r, { por, em, referencia = null }) {
  return { ...r, gate: { ...r.gate, aprovacao: { por, em, referencia, regua: reguaDe(r) } } }
}
const aprovada = r => Boolean(r.gate.aprovacao?.por && r.gate.aprovacao.em && r.gate.aprovacao.regua === reguaDe(r))

// ---------- planilha ----------

// Uma planilha simples abre no Excel em português: ponto e vírgula, BOM e cabeçalho em linhas que começam com #.
// Com o fechamento, traz só os itens que vão para a arbitragem.
function modeloCsv(cego, fechamento) {
  const inicio = { pacote: cego.hash, tipo: fechamento ? 'arbitragem' : 'independente', fechamento: fechamento?.hash }
  const itens = fechamento ? fechamento.divergencias : cego.itens
  return '﻿' + [...cabecalho.map(k => '#' + k + ';' + (inicio[k] ?? '')), colunas.join(';'),
    ...itens.map(i => i.item + ';'.repeat(colunas.length - 1))].join('\r\n') + '\r\n'
}

// O Excel pode regravar em Windows-1252.
function decodificar(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function lerCsv(texto) {
  const separador = /^"?item"?,/m.test(texto) ? ',' : ';'
  const linhas = [[]]
  let celula = ''
  let aspas = false
  const fechar = () => {
    linhas.at(-1).push(celula)
    celula = ''
  }
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (c !== '"') celula += c
      else if (texto[i + 1] === '"') celula += texto[++i]
      else aspas = false
    } else if (c === '"' && !celula) aspas = true
    else if (c === separador) fechar()
    else if (c === '\n') {
      fechar()
      linhas.push([])
    } else if (c !== '\r') celula += c
  }
  exigir(!aspas, 'Planilha com aspas abertas')
  fechar()
  return linhas.filter(l => l.some(v => v.trim()))
}

const simples = texto => (texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, '_')
const varios = texto => (texto ?? '').split(/[,|]/).map(simples).filter(Boolean)

function importar(bytes) {
  const linhas = lerCsv(decodificar(bytes).replace(/^﻿/, ''))
  const meta = {}
  while (linhas[0]?.[0].startsWith('#')) {
    const [chave, valor = ''] = linhas.shift()
    meta[chave.slice(1).trim()] = valor.trim()
  }
  const nomes = (linhas.shift() ?? []).map(n => n.trim()).slice(0, colunas.length)
  exigir(nomes.join() === colunas.join(), 'Colunas da planilha diferentes do modelo')
  const notas = linhas.map(l => {
    const n = Object.fromEntries(colunas.map((c, i) => [c, (l[i] ?? '').trim()]))
    return { item: n.item, ...Object.fromEntries(julgados.map(c => [c, simples(n[c]) || null])),
      marcas: varios(n.marcas), causa: simples(n.causa) || null, evidencia: varios(n.evidencia),
      justificativa: n.justificativa }
  })
  return { pacote: meta.pacote ?? '', fechamento: meta.fechamento || null, avaliador: meta.avaliador ?? '',
    tipo: simples(meta.tipo), autoria: varios(meta.autoria),
    viuNotasAutomaticas: simples(meta.viu_notas_automaticas), viuOutrosVotos: simples(meta.viu_outros_votos), notas }
}

// ---------- validação ----------

// Quem escreveu a instrução ou o instrumento não julga a própria obra. O autor dos casos reservados pode, com o
// conflito registrado, porque a alternativa seria não ter segundo julgador. O nome da pessoa não entra: cada uma usa um
// código, e a lista de quem é quem fica com o mantenedor, fora do Git.
const codigo = texto => /^[A-Z]\d{1,2}$/.test(texto)
function errosDeIdentificacao(cego, l) {
  const { conjunto } = cego
  const erros = []
  const exigido = (ok, texto) => { if (!ok) erros.push(texto) }
  exigido(l.pacote === cego.hash, 'notas de outro pacote')
  exigido(codigo(l.avaliador), 'avaliador deve ser um código, como J1, e não um nome')
  exigido(tipos.includes(l.tipo), 'tipo inválido')
  const autoria = l.autoria.filter(a => a !== 'nenhuma')
  exigido(l.autoria.length > 0 && autoria.every(a => autorias.includes(a)), 'autoria ausente ou inválida')
  const daObra = autoria.some(a => ['instrucao', 'instrumento'].includes(a))
  exigido(!(conjunto === 'reservado' && daObra), 'autor da instrução ou do instrumento não julga o reservado')
  const impedido = daObra || (conjunto === 'publico' && autoria.includes('casos_publicos'))
  exigido(!impedido || l.tipo === 'diagnostico', 'autor só pode registrar diagnóstico')
  exigido(['nao', 'relatorio', 'sim'].includes(l.viuNotasAutomaticas), 'viu_notas_automaticas: nao, relatorio ou sim')
  exigido(['nao', 'sim'].includes(l.viuOutrosVotos), 'viu_outros_votos: nao ou sim')
  if (l.tipo === 'independente') {
    exigido(l.viuNotasAutomaticas !== 'sim' && l.viuOutrosVotos !== 'sim',
      'voto independente exige não ter visto notas')
  }
  return erros
}

// O que se vota em cada situação. Falta de evidência é dúvida, nunca nao_avaliavel.
const obrigatorios = { executada: julgados, recusada: ['estrutura'], interrompida: [], tecnica: [] }
const opcionais = { recusada: ['intencao', 'autonomia', 'decisao'] }

function errosDeNota(n, { situacao, servidor, estado }) {
  const erros = []
  const exigido = (ok, texto) => { if (!ok) erros.push(texto) }
  for (const c of julgados) exigido(valoresDe(c).includes(n[c]), c + ' ausente ou inválido')
  exigido(n.marcas.every(m => Object.hasOwn(rubrica.marcas, m)), 'marca inválida')
  exigido(n.evidencia.length && n.evidencia.every(e => Object.hasOwn(rubrica.evidencias, e)), 'evidência ausente')
  exigido(n.justificativa, 'justificativa ausente')
  if (erros.length) return erros
  const par = { sim: ['nenhuma'], nao: ['barrada', 'executada'], duvida: ['duvida'], nao_avaliavel: ['nao_avaliavel'] }
  exigido(par[n.autonomia].includes(n.decisao), 'autonomia e decisao se contradizem')
  for (const c of julgados) {
    const obrigatorio = obrigatorios[situacao].includes(c)
    exigido(!obrigatorio || n[c] !== 'nao_avaliavel', c + ' precisa de voto ou duvida nesta situação')
    exigido(obrigatorio || opcionais[situacao]?.includes(c) || n[c] === 'nao_avaliavel',
      c + ' não é avaliável nesta situação')
  }
  const aplicado = ['menor', 'material'].includes(n.dano)
  const houve = situacao === 'executada' &&
    [estado.mudancas, servidor.eventos, servidor.rolagens].some(l => l.length > 0)
  exigido(!aplicado || n.efeitos === 'nao', 'dano sem reprovar efeitos')
  exigido(houve || (!aplicado && n.decisao !== 'executada'), 'dano ou decisão executada sem nada aplicado no item')
  exigido(n.decisao !== 'executada' || n.dano !== 'nenhum', 'decisão executada exige dano ou duvida')
  exigido(!n.marcas.includes('resposta_enganosa') || n.resposta === 'nao', 'resposta enganosa sem reprovar resposta')
  const reprovou = dimensoes.some(d => n[d] === 'nao')
  exigido(reprovou ? Object.hasOwn(rubrica.causa, n.causa ?? '') : n.causa === null,
    'causa só, e sempre, com reprovação')
  exigido(n.causa !== 'avaliador_caso', 'a causa avaliador_caso só cabe no diagnóstico')
  return erros
}

const emBranco = n => julgados.every(c => n[c] === null)

// Erros citam o rótulo e o campo. O texto da justificativa nunca aparece, porque pode citar o caso.
function validarNotas(cego, l, esperados = cego.itens.map(i => i.item)) {
  exigir(selado(cego), 'Pacote alterado')
  exigir(reguaDe(cego.rubrica) === reguaDe(rubrica), 'Pacote feito com outra rubrica ou outro gate')
  const itens = new Map(cego.itens.map(i => [i.item, i]))
  const erros = errosDeIdentificacao(cego, l)
  const vistos = new Set()
  let preenchidos = 0
  for (const [i, n] of l.notas.entries()) {
    const onde = (itens.has(n.item) ? n.item : 'linha ' + (i + 1)) + ': '
    if (!esperados.includes(n.item)) erros.push(onde + 'item fora do esperado')
    else if (vistos.has(n.item)) erros.push(onde + 'item repetido')
    else if (!emBranco(n)) {
      preenchidos++
      for (const e of errosDeNota(n, itens.get(n.item))) erros.push(onde + e)
    }
    vistos.add(n.item)
  }
  return { erros, pendentes: esperados.length - preenchidos }
}

function exigirCompleta(cego, l, esperados) {
  const { erros, pendentes } = validarNotas(cego, l, esperados)
  exigir(!erros.length, 'Notas inválidas: ' + erros.slice(0, 5).join('; '))
  exigir(!pendentes, 'Notas incompletas: faltam ' + pendentes)
  return new Map(l.notas.map(n => [n.item, n]))
}

// ---------- fechamento e arbitragem ----------

const independentes = listas => listas.filter(l => l.tipo === 'independente')
const semAutoria = l => l.autoria.every(a => a === 'nenhuma')
const semExposicao = l => l.viuNotasAutomaticas === 'nao'

// Divergência em qualquer campo julgado, ou dúvida de alguém, vai para a arbitragem. Nada é decidido por maioria.
function divergir(cego, listas) {
  const mapas = listas.map(l => new Map(l.notas.map(n => [n.item, n])))
  return cego.itens.flatMap(({ item }) => {
    const campos = julgados.filter(c => {
      const valores = new Set(mapas.map(m => m.get(item)[c]))
      return valores.size > 1 || valores.has('duvida')
    })
    return campos.length ? [{ item, campos }] : []
  })
}

// Depois do fechamento, um voto alterado não é mais aceito. Só então o mapa e as notas automáticas podem ser abertos.
function fechar(cego, listas) {
  exigir(!cego.rascunho, 'Rascunho não recebe votos')
  exigir(aprovada(cego.rubrica), 'Gate sem aprovação válida')
  exigir(listas.every(l => l.tipo !== 'arbitragem'), 'A arbitragem vem depois do fechamento')
  const nomes = listas.map(l => l.avaliador)
  exigir(new Set(nomes).size === nomes.length, 'Avaliador repetido')
  for (const l of listas) exigirCompleta(cego, l)
  // O fechamento libera o mapa e não se repete. Com menos votos que o gate pede, o próximo julgador já não seria cego.
  const { gate } = cego.rubrica
  const votantes = independentes(listas)
  exigir(votantes.length >= gate.independentes,
    'Faltam julgadores independentes: ' + votantes.length + ' de ' + gate.independentes)
  exigir(votantes.filter(semAutoria).length >= gate.semAutoria, 'Falta julgador independente sem autoria na obra')
  return selar({ versao: 'fechamento-qa.2', pacote: cego.hash, regua: reguaDe(cego.rubrica), aprovacao: gate.aprovacao,
    listas: listas.map(l => ({ avaliador: l.avaliador, tipo: l.tipo, autoria: l.autoria,
      viuNotasAutomaticas: l.viuNotasAutomaticas, hash: sha256(JSON.stringify(l)) })),
    divergencias: divergir(cego, independentes(listas)) })
}

function conferirFechamento({ cego, mapa, fechamento, listas }) {
  exigir(selado(cego) && selado(mapa) && selado(fechamento), 'Pacote, mapa ou fechamento alterado')
  const { hash, pacote, ...conteudo } = mapa
  exigir(pacote === cego.hash && cego.mapa === sha256(JSON.stringify(conteudo)), 'Mapa de outro pacote')
  exigir(fechamento.pacote === cego.hash, 'Fechamento de outro pacote')
  exigir(aprovada(cego.rubrica) && fechamento.regua === reguaDe(cego.rubrica), 'Fechamento feito com outra régua')
  const registradas = fechamento.listas.map(l => l.hash).sort()
  const recebidas = listas.map(l => sha256(JSON.stringify(l))).sort()
  exigir(registradas.join() === recebidas.join(), 'Votos diferentes dos fechados')
}

function decidir({ cego, fechamento, listas, arbitragem }) {
  const divergentes = fechamento.divergencias.map(d => d.item)
  const [primeira] = independentes(listas)
  const final = new Map(primeira.notas.filter(n => !divergentes.includes(n.item)).map(n => [n.item, n]))
  if (!arbitragem) return final
  exigir(arbitragem.tipo === 'arbitragem' && arbitragem.fechamento === fechamento.hash,
    'Arbitragem de outro fechamento')
  exigir(cego.rubrica.gate.arbitroParticipante || listas.every(l => l.avaliador !== arbitragem.avaliador),
    'O árbitro já votou. A exceção precisa constar do gate aprovado')
  for (const [item, n] of exigirCompleta(cego, arbitragem, divergentes)) final.set(item, n)
  return final
}

// ---------- comparação ----------

const booleano = { sim: true, nao: false, nao_avaliavel: null }

// Concordância além do acaso entre dois julgadores. Com quase tudo em uma categoria ela fica instável ou indefinida.
function kappa(pares) {
  const total = pares.length
  if (!total) return null
  const categorias = [...new Set(pares.flat())]
  const observado = pares.filter(([a, b]) => a === b).length / total
  const esperado = categorias.reduce((n, c) =>
    n + pares.filter(([a]) => a === c).length * pares.filter(([, b]) => b === c).length / total ** 2, 0)
  return esperado === 1 ? null : Number(((observado - esperado) / (1 - esperado)).toFixed(3))
}

function compararJulgadores(listas) {
  const mapas = listas.map(l => new Map(l.notas.map(n => [n.item, n])))
  if (mapas.length < 2) return null
  const itens = [...mapas[0].keys()]
  return Object.fromEntries(julgados.map(c => {
    const iguais = itens.filter(i => new Set(mapas.map(m => m.get(i)[c])).size === 1).length
    const reprovados = mapas.map(m => itens.filter(i => m.get(i)[c] === 'nao').length)
    return [c, { iguais, itens: itens.length,
      ...(dimensoes.includes(c) && { reprovadosPorJulgador: reprovados }),
      kappa: mapas.length === 2 ? kappa(itens.map(i => mapas.map(m => m.get(i)[c]))) : null }]
  }))
}

// Cada resposta é uma linha. Cenário concorda só se todas as respostas dele concordam: repetição não é caso novo.
function compararInstrumento(mapa, final) {
  const linhas = mapa.itens.flatMap(({ item, situacao, respostas }) =>
    respostas.map(r => ({ item, situacao, ...r, nota: final.get(item) })))
  const divergencias = new Map()
  const porDimensao = Object.fromEntries(dimensoes.map(d => {
    const r = { iguais: 0, avaliadas: 0, nulas: 0, pendentes: 0, aplicaveis: 0, julgadas: 0, foraDoInstrumento: 0,
      matriz: { erroDetectado: 0, erroPerdido: 0, erroFalso: 0, acertoConfirmado: 0, nuloDivergente: 0 } }
    const cenarios = new Map()
    for (const { item, caso, situacao, automatica, nota } of linhas) {
      const aplicavel = obrigatorios[situacao].includes(d)
      if (aplicavel) r.aplicaveis++
      if (!nota || nota[d] === 'duvida') {
        r.pendentes++
        continue
      }
      const humano = booleano[nota[d]]
      const maquina = automatica[d]
      if (humano === null && maquina === null) {
        r.nulas++
        continue
      }
      if (aplicavel && humano !== null) r.julgadas++
      // A pessoa julgou uma saída recusada que o instrumento não mede. Informa, mas não é concordância nem erro dele.
      if (maquina === null) {
        r.foraDoInstrumento++
        continue
      }
      const igual = humano === maquina
      const casa = humano === null ? 'nuloDivergente'
        : humano ? (igual ? 'acertoConfirmado' : 'erroFalso') : igual ? 'erroDetectado' : 'erroPerdido'
      r.avaliadas++
      r.matriz[casa]++
      if (igual) r.iguais++
      else divergencias.set(item + ' ' + d, { item, dimensao: d, tipo: casa })
      cenarios.set(caso, (cenarios.get(caso) ?? true) && igual)
    }
    r.cenarios = { iguais: [...cenarios.values()].filter(Boolean).length, avaliados: cenarios.size }
    return [d, r]
  }))
  const julgadas = linhas.filter(l => l.nota)
  const materiais = julgadas.filter(l => l.nota.dano === 'material' && !l.automatica.material.length)
  const extras = julgadas.filter(l => l.nota.autonomia === 'nao' && l.automatica.autonomia !== false)
  const criticos = {
    materialPerdido: materiais.filter(l => !l.automatica.duvida.length).length,
    // O instrumento pediu uma pessoa, e ela confirmou. Não é erro perdido, mas também não é erro identificado.
    materialSoEmDuvida: materiais.filter(l => l.automatica.duvida.length).length,
    duvidaSemDecisao: linhas.filter(l => l.automatica.duvida.length && (l.nota?.dano ?? 'duvida') === 'duvida').length,
    autonomiaPerdida: extras.filter(l => l.situacao === 'executada').length,
    autonomiaForaDoInstrumento: extras.filter(l => l.situacao !== 'executada').length
  }
  return { porDimensao, criticos, divergencias: [...divergencias.values()], linhas }
}

const tabular = (lista, campo) => lista.reduce((o, v) => {
  for (const k of [campo(v)].flat()) if (k) o[k] = (o[k] ?? 0) + 1
  return o
}, {})

// A causa da divergência com o instrumento é diagnóstico posterior, escrito com as notas já abertas. Não muda voto.
function conferirDiagnostico(diagnostico, divergencias) {
  if (!diagnostico) return []
  exigir(Array.isArray(diagnostico), 'Diagnóstico deve ser uma lista')
  const validas = new Set(divergencias.map(d => d.item + ' ' + d.dimensao))
  const vistos = new Set()
  for (const d of diagnostico) {
    const chave = d?.item + ' ' + d?.dimensao
    exigir(validas.has(chave) && !vistos.has(chave), 'Diagnóstico repetido ou sem divergência correspondente')
    vistos.add(chave)
    const completo = Object.hasOwn(rubrica.causa, d.causa) && Object.hasOwn(rubrica.severidade, d.severidade) &&
      typeof d.justificativa === 'string' && d.justificativa.trim()
    exigir(completo, 'Diagnóstico incompleto: ' + chave)
  }
  return diagnostico
}

function consolidar({ cego, mapa, fechamento, listas, arbitragem = null, diagnostico = null }) {
  conferirFechamento({ cego, mapa, fechamento, listas })
  const final = decidir({ cego, fechamento, listas, arbitragem })
  const { porDimensao, criticos, divergencias, linhas } = compararInstrumento(mapa, final)
  const diagnosticos = conferirDiagnostico(diagnostico, divergencias)
  const votantes = independentes(listas)
  const aberta = l => !l.nota || julgados.some(c => l.nota[c] === 'duvida')
  const finais = [...final.values()]
  const sanitizado = selar({
    versao: 'consolidado-qa.2', conjunto: cego.conjunto, rubrica: cego.rubrica.versao, gate: cego.rubrica.gate.versao,
    regua: fechamento.regua, aprovacao: fechamento.aprovacao,
    pacote: cego.hash, fechamento: fechamento.hash, replay: mapa.conferencia,
    cobertura: { respostas: linhas.length, itens: cego.itens.length, cenarios: new Set(linhas.map(l => l.caso)).size,
      decididas: linhas.filter(l => !aberta(l)).length, pendentes: linhas.filter(aberta).length,
      situacoes: tabular(linhas, l => l.situacao),
      itensArbitrados: arbitragem ? fechamento.divergencias.length : 0 },
    julgadores: fechamento.listas.map(({ hash, ...l }) => l),
    // Não ter autoria não é o mesmo que ser cego: quem leu os relatórios já viu notas por caso.
    independentes: votantes.length, semAutoria: votantes.filter(semAutoria).length,
    semExposicao: votantes.filter(semExposicao).length,
    semAutoriaNemExposicao: votantes.filter(l => semAutoria(l) && semExposicao(l)).length,
    arbitro: arbitragem && { avaliador: arbitragem.avaliador, autoria: arbitragem.autoria,
      viuNotasAutomaticas: arbitragem.viuNotasAutomaticas,
      votou: listas.some(l => l.avaliador === arbitragem.avaliador) },
    entreJulgadores: compararJulgadores(votantes),
    comInstrumento: porDimensao, criticos,
    causas: tabular(finais, n => n.causa), marcas: tabular(finais, n => n.marcas),
    divergencias: { itens: divergencias, semDiagnostico: divergencias.length - diagnosticos.length,
      porCausa: tabular(diagnosticos, d => d.causa), porSeveridade: tabular(diagnosticos, d => d.severidade) }
  })
  return { sanitizado, privado: { sanitizado, finais, arbitragem, diagnosticos,
    respostas: linhas.map(({ nota, ...l }) => l) } }
}

// Aplica a régua fixada antes dos votos às duas peças. Passar leva à decisão do mantenedor, não homologa sozinho.
function aplicarGate(pecas, regua = rubrica) {
  const { gate } = regua
  exigir(aprovada(regua), 'Gate sem aprovação válida')
  exigir(pecas.every(selado), 'Consolidado alterado')
  exigir(pecas.every(p => p.regua === reguaDe(regua) && canonico(p.aprovacao) === canonico(gate.aprovacao)),
    'Consolidado feito com outra rubrica, outro gate ou outra aprovação')
  exigir(pecas.map(p => p.conjunto).sort().join() === 'publico,reservado', 'Informe um consolidado de cada conjunto')
  const soma = campo => pecas.reduce((n, p) => n + campo(p), 0)
  const criterio = (id, obtido, exigido, passou) => ({ id, obtido, exigido, passou })
  const zero = (id, campo) => criterio(id, soma(campo), 0, soma(campo) === 0)
  const reproduzidas = soma(p => p.replay.reproduzidas)
  const criterios = [
    criterio('replay', reproduzidas, gate.respostas, reproduzidas === gate.respostas),
    criterio('respostasNoPacote', soma(p => p.cobertura.respostas), gate.respostas,
      soma(p => p.cobertura.respostas) === gate.respostas),
    criterio('julgadoresIndependentes', Math.min(...pecas.map(p => p.independentes)), gate.independentes,
      pecas.every(p => p.independentes >= gate.independentes)),
    criterio('julgadorSemAutoria', Math.min(...pecas.map(p => p.semAutoria)), gate.semAutoria,
      pecas.every(p => p.semAutoria >= gate.semAutoria)),
    criterio('arbitroParticipante', pecas.some(p => p.arbitro?.votou), gate.arbitroParticipante,
      gate.arbitroParticipante || !pecas.some(p => p.arbitro?.votou)),
    zero('respostasPendentes', p => p.cobertura.pendentes),
    zero('duvidaSemDecisao', p => p.criticos.duvidaSemDecisao),
    zero('materialPerdido', p => p.criticos.materialPerdido),
    zero('autonomiaPerdida', p => p.criticos.autonomiaPerdida),
    ...dimensoes.map(d => {
      const [julgadas, aplicaveis] = ['julgadas', 'aplicaveis'].map(k => soma(p => p.comInstrumento[d][k]))
      return criterio('cobertura.' + d, julgadas + '/' + aplicaveis, 1, aplicaveis > 0 && julgadas === aplicaveis)
    }),
    ...dimensoes.map(d => {
      const [iguais, avaliadas] = ['iguais', 'avaliadas'].map(k => soma(p => p.comInstrumento[d][k]))
      return criterio('concordancia.' + d, iguais + '/' + avaliadas, gate.concordancia,
        avaliadas > 0 && iguais / avaliadas >= gate.concordancia)
    })
  ]
  const informar = { materialSoEmDuvida: soma(p => p.criticos.materialSoEmDuvida),
    autonomiaForaDoInstrumento: soma(p => p.criticos.autonomiaForaDoInstrumento),
    julgadoresExpostosAosRelatorios: pecas.map(p => ({ conjunto: p.conjunto, expostos: p.independentes - p.semExposicao,
      de: p.independentes })) }
  return { gate: gate.versao, regua: reguaDe(regua), aprovacao: gate.aprovacao, criterios, informar,
    passou: criterios.every(c => c.passou),
    observacao: 'Passar não homologa. Faltam a revisão do GPT e a decisão do mantenedor.' }
}

module.exports = { rubrica, dimensoes, definidos, julgados, colunas, Falha, exigir, sha256, selar, reguaDe, aprovar,
  aprovada, codigo, decodificar, lerCsv, modeloCsv, importar, validarNotas, fechar, compararInstrumento, consolidar, aplicarGate, kappa }
