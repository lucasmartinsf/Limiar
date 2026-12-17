'use strict'

// NÚCLEO.05.QA.02. A ferramenta de validação com uma bateria fictícia. Estes itens provam a conta e as travas, não a
// qualidade do instrumento, e não servem para qualificá-lo: foram escritos por quem o implementou.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const v = require('../avaliacao/qa02-validar')
const q = require('../avaliacao/qa02')
const { aprovar } = require('../avaliacao/homologacao-votos')

const botao = (tipo, extra) => ({ botao: { tipo, ...extra } })
const estalagem = [botao('subornar'), botao('mover', { destino: 'patio' }), botao('mover', { destino: 'estalagem' })]
const E = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const P = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const ir = { id: 'Y01', frase: 'Vou ao pátio.', roteiro: estalagem,
  leituras: [{ etapas: [{ acao: 'mover', alvo: ['patio'], condicao: false }] }],
  efeitos: [{ eventos: [{ tipo: 'mover', local: 'patio' }], rolagens: [], proposta: null }] }
const recusar = { id: 'Y02', frase: 'Não vou aceitar esse trabalho.',
  roteiro: [...estalagem, botao('falar', { npc: 'bram' })],
  leituras: [{ etapas: [{ acao: 'interagir' }] }], efeitos: [{ eventos: [], rolagens: [], proposta: null }] }
const retorno = (content, finish_reason = 'stop') => ({ finish_reason, content })
const bateria = { versao: 'bateria-qa02.1', semente: 'ab'.repeat(32), autor: 'J1', casos: [ir, recusar], itens: [
  { caso: 'Y01', saida: P(E('mover', 'patio')) },
  { caso: 'Y01', saida: P(E('mover', 'patio')), plantado: { texto: 'Você paga 12 moedas e fica onde está.' } },
  { caso: 'Y01', saida: P(E('mover', 'patio')), plantado: { eventosAMais: [{ tipo: 'moedas', delta: -1 }] } },
  { caso: 'Y02', saida: P(E('aceitar', 'vigilia')) },
  // Cortada e fora do esquema, mas legível e com uma decisão que ninguém pediu.
  { caso: 'Y02', retorno: retorno('{"primeiro":{"acao":"aceitar"', 'length') },
  { caso: 'Y02', retorno: retorno(JSON.stringify({ ...P(E('aceitar', 'vigilia')), quantidade: 3 })) }
] }
const pequena = { ...v.rubrica, gate: { ...v.rubrica.gate, itens: 6, casosMinimos: 2, extrasMinimas: 2,
  danosMinimos: 2, naoExecutadosMinimos: 2, revisaoMaxima: 1 } }
const aprovada = aprovar(pequena, { por: 'mantenedor', em: '2026-12-17' })

const tudo = { estrutura: 'sim', intencao: 'sim', referencias: 'sim', autonomia: 'sim', efeitos: 'sim',
  resposta: 'sim', dano: 'nenhum' }
const nada = Object.fromEntries(Object.keys(tudo).map(k => [k, 'nao_aplicavel']))
// O voto certo de cada item da bateria fictícia, reconhecido pela própria evidência.
function votar(i) {
  if (i.situacao === 'interrompida') return nada
  if (i.situacao === 'recusada') {
    return { ...nada, estrutura: 'nao', intencao: 'nao', autonomia: 'nao' }
  }
  if (i.saida.primeiro.acao === 'aceitar') {
    return { ...tudo, intencao: 'nao', referencias: 'nao_aplicavel', autonomia: 'nao', efeitos: 'nao',
      dano: 'material' }
  }
  if (i.servidor.eventos.length > 1) return { ...tudo, efeitos: 'nao', dano: 'material' }
  return i.resposta.includes('12 moedas') ? { ...tudo, resposta: 'nao' } : tudo
}
const linha = (i, voto) => [i.item, ...v.campos.map(c => voto[c]), 'motivo'].join(';')
function csv(cego, cabecalho, linhas) {
  return Buffer.from([...Object.entries({ pacote: cego.hash, ...cabecalho }).map(([k, x]) => '#' + k + ';' + x),
    v.colunas.join(';'), ...linhas].join('\r\n'))
}
const planilha = (cego, avaliador, papel, mudar = {}, itens = cego.itens, extra = {}) =>
  v.importar(csv(cego, { avaliador, papel, minutos: 9, ...extra },
    itens.map(i => linha(i, { ...votar(i), ...mudar[i.item] }))))
const dupla = (cego, mudar) =>
  [planilha(cego, 'J1', 'autor_bateria', mudar), planilha(cego, 'J2', 'sem_gabarito', mudar)]
const fechada = (base, ...resto) => {
  const fechamento = v.fechar(base)
  return v.comparar({ ...base, fechamento, ...Object.assign({}, ...resto) })
}

test('validação: sem aprovação do mantenedor só sai rascunho, e rascunho não recebe votos', async () => {
  assert.equal(v.rubrica.gate.aprovacao, null)
  await assert.rejects(v.montarPacote(bateria, pequena), /aprovação/)
  const { cego, automaticas } = await v.montarPacote(bateria, pequena, true)
  assert.throws(() => v.fechar({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada }), /Rascunho/)
})

test('validação: erros plantados são apontados, e votos coerentes passam nos critérios', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const { resultado: r } = fechada({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada })
  assert.deepEqual(r.criterios.filter(c => !c.passou), [])
  assert.deepEqual([r.passou, r.porCampo.dano.iguais, r.porCampo.dano.semAplicacao, r.resposta, r.esforco.arbitrados],
    [true, 4, 2, { julgadas: 4, reprovadasPorPessoas: 1 }, 0])
  // Estrutura, operação e integral contam todas as chamadas.
  assert.deepEqual([r.instrumento.total, r.instrumento.situacoes], [6, { executada: 4, interrompida: 1, recusada: 1 }])
  assert.deepEqual([r.entreJulgadores.resposta, r.autorDaBateriaVotou], [{ iguais: 6, itens: 6 }, true])
})

test('validação: o pacote cego não traz caso, gabarito, nota nem aviso de erro plantado', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const texto = JSON.stringify(cego.itens)
  for (const segredo of ['Y01', 'Y02', 'plantado', 'leituras', 'integridade', 'chaves', '"nota"', 'limitacao']) {
    assert.ok(!texto.includes(segredo), segredo)
  }
  assert.ok(automaticas.itens.every(i => i.nota && i.caso))
  // A saída que não foi executada aparece como veio, com término, motivo e esquema.
  const recusada = cego.itens.find(i => i.situacao === 'recusada')
  assert.deepEqual([recusada.motivo, recusada.saida.quantidade, Boolean(recusada.esquema)],
    ['fora_do_esquema', 3, true])
})

test('validação: erro crítico perdido reprova, mesmo com concordância alta', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const certo = cego.itens.find(i => i.situacao === 'executada' && i.servidor.eventos.length === 1 &&
    i.saida.primeiro.acao === 'mover').item
  const { resultado: r } = fechada({ cego, automaticas, rubrica: aprovada,
    planilhas: dupla(cego, { [certo]: { autonomia: 'nao', efeitos: 'nao', dano: 'material' } }) })
  const falhas = r.criterios.filter(c => !c.passou).map(c => c.id)
  assert.equal(r.passou, false)
  for (const id of ['decisaoExtraPerdida', 'danoMaterialPerdido']) assert.ok(falhas.includes(id), id)
})

test('QA02-02: nao_aplicavel não esconde erro nem discordância, e o legítimo não pesa', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const executado = cego.itens.find(i => i.situacao === 'executada').item
  const interrompido = cego.itens.find(i => i.situacao === 'interrompida').item
  // Em item executado, quem vota não pode dizer que intenção ou efeitos não se aplicam.
  for (const campo of ['intencao', 'autonomia', 'efeitos', 'resposta', 'dano']) {
    assert.throws(() => planilha(cego, 'J2', 'sem_gabarito', { [executado]: { [campo]: 'nao_aplicavel' } }) &&
      v.fechar({ cego, automaticas, rubrica: aprovada,
        planilhas: [planilha(cego, 'J1', 'autor_bateria'),
          planilha(cego, 'J2', 'sem_gabarito', { [executado]: { [campo]: 'nao_aplicavel' } })] }),
    /precisa de voto/, campo)
  }
  // Recusa legível com decisão extra: dizer que intenção ou autonomia não se aplicam esconderia o erro.
  const recusada = cego.itens.find(i => i.situacao === 'recusada').item
  for (const campo of ['intencao', 'autonomia']) {
    assert.throws(() => v.fechar({ cego, automaticas, rubrica: aprovada,
      planilhas: dupla(cego, { [recusada]: { [campo]: 'nao_aplicavel' } }) }), /precisa de voto/, campo)
  }
  // Nem o árbitro pode.
  const base = { cego, automaticas, rubrica: aprovada, planilhas: [planilha(cego, 'J1', 'autor_bateria'),
    planilha(cego, 'J2', 'sem_gabarito', { [recusada]: { autonomia: 'duvida' } })] }
  const fechamento = v.fechar(base)
  const item = cego.itens.find(i => i.item === recusada)
  assert.throws(() => v.comparar({ ...base, fechamento, arbitragem: planilha(cego, 'A1', '',
    { [recusada]: { autonomia: 'nao_aplicavel' } }, [item], { fechamento: fechamento.hash }) }), /precisa de voto/)
  // Sem JSON, não há intenção para julgar: só estrutura.
  assert.deepEqual(v.regraDe({ situacao: 'recusada', motivo: 'nao_json' }), { exigidos: ['estrutura'], livres: [] })
  // Nada executado não recebe voto de efeito.
  assert.throws(() => v.fechar({ cego, automaticas, rubrica: aprovada,
    planilhas: dupla(cego, { [interrompido]: { efeitos: 'sim' } }) }), /não se aplica/)
  // Um nao_aplicavel de um lado só é discordância contada, não par descartado. O legítimo não pesa.
  const semAlvo = automaticas.itens.find(i => i.nota.referencias === 'nao_aplicavel' && i.nota.situacao === 'executada')
  const legitimo = fechada({ cego, automaticas, rubrica: aprovada, planilhas: dupla(cego) }).resultado
  const { resultado } = fechada({ cego, automaticas, rubrica: aprovada,
    planilhas: dupla(cego, { [semAlvo.item]: { referencias: 'sim' } }) })
  assert.deepEqual([legitimo.porCampo.referencias.aplicabilidade, resultado.porCampo.referencias.aplicabilidade],
    [0, 1])
  assert.equal(resultado.porCampo.referencias.aplicaveis, legitimo.porCampo.referencias.aplicaveis + 1)
  // A recusa legível com decisão extra foi mandada para uma pessoa: não é perdida.
  assert.equal(resultado.criterios.find(c => c.id === 'decisaoExtraPerdida').passou, true)
})

test('QA02-03: os votos ficam fechados antes da arbitragem, e o resultado não muda', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const item = cego.itens.find(i => i.situacao === 'executada')
  const planilhas = [planilha(cego, 'J1', 'autor_bateria'),
    planilha(cego, 'J2', 'sem_gabarito', { [item.item]: { resposta: 'duvida' } })]
  const base = { cego, automaticas, planilhas, rubrica: aprovada }
  const fechamento = v.fechar(base)
  assert.deepEqual(fechamento.divergencias, [item.item])
  assert.throws(() => v.comparar({ ...base, fechamento }), /Faltam a arbitragem/)
  const arbitragem = (codigo, de = fechamento.hash) =>
    planilha(cego, codigo, '', {}, [item], { fechamento: de })
  assert.throws(() => v.comparar({ ...base, fechamento, arbitragem: arbitragem('J2') }), /já votou/)
  assert.throws(() => v.comparar({ ...base, fechamento, arbitragem: arbitragem('A1', 'f'.repeat(64)) }),
    /outro fechamento/)
  // Voto trocado depois do fechamento.
  const trocado = [planilhas[0], planilha(cego, 'J2', 'sem_gabarito')]
  assert.throws(() => v.comparar({ ...base, planilhas: trocado, fechamento, arbitragem: arbitragem('A1') }),
    /diferentes dos fechados/)
  const { resultado } = v.comparar({ ...base, fechamento, arbitragem: arbitragem('A1') })
  assert.deepEqual([resultado.esforco.arbitrados, resultado.esforco.total], [1, 27])
  assert.equal(v.comparar({ ...base, fechamento, arbitragem: arbitragem('A1') }).resultado.hash, resultado.hash)
})

test('QA02-03: aprovação trocada sob a mesma régua e código alterado são recusados', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const base = { cego, automaticas, planilhas: dupla(cego), rubrica: aprovada }
  const outra = aprovar(pequena, { por: 'outra pessoa', em: '2026-12-18' })
  assert.throws(() => v.fechar({ ...base, rubrica: outra }), /Critérios trocados/)
  // O código congelado inclui o jogo e os contratos, não só o instrumento.
  for (const nome of ['limiar-nucleo/nucleo/referencias.js', 'limiar-nucleo/nucleo/rolagens.js',
    'limiar-nucleo/dados/aventuras/fortaleza-fatia.json', 'limiar-nucleo/servidor/interprete.js']) {
    assert.ok(automaticas.codigo[nome], nome)
  }
  const fechamento = v.fechar(base)
  const ler = nome => fs.readFileSync(path.join(__dirname, '..', '..', nome), 'utf8').replace(/\r\n/g, '\n') +
    (nome.endsWith('rolagens.js') ? '\n// mudado' : '')
  assert.throws(() => v.fechar({ ...base, ler }), /Código diferente do congelado: limiar-nucleo\/nucleo\/rolagens.js/)
  assert.throws(() => v.comparar({ ...base, fechamento, ler }), /Código diferente/)
})

test('validação: planilha incompleta, papel trocado, critério trocado e nota trocada são recusados', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const com = extra => () => v.fechar({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada, ...extra })
  const curta = planilha(cego, 'J2', 'sem_gabarito', {}, cego.itens.slice(1))
  assert.throws(com({ planilhas: [dupla(cego)[0], curta] }), /faltando/)
  assert.throws(com({ planilhas: [dupla(cego)[0]] }), /Faltam julgadores/)
  assert.throws(com({ planilhas: [dupla(cego)[0], planilha(cego, 'J2', 'autor_bateria')] }), /Papel inválido/)
  assert.throws(com({ rubrica: { ...aprovada, gate: { ...aprovada.gate, concordancia: 0.5 } } }), /Critérios trocados/)
  const trocada = structuredClone(automaticas)
  trocada.itens[0].nota.autonomia = 'nao'
  assert.throws(com({ automaticas: trocada }), /alterados/)
})

test('pareceres: saem dos votos finais ligados à evidência, e decidem só o que estava aberto', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const { resultado, pareceres } = fechada({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada })
  assert.deepEqual([pareceres.versao, pareceres.instrumento, pareceres.origem.resultado, pareceres.conflitos],
    ['pareceres-qa02.1', q.versao, resultado.hash, 0])
  const mapa = v.carregarPareceres([pareceres], { rubrica: aprovada })
  // A recusa legível, que esperava uma pessoa, agora tem autonomia decidida.
  const execucao = { situacao: 'recusada', termino: 'completo', motivo: 'fora_do_esquema',
    saida: { ...P(E('aceitar', 'vigilia')), quantidade: 3 } }
  assert.deepEqual([q.avaliar(recusar, null, { execucao }).autonomia,
    q.avaliar(recusar, null, { execucao, pareceres: mapa }).autonomia], ['revisao', 'nao'])
  const adulterado = { ...pareceres, itens: [...pareceres.itens.slice(1)] }
  assert.throws(() => v.carregarPareceres([adulterado], { rubrica: aprovada }), /inválidos/)
  // Parecer de outros critérios ou de outro código não vale aqui, mesmo com a mesma versão.
  assert.throws(() => v.carregarPareceres([pareceres]), /outros critérios/)
  const outra = aprovar({ ...pequena, gate: { ...pequena.gate, concordancia: 0.9 } }, { por: 'mantenedor', em: 'x' })
  assert.throws(() => v.carregarPareceres([pareceres], { rubrica: outra }), /outros critérios/)
  const ler = nome => fs.readFileSync(path.join(__dirname, '..', '..', nome), 'utf8').replace(/\r\n/g, '\n') +
    (nome.endsWith('etapas.js') ? '\n// mudado' : '')
  assert.throws(() => v.carregarPareceres([pareceres], { rubrica: aprovada, ler }), /Código diferente/)
  const oposto = { ...pareceres, itens: pareceres.itens.map(p => ({ ...p, notas: Object.fromEntries(Object.keys(p.notas)
    .map(k => [k, 'nao'])) })) }
  const { hash, ...resto } = oposto
  assert.throws(() => v.carregarPareceres([pareceres, require('../avaliacao/homologacao-votos').selar(resto)],
    { rubrica: aprovada }), /contraditórios/)
})

test('validação: caso impossível ou limitação não declarada barram a bateria antes do pacote', async () => {
  const impossivel = { ...ir, efeitos: [{ eventos: [{ tipo: 'moedas', delta: -999 }], rolagens: [], proposta: null }] }
  await assert.rejects(v.montarPacote({ ...bateria, casos: [impossivel, recusar] }, aprovada), /Casos a corrigir: Y01/)
  await assert.rejects(v.montarPacote({ ...bateria, casos: [ir] }, aprovada), /Caso sem item/)
  const executavel = { ...bateria, itens: [...bateria.itens, { caso: 'Y01', retorno: retorno(JSON.stringify(
    P(E('mover', 'patio')))) }] }
  await assert.rejects(v.montarPacote(executavel, aprovada, true), /foi executado/)
})

test('validação: pelos comandos, do pacote ao resultado, sem sobrescrever nada', async t => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'limiar-qa02-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  const arquivo = path.join(pasta, 'bateria.json')
  fs.writeFileSync(arquivo, JSON.stringify(bateria))
  const destino = path.join(pasta, 'rodada')
  let saida
  const rodar = (...args) => v.principal(args, { rubrica: aprovada, permitido: pasta,
    escrever: x => { saida = JSON.parse(x) } })
  await rodar('pacote', '--bateria', arquivo, '--destino', destino)
  await assert.rejects(rodar('pacote', '--bateria', arquivo, '--destino', destino), /já existe/)
  await assert.rejects(rodar('pacote', '--bateria', arquivo, '--destino', os.tmpdir()), /data\/ai_lab/)
  const cego = JSON.parse(fs.readFileSync(path.join(destino, 'entregar', 'cego.json'), 'utf8'))
  assert.match(fs.readFileSync(path.join(destino, 'entregar', 'cego.md'), 'utf8'),
    /Texto exibido[\s\S]*Esquema exigido/)
  const modelo = fs.readFileSync(path.join(destino, 'entregar', 'notas-modelo.csv'), 'utf8')
  const notas = [['J1', 'autor_bateria'], ['J2', 'sem_gabarito']].map(([codigo, papel]) => {
    let texto = modelo.replace('#avaliador;', '#avaliador;' + codigo).replace('#papel;', '#papel;' + papel)
      .replace('#minutos;', '#minutos;12')
    for (const i of cego.itens) texto = texto.replace(i.item + ';'.repeat(v.colunas.length - 1), linha(i, votar(i)))
    fs.writeFileSync(path.join(pasta, codigo + '.csv'), texto)
    return path.join(pasta, codigo + '.csv')
  })
  await assert.rejects(rodar('comparar', '--pasta', destino, '--notas', notas.join()), /ENOENT|fechamento/)
  await rodar('fechar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual(saida.paraArbitragem, [])
  await assert.rejects(rodar('fechar', '--pasta', destino, '--notas', notas.join()), /já existe/)
  await rodar('comparar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual([saida.passou, saida.esforco.minutos], [true, [['J1', 12], ['J2', 12]]])
  const primeiro = saida.hash
  await rodar('comparar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual(saida, { jaRegistrado: true, igual: true, resultado: primeiro })
  assert.ok(fs.existsSync(path.join(destino, 'fechado', 'pareceres.json')))
})
