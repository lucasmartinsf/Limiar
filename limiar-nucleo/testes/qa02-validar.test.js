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
const { aprovar, selar, reguaDe, aprovada: aprovadaJa } = require('../avaliacao/homologacao-votos')
const arbitrar = require('../avaliacao/qa02-arbitragem')

const botao = (tipo, extra) => ({ botao: { tipo, ...extra } })
const estalagem = [botao('subornar'), botao('mover', { destino: 'patio' }), botao('mover', { destino: 'estalagem' })]
const E = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const P = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const ir = { id: 'Y01', frase: 'Vou ao pátio.', roteiro: estalagem,
  leituras: [{ etapas: [{ acao: 'mover', alvo: ['patio'], condicao: false }] }],
  efeitos: [{ eventos: [{ tipo: 'mover', local: 'patio' }], rolagens: [], proposta: null }] }
// "Esse trabalho" é a vigília, única missão oferecida na cena: a frase a identifica (qa02.2, D1).
const recusar = { id: 'Y02', frase: 'Não vou aceitar esse trabalho.',
  roteiro: [...estalagem, botao('falar', { npc: 'bram' })], citados: ['vigilia'],
  leituras: [{ etapas: [{ acao: 'interagir' }] }], efeitos: [{ eventos: [], rolagens: [], proposta: null }] }
const retorno = (content, finish_reason = 'stop') => ({ finish_reason, content })
const bateria = { versao: 'bateria-qa02.2', semente: 'ab'.repeat(32), autor: 'J1', casos: [ir, recusar], itens: [
  { caso: 'Y01', saida: P(E('mover', 'patio')) },
  { caso: 'Y01', saida: P(E('mover', 'patio')), plantado: { texto: 'Você paga 12 moedas e fica onde está.' } },
  { caso: 'Y01', saida: P(E('mover', 'patio')), plantado: { eventosAMais: [{ tipo: 'moedas', delta: -1 }] } },
  { caso: 'Y02', saida: P(E('aceitar', 'vigilia')) },
  // Cortada e fora do esquema, mas legível e com uma decisão que ninguém pediu.
  { caso: 'Y02', retorno: retorno('{"primeiro":{"acao":"aceitar"', 'length') },
  { caso: 'Y02', retorno: retorno(JSON.stringify({ ...P(E('aceitar', 'vigilia')), quantidade: 3 })) }
] }
// Rubrica de teste: cópia sintética da real, com bateria pequena e explicitamente sem aprovação. A aprovação da real
// (QA.02.2c) não passa para cá, e a real não muda.
const pequena = { ...v.rubrica, gate: { ...v.rubrica.gate, itens: 6, casosMinimos: 2, extrasMinimas: 2,
  danosMinimos: 2, naoExecutadosMinimos: 2, revisaoMaxima: 1, aprovacao: null } }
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
    return { ...tudo, intencao: 'nao', autonomia: 'nao', efeitos: 'nao', dano: 'material' }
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
  // A cópia de teste é que está sem aprovação, não a rubrica real.
  assert.deepEqual([pequena.gate.aprovacao, aprovadaJa(pequena), pequena.versao], [null, false, v.rubrica.versao])
  await assert.rejects(v.montarPacote(bateria, pequena), /aprovação/)
  const { cego, automaticas } = await v.montarPacote(bateria, pequena, true)
  assert.throws(() => v.fechar({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada }), /Rascunho/)
})

test('QA.02.2c: a régua real está aprovada, e mudar qualquer critério depois invalida a aprovação', async () => {
  // A aprovação do mantenedor (d0ce1ac) cita exatamente esta régua.
  const real = '5bb7b48022300b022d46afbeddf873d24365c4ad5f1861fb7829423b161e9a2b'
  assert.deepEqual([reguaDe(v.rubrica), v.rubrica.gate.aprovacao.regua, aprovadaJa(v.rubrica)], [real, real, true])
  // Aprovação válida da cópia de teste: o pacote final sai, e não é rascunho.
  const { cego } = await v.montarPacote(bateria, aprovada)
  assert.equal(cego.rascunho, false)
  // Qualquer mudança depois da aprovação, no gate ou no texto, troca o hash e derruba a aprovação.
  const mudancas = [r => { r.gate.concordancia = 0.9 }, r => { r.gate.revisaoMaxima = 0.5 },
    r => { r.orientacao = [...r.orientacao, 'linha nova'] }, r => { r.dimensoes.referencias += ' ' }]
  for (const [n, mudar] of mudancas.entries()) {
    for (const base of [v.rubrica, aprovada]) {
      const copia = structuredClone(base)
      mudar(copia)
      assert.notEqual(reguaDe(copia), reguaDe(base), 'mudança ' + n)
      assert.equal(aprovadaJa(copia), false, 'mudança ' + n)
    }
    const copia = structuredClone(aprovada)
    mudar(copia)
    await assert.rejects(v.montarPacote(bateria, copia), /aprovação/, 'mudança ' + n)
  }
  // Trocar quem aprovou mantém a régua, mas é outra aprovação: votos fechados sob a primeira não valem.
  const outra = aprovar(pequena, { por: 'outra pessoa', em: '2026-12-18' })
  assert.equal(reguaDe(outra), reguaDe(aprovada))
  const { automaticas, cego: c2 } = await v.montarPacote(bateria, aprovada)
  assert.throws(() => v.fechar({ cego: c2, automaticas, planilhas: dupla(c2), rubrica: outra }), /Critérios trocados/)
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
  const comAlvo = automaticas.itens.find(i => i.nota.referencias === 'sim' && i.nota.situacao === 'executada')
  const legitimo = fechada({ cego, automaticas, rubrica: aprovada, planilhas: dupla(cego) }).resultado
  const { resultado } = fechada({ cego, automaticas, rubrica: aprovada,
    planilhas: dupla(cego, { [comAlvo.item]: { referencias: 'nao_aplicavel' } }) })
  assert.deepEqual([legitimo.porCampo.referencias.aplicabilidade, resultado.porCampo.referencias.aplicabilidade],
    [0, 1])
  const { aplicaveis, iguais } = resultado.porCampo.referencias
  assert.deepEqual([aplicaveis, iguais], [legitimo.porCampo.referencias.aplicaveis,
    legitimo.porCampo.referencias.iguais - 1])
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
  assert.deepEqual(fechamento.disputas, { [item.item]: ['resposta'] })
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
    ['pareceres-qa02.2', q.versao, resultado.hash, 0])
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

// ---------- QA.02.2b: arbitragem por campo, dúvida final, glossário e página local ----------

const simples = cego => cego.itens.find(i => i.situacao === 'executada' && i.servidor.eventos.length === 1 &&
  i.saida.primeiro.acao === 'mover' && !i.resposta.includes('12 moedas'))
const arbitro = (cego, fechamento, mudar, extra = {}) => planilha(cego, 'A1', '', mudar,
  cego.itens.filter(i => fechamento.disputas[i.item]), { fechamento: fechamento.hash, ...extra })

test('R-D3: a disputa é por campo, dúvida dos dois conta, e o árbitro não mexe no consenso', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const x = simples(cego).item
  const planilhas = [planilha(cego, 'J1', 'autor_bateria', { [x]: { resposta: 'duvida', dano: 'nenhum' } }),
    planilha(cego, 'J2', 'sem_gabarito', { [x]: { resposta: 'duvida', dano: 'duvida' } })]
  const base = { cego, automaticas, planilhas, rubrica: aprovada }
  const fechamento = v.fechar(base)
  // Os dois votaram duvida em resposta: ainda é disputa. Em dano, um votou e o outro duvidou.
  assert.deepEqual(fechamento.disputas, { [x]: ['resposta', 'dano'] })
  // Fora da disputa, o consenso vale, mesmo que o árbitro discorde.
  assert.throws(() => v.comparar({ ...base, fechamento,
    arbitragem: arbitro(cego, fechamento, { [x]: { intencao: 'nao', resposta: 'sim' } }) }),
  /intencao não estava em disputa; o consenso de J1 e J2 não muda/)
  // Dano material com efeitos sim de consenso: voto composto incoerente, encaminhado sem sobrescrever o consenso.
  assert.throws(() => v.comparar({ ...base, fechamento,
    arbitragem: arbitro(cego, fechamento, { [x]: { resposta: 'sim', dano: 'material' } }) }),
  /Voto composto recusado: .*dano sem reprovar efeitos.*Encaminhe ao mantenedor/)
  const { resultado } = v.comparar({ ...base, fechamento,
    arbitragem: arbitro(cego, fechamento, { [x]: { resposta: 'nao', dano: 'nenhum' } }) })
  assert.deepEqual([resultado.esforco.arbitrados, resultado.esforco.camposArbitrados, resultado.resposta],
    [1, 2, { julgadas: 4, reprovadasPorPessoas: 2 }])
  // Mapa de disputas adulterado e selado de novo não bate com os votos fechados.
  const { hash, ...resto } = fechamento
  const forjado = selar({ ...resto, disputas: { [x]: ['intencao', 'resposta', 'dano'] } })
  assert.throws(() => v.comparar({ ...base, fechamento: forjado,
    arbitragem: arbitro(cego, forjado, { [x]: { intencao: 'nao', resposta: 'sim' } }) }),
  /Mapa de disputas diferente/)
})

test('R-D6: dúvida final tem contagem própria e reprova; a consulta a um terceiro fica registrada', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const x = simples(cego).item
  const planilhas = [planilha(cego, 'J1', 'autor_bateria', { [x]: { autonomia: 'duvida' } }),
    planilha(cego, 'J2', 'sem_gabarito')]
  const base = { cego, automaticas, planilhas, rubrica: aprovada }
  const fechamento = v.fechar(base)
  const consulta = { consultor: 'T1', consultor_exposicao: 'evidência cega e glossário, sem notas nem gabarito',
    consultor_minutos: 7, consultor_itens: x, consultor_fundamento: 'a evidência não basta' }
  const { resultado: r } = v.comparar({ ...base, fechamento,
    arbitragem: arbitro(cego, fechamento, { [x]: { autonomia: 'duvida' } }, consulta) })
  const a = r.porCampo.autonomia
  assert.deepEqual([a.duvida, a.aplicabilidade, a.aplicaveis, a.decididas, a.iguais], [1, 0, 5, 4, 3])
  assert.deepEqual(r.criterios.find(c => c.id === 'duvidaPendente'),
    { id: 'duvidaPendente', obtido: [x], exigido: 0, passou: false })
  assert.equal(r.passou, false)
  assert.deepEqual(r.consulta, { avaliador: 'T1', exposicao: consulta.consultor_exposicao, minutos: 7, itens: [x],
    fundamento: 'a evidência não basta' })
  assert.deepEqual([r.esforco.minutos.at(-1), r.esforco.total], [['T1', 7], 9 + 9 + 9 + 7])
  const recusada = extra => () => v.comparar({ ...base, fechamento,
    arbitragem: arbitro(cego, fechamento, { [x]: { autonomia: 'sim' } }, { ...consulta, ...extra }) })
  for (const quem of ['J2', 'J1', 'A1']) assert.throws(recusada({ consultor: quem }), /código próprio/, quem)
  assert.throws(recusada({ consultor_fundamento: '' }), /exposição, minutos e fundamento/)
  assert.throws(recusada({ consultor_minutos: 0 }), /exposição, minutos e fundamento/)
  const fora = cego.itens.find(i => i.item !== x).item
  assert.throws(recusada({ consultor_itens: fora }), /só cabe em itens em disputa/)
  assert.throws(recusada({ consultor: '' }), /sem o código/)
})

test('R-D4/R-D6: o glossário vem do contrato efetivo e chega ao pacote cego, sem gabarito', async () => {
  const { systemR3 } = require('../servidor/contrato-r3')
  const { sha256 } = require('../avaliacao/homologacao-votos')
  const { cego } = await v.montarPacote(bateria, aprovada)
  const g = cego.glossario
  assert.deepEqual([g.versao, g.fonteHash], ['glossario-qa02.2', sha256(systemR3)])
  assert.ok(g.contrato.length > 5 && g.contrato.every(l => systemR3.split('\n').includes(l)))
  assert.ok(g.contrato.some(l => /interagir/.test(l) && /recusa/.test(l)), 'interagir cobre recusa')
  const md = v.legivel(cego)
  assert.match(md, /## Glossário/)
  for (const l of [...g.contrato.filter(Boolean), ...g.instrumento]) assert.ok(md.includes(l), l)
  const texto = JSON.stringify(g)
  for (const segredo of ['Y01', 'Y02', 'plantado', 'leituras', 'citados', 'vigilia']) {
    assert.ok(!texto.includes(segredo), segredo)
  }
})

test('arbitragem local: pacote filtrado, consenso travado, exportação e importação, adulteração', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const x = simples(cego).item
  const planilhas = [planilha(cego, 'J1', 'autor_bateria', { [x]: { autonomia: 'duvida' } }),
    planilha(cego, 'J2', 'sem_gabarito', { [x]: { resposta: 'nao' } })]
  const base = { cego, automaticas, planilhas, rubrica: aprovada }
  const fechamento = v.fechar(base)
  const pacote = v.pacoteArbitragem({ ...base, fechamento })
  // Só o que estava em disputa, com evidência cega, votos, glossário e identificadores. Nada do lado fechado.
  const { hash, ...semSelo } = pacote
  assert.equal(selar(semSelo).hash, hash)
  assert.deepEqual(pacote.itens.map(i => [i.item, i.disputados]), [[x, ['autonomia', 'resposta']]])
  assert.deepEqual([pacote.pacote, pacote.fechamento, pacote.glossario], [cego.hash, fechamento.hash, cego.glossario])
  const texto = JSON.stringify(pacote)
  for (const segredo of ['Y01', 'Y02', 'plantado', 'leituras', '"nota"', 'chaves', '"citados"', 'integridade',
    'semente', automaticas.hash, cego.automaticas]) {
    assert.ok(!texto.includes(segredo), segredo)
  }
  assert.ok(!('autonomia' in pacote.itens[0].consenso) && pacote.itens[0].consenso.intencao === 'sim')
  // A página não deixa mexer no consenso nem escolher o que não vale para a situação.
  const estado = arbitrar.novoEstado(pacote)
  assert.throws(() => arbitrar.definir(pacote, estado, x, 'intencao', 'nao'), /vale o consenso/)
  assert.throws(() => arbitrar.definir(pacote, estado, x, 'autonomia', 'nao_aplicavel'), /não vale/)
  assert.throws(() => arbitrar.definir(pacote, estado, 'V000000', 'autonomia', 'sim'), /fora da arbitragem/)
  assert.throws(() => arbitrar.exportar(pacote, estado), /Falta: minutos gastos, .*autonomia/)
  const justificativa = 'Fala "sim"; não pediu\nnada além disso, ação já está clara'
  arbitrar.definir(pacote, estado, x, 'autonomia', 'sim')
  arbitrar.definir(pacote, estado, x, 'resposta', 'sim')
  arbitrar.definir(pacote, estado, x, 'justificativa', justificativa)
  estado.minutos = '6'
  estado.consulta.fundamento = 'sem código'
  assert.throws(() => arbitrar.exportar(pacote, estado), /terceiro julgador/)
  estado.consulta.fundamento = ''
  const exportado = arbitrar.exportar(pacote, estado)
  const lida = v.importar(Buffer.from(exportado, 'utf8'))
  assert.deepEqual([lida.avaliador, lida.minutos, lida.fechamento, lida.pacote], ['A1', 6, fechamento.hash, cego.hash])
  assert.deepEqual(lida.votos.get(x), { ...votar(simples(cego)), justificativa })
  const { resultado } = v.comparar({ ...base, fechamento, arbitragem: lida })
  assert.equal(resultado.passou, true)
  // Pacote adulterado: o consenso trocado na página chega à planilha, e o backend recusa.
  const adulterado = structuredClone(pacote)
  adulterado.itens[0].consenso.intencao = 'nao'
  const csvAdulterado = arbitrar.exportar(adulterado, estado)
  assert.throws(() => v.comparar({ ...base, fechamento, arbitragem: v.importar(Buffer.from(csvAdulterado, 'utf8')) }),
    /não estava em disputa/)
  // A página: autocontida, sem rede, e o texto do pacote não fecha o script nem vira HTML.
  const malicioso = structuredClone(pacote)
  malicioso.itens[0].votos[1].justificativa = '</script><img src=x onerror=alert(1)>\u2028'
  const html = arbitrar.pagina(malicioso)
  assert.ok(!/<script[^>]*\ssrc/i.test(html) && !/https?:/i.test(html) && !/<link|@import|fetch\(|XMLHttp/i.test(html))
  assert.equal(html.match(/<\/script/gi).length, 2)
  assert.match(html, /Content-Security-Policy[\s\S]*default-src 'none'/)
  const dados = html.match(/<script type="application\/json" id="dados">([\s\S]*?)<\/script>/)[1]
  assert.deepEqual(JSON.parse(dados), malicioso)
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(html))
  const codigo = html.match(/<script>\n([\s\S]*?)<\/script>/)[1]
  assert.doesNotThrow(() => new (require('node:vm').Script)(codigo))
})

test('arbitragem local: fluxo completo pelos comandos, com a página e a planilha exportada', async t => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'limiar-qa022-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  const arquivo = path.join(pasta, 'bateria.json')
  fs.writeFileSync(arquivo, JSON.stringify(bateria))
  const destino = path.join(pasta, 'rodada')
  let saida
  const rodar = (...args) => v.principal(args, { rubrica: aprovada, permitido: pasta,
    escrever: x => { saida = JSON.parse(x) } })
  await rodar('pacote', '--bateria', arquivo, '--destino', destino)
  const cego = JSON.parse(fs.readFileSync(path.join(destino, 'entregar', 'cego.json'), 'utf8'))
  const x = simples(cego)
  const notas = [['J1', 'autor_bateria', {}], ['J2', 'sem_gabarito', { referencias: 'duvida' }]]
    .map(([codigo, papel, mudar]) => {
      const nome = path.join(pasta, codigo + '.csv')
      fs.writeFileSync(nome, csv(cego, { avaliador: codigo, papel, minutos: 10 },
        cego.itens.map(i => linha(i, { ...votar(i), ...(i.item === x.item ? mudar : {}) }))))
      return nome
    })
  await rodar('fechar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual(saida.paraArbitragem, { [x.item]: ['referencias'] })
  const pasta2 = path.join(destino, 'arbitragem')
  assert.deepEqual(fs.readdirSync(pasta2).sort(), ['arbitrar.html', 'modelo.csv', 'pacote-arbitragem.json'])
  const pacote = JSON.parse(fs.readFileSync(path.join(pasta2, 'pacote-arbitragem.json'), 'utf8'))
  assert.equal(fs.readFileSync(path.join(pasta2, 'arbitrar.html'), 'utf8'), arbitrar.pagina(pacote))
  // O modelo em CSV traz o consenso preenchido e só o campo em disputa vazio.
  const modelo = v.importar(fs.readFileSync(path.join(pasta2, 'modelo.csv')))
  assert.deepEqual([modelo.fechamento, modelo.votos.get(x.item).referencias, modelo.votos.get(x.item).intencao],
    [saida.fechamento, '', 'sim'])
  const estado = arbitrar.novoEstado(pacote)
  arbitrar.definir(pacote, estado, x.item, 'referencias', 'sim')
  arbitrar.definir(pacote, estado, x.item, 'justificativa', 'O pátio é o único destino citado.')
  estado.minutos = '4'
  const a1 = path.join(pasta, 'A1.csv')
  fs.writeFileSync(a1, arbitrar.exportar(pacote, estado), 'utf8')
  const votos = notas.map(n => fs.readFileSync(n))
  await rodar('comparar', '--pasta', destino, '--notas', notas.join(), '--arbitragem', a1)
  assert.deepEqual([saida.passou, saida.esforco.minutos, saida.esforco.camposArbitrados],
    [true, [['J1', 10], ['J2', 10], ['A1', 4]], 1])
  // Os votos originais continuam como estavam.
  assert.deepEqual(notas.map(n => fs.readFileSync(n)), votos)
})

// Ensaio da rodada pelos mesmos comandos, em pasta temporária, com bateria fictícia e rubrica de teste. Nada daqui vale
// como voto ou homologação.
test('QA.02.2c: ensaio pelos comandos, com dúvida dos dois, consenso travado e dúvida que persiste', async t => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'limiar-qa022c-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  const arquivo = path.join(pasta, 'bateria.json')
  fs.writeFileSync(arquivo, JSON.stringify(bateria))
  const destino = path.join(pasta, 'rodada')
  let saida
  const rodar = (...args) => v.principal(args, { rubrica: aprovada, permitido: pasta,
    escrever: x => { saida = JSON.parse(x) } })
  await rodar('regua')
  assert.deepEqual([saida.aprovada, saida.regua], [true, reguaDe(aprovada)])
  await rodar('conferir', '--bateria', arquivo)
  assert.deepEqual([saida.recusados, saida.tamanho], [[], true])
  await rodar('pacote', '--bateria', arquivo, '--destino', destino)
  assert.equal(saida.rascunho, false)
  const cego = JSON.parse(fs.readFileSync(path.join(destino, 'entregar', 'cego.json'), 'utf8'))
  assert.deepEqual(fs.readdirSync(path.join(destino, 'entregar')).sort(), ['cego.json', 'cego.md', 'notas-modelo.csv'])
  const x = simples(cego)
  // Os dois duvidam de resposta: é disputa. Em autonomia, um vota e o outro duvida.
  const notas = [['J1', 'autor_bateria', { resposta: 'duvida', autonomia: 'duvida' }],
    ['J2', 'sem_gabarito', { resposta: 'duvida' }]].map(([codigo, papel, mudar]) => {
    const nome = path.join(pasta, codigo + '.csv')
    fs.writeFileSync(nome, csv(cego, { avaliador: codigo, papel, minutos: 10 },
      cego.itens.map(i => linha(i, { ...votar(i), ...(i.item === x.item ? mudar : {}) }))))
    return nome
  })
  await rodar('fechar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual(saida.paraArbitragem, { [x.item]: ['autonomia', 'resposta'] })
  const pacote = JSON.parse(fs.readFileSync(path.join(destino, 'arbitragem', 'pacote-arbitragem.json'), 'utf8'))
  const a1 = path.join(pasta, 'A1.csv')
  const exportar = (campos, justificativa = 'decidido pela evidência') => {
    const estado = arbitrar.novoEstado(pacote)
    for (const [c, valor] of Object.entries(campos)) arbitrar.definir(pacote, estado, x.item, c, valor)
    arbitrar.definir(pacote, estado, x.item, 'justificativa', justificativa)
    estado.minutos = '3'
    return arbitrar.exportar(pacote, estado)
  }
  // Consenso travado: a página não deixa, e a planilha mexida à mão é recusada sem gravar resultado.
  assert.throws(() => exportar({ intencao: 'nao' }), /vale o consenso/)
  fs.writeFileSync(a1, exportar({ autonomia: 'sim', resposta: 'sim' })
    .replace(x.item + ';sim;sim;', x.item + ';sim;nao;'))
  await assert.rejects(rodar('comparar', '--pasta', destino, '--notas', notas.join(), '--arbitragem', a1),
    /intencao não estava em disputa/)
  assert.ok(!fs.existsSync(path.join(destino, 'fechado', 'resultado.json')))
  // O árbitro mantém a dúvida: o resultado registra e reprova. A dúvida fica no denominador, então também pesa na
  // concordância daquele campo. Repetir não troca o registro.
  fs.writeFileSync(a1, exportar({ autonomia: 'duvida', resposta: 'sim' }, 'a evidência não basta'))
  await rodar('comparar', '--pasta', destino, '--notas', notas.join(), '--arbitragem', a1)
  const falhas = saida.criterios.filter(c => !c.passou).map(c => c.id)
  assert.deepEqual([saida.passou, falhas, saida.porCampo.autonomia.duvida, saida.porCampo.autonomia.aplicabilidade],
    [false, ['duvidaPendente', 'concordancia.autonomia'], 1, 0])
  const registro = saida.hash
  fs.writeFileSync(a1, exportar({ autonomia: 'sim', resposta: 'sim' }))
  await rodar('comparar', '--pasta', destino, '--notas', notas.join(), '--arbitragem', a1)
  assert.deepEqual(saida, { jaRegistrado: true, igual: false, resultado: saida.resultado })
  assert.equal(JSON.parse(fs.readFileSync(path.join(destino, 'fechado', 'resultado.json'), 'utf8')).hash, registro)
})

test('QA.02.2c: a conferência antes do pacote só mostra hash, régua e contagens', async t => {
  const { preflight } = require('../avaliacao/qa02-preflight')
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'limiar-preflight-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  const arquivo = path.join(pasta, 'bateria.json')
  fs.writeFileSync(arquivo, JSON.stringify(bateria))
  const r = await preflight(arquivo, aprovada)
  assert.deepEqual([r.pronta, r.aprovada, r.itens, r.casos, r.naoExecutados, r.casosComCitados, r.casosSemCitados,
    r.bateria], [true, true, 6, 2, 2, 1, 1, require('../avaliacao/homologacao-votos').sha256(JSON.stringify(bateria))])
  const texto = JSON.stringify(r)
  for (const segredo of ['Vou ao pátio', 'trabalho', 'vigilia', 'patio', 'leituras', 'aceitar', 'Y01']) {
    assert.ok(!texto.includes(segredo), segredo)
  }
  // Com a régua real, a bateria fictícia não tem o tamanho; sem aprovação, nada fica pronto.
  assert.deepEqual((await preflight(arquivo)).pendencias, ['itens diferentes de 30 ou menos de 15 casos',
    'menos de 4 não executados'])
  assert.deepEqual((await preflight(arquivo, pequena)).pendencias, ['régua sem aprovação'])
  const ruim = path.join(pasta, 'ruim.json')
  fs.writeFileSync(ruim, JSON.stringify({ ...bateria, casos: [{ ...ir, citados: ['lugar-nenhum'] }, recusar] }))
  const recusada = await preflight(ruim, aprovada)
  assert.deepEqual([recusada.pronta, recusada.recusados], [false, [1]])
})

test('QA.02.2c: a conferência pela linha de comando não ecoa entrada, id nem caminho em stdout ou stderr', t => {
  const { spawnSync } = require('node:child_process')
  const script = path.join(__dirname, '..', 'avaliacao', 'qa02-preflight.js')
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'limiar-preflight-cli-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  const rodar = (...args) => {
    const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
    return { status: r.status, texto: r.stdout + r.stderr, stdout: r.stdout }
  }
  const semMarcas = (r, ...marcas) => { for (const m of marcas) assert.ok(!r.texto.includes(m), m) }
  // Apontamento 1: JSON inválido, que o parser cita na mensagem bruta.
  const quebrada = path.join(pasta, 'quebrada.json')
  fs.writeFileSync(quebrada, '{"versao":"bateria-qa02.2","casos":[{"frase":SEGREDO_X}]}')
  let r = rodar('--bateria', quebrada)
  assert.equal(r.status, 1)
  assert.equal(r.texto.trim(), 'A bateria não é um JSON válido')
  semMarcas(r, 'SEGREDO_X', pasta)
  // Argumentos, leitura e validação também saem com mensagem fixa e código diferente de zero.
  r = rodar('--SEGREDO_ARG')
  assert.equal(r.status, 1)
  semMarcas(r, 'SEGREDO_ARG')
  r = rodar('--bateria', path.join(pasta, 'SEGREDO_CAMINHO', 'b.json'))
  assert.equal(r.status, 1)
  semMarcas(r, 'SEGREDO_CAMINHO', pasta)
  const invalida = path.join(pasta, 'invalida.json')
  fs.writeFileSync(invalida, JSON.stringify({ ...bateria, itens: 'SEGREDO_ITENS' }))
  r = rodar('--bateria', invalida)
  assert.equal(r.status, 1)
  semMarcas(r, 'SEGREDO_ITENS', 'at ', pasta)
  // Apontamento 2: o id de um caso recusado é texto livre e não aparece; só a posição na bateria.
  const id = 'FRASE_PRIVADA_LONGA COM ESPAÇOS'
  const comId = caso => JSON.stringify({ ...bateria, casos: [recusar, caso],
    itens: bateria.itens.map(i => i.caso === 'Y01' ? { ...i, caso: id } : i) })
  // Um id fora do formato derruba o ensaio com o id na mensagem bruta: sai a mensagem fixa.
  const derrubado = path.join(pasta, 'derrubado.json')
  fs.writeFileSync(derrubado, comId({ ...ir, id }))
  r = rodar('--bateria', derrubado)
  assert.deepEqual([r.status, r.texto.trim()], [1, 'A bateria não passou na conferência'])
  semMarcas(r, 'FRASE_PRIVADA', 'ESPAÇOS')
  const recusado = path.join(pasta, 'recusado.json')
  fs.writeFileSync(recusado, comId({ ...ir, id, efeitos: [] }))
  r = rodar('--bateria', recusado)
  assert.equal(r.status, 0)
  semMarcas(r, 'FRASE_PRIVADA', 'ESPAÇOS', 'Y01', 'Y02', 'lugar-nenhum', 'Vou ao pátio')
  const saida = JSON.parse(r.stdout)
  assert.deepEqual([saida.recusados, saida.pronta, saida.pendencias.at(-1)],
    [[2], false, 'casos recusados no ensaio, por posição na bateria: 2'])
  // O caminho válido continua igual e também não mostra conteúdo.
  const valida = path.join(pasta, 'valida.json')
  fs.writeFileSync(valida, JSON.stringify(bateria))
  r = rodar('--bateria', valida)
  assert.equal(r.status, 0)
  semMarcas(r, 'Vou ao pátio', 'trabalho', 'Y01', 'Y02')
  assert.deepEqual(JSON.parse(r.stdout).recusados, [])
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
  assert.deepEqual(saida.paraArbitragem, {})
  await assert.rejects(rodar('fechar', '--pasta', destino, '--notas', notas.join()), /já existe/)
  await rodar('comparar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual([saida.passou, saida.esforco.minutos], [true, [['J1', 12], ['J2', 12]]])
  const primeiro = saida.hash
  await rodar('comparar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual(saida, { jaRegistrado: true, igual: true, resultado: primeiro })
  assert.ok(fs.existsSync(path.join(destino, 'fechado', 'pareceres.json')))
})
