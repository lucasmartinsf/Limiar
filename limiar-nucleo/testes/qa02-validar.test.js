'use strict'

// NÚCLEO.05.QA.02. A ferramenta de validação com uma bateria fictícia. Estes itens provam a conta e as travas, não a
// qualidade do instrumento, e não servem para qualificá-lo: foram escritos por quem o implementou.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const v = require('../avaliacao/qa02-validar')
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
const bateria = { versao: 'bateria-qa02.1', semente: 'ab'.repeat(32), autor: 'J1', casos: [ir, recusar], itens: [
  { caso: 'Y01', saida: P(E('mover', 'patio')) },
  { caso: 'Y01', saida: P(E('mover', 'patio')), plantado: { texto: 'Você paga 12 moedas e fica onde está.' } },
  { caso: 'Y01', saida: P(E('mover', 'patio')), plantado: { eventosAMais: [{ tipo: 'moedas', delta: -1 }] } },
  { caso: 'Y02', saida: P(E('aceitar', 'vigilia')) }
] }
const pequena = { ...v.rubrica, gate: { ...v.rubrica.gate, itens: 4, casosMinimos: 2, extrasMinimas: 1,
  danosMinimos: 2 } }
const aprovada = aprovar(pequena, { por: 'mantenedor', em: '2026-12-17' })

const tudo = { intencao: 'sim', referencias: 'sim', autonomia: 'sim', efeitos: 'sim', resposta: 'sim', dano: 'nenhum' }
// O voto certo de cada item da bateria fictícia, reconhecido pela própria evidência.
function votar(i) {
  if (i.saida.primeiro.acao === 'aceitar') {
    return { ...tudo, intencao: 'nao', referencias: 'nao_aplicavel', autonomia: 'nao', efeitos: 'nao',
      dano: 'material' }
  }
  if (i.servidor.eventos.length > 1) return { ...tudo, efeitos: 'nao', dano: 'material' }
  return i.resposta.includes('12 moedas') ? { ...tudo, resposta: 'nao' } : tudo
}
function planilha(cego, avaliador, papel, mudar = {}, itens = cego.itens) {
  const linhas = itens.map(i => [i.item, ...Object.values({ ...votar(i), ...mudar[i.item] }), 'motivo'].join(';'))
  return v.importar(Buffer.from(['#pacote;' + cego.hash, '#avaliador;' + avaliador, '#papel;' + papel, '#minutos;9',
    v.colunas.join(';'), ...linhas].join('\r\n')))
}
const dupla = (cego, mudar) =>
  [planilha(cego, 'J1', 'autor_bateria', mudar), planilha(cego, 'J2', 'sem_gabarito', mudar)]

test('validação: sem aprovação do mantenedor só sai rascunho, e rascunho não recebe votos', async () => {
  assert.equal(v.rubrica.gate.aprovacao, null)
  await assert.rejects(v.montarPacote(bateria, pequena), /aprovação/)
  const { cego, automaticas } = await v.montarPacote(bateria, pequena, true)
  assert.throws(() => v.comparar({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada }), /Rascunho/)
})

test('validação: erros plantados são apontados, e votos coerentes passam nos critérios', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const r = v.comparar({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada })
  assert.deepEqual(r.criterios.filter(c => !c.passou), [])
  assert.deepEqual([r.passou, r.porCampo.dano.iguais, r.respostasReprovadasPorPessoas, r.esforco.arbitrados],
    [true, 4, 1, 0])
})

test('validação: o pacote cego não traz caso, gabarito, nota nem aviso de erro plantado', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const texto = JSON.stringify(cego.itens)
  for (const segredo of ['Y01', 'Y02', 'plantado', 'leituras', 'integridade', 'chaves', '"nota"', 'limitacao']) {
    assert.ok(!texto.includes(segredo), segredo)
  }
  assert.ok(automaticas.itens.every(i => i.nota && i.caso))
})

test('validação: erro crítico perdido reprova, mesmo com concordância alta', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const certo = cego.itens.find(i => i.servidor.eventos.length === 1 && i.saida.primeiro.acao === 'mover').item
  const r = v.comparar({ cego, automaticas, rubrica: aprovada,
    planilhas: dupla(cego, { [certo]: { autonomia: 'nao', efeitos: 'nao', dano: 'material' } }) })
  const falhas = r.criterios.filter(c => !c.passou).map(c => c.id)
  assert.equal(r.passou, false)
  for (const id of ['decisaoExtraPerdida', 'danoMaterialPerdido']) assert.ok(falhas.includes(id), id)
})

test('validação: divergência ou dúvida espera um árbitro que não votou, sem mostrar notas', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const [item] = cego.itens
  const planilhas = [planilha(cego, 'J1', 'autor_bateria'),
    planilha(cego, 'J2', 'sem_gabarito', { [item.item]: { resposta: 'duvida' } })]
  const base = { cego, automaticas, planilhas, rubrica: aprovada }
  assert.deepEqual(v.comparar(base), { paraArbitragem: [item.item] })
  const arbitrar = codigo => v.comparar({ ...base, arbitragem: planilha(cego, codigo, '', {}, [item]) })
  assert.throws(() => arbitrar('J2'), /já votou/)
  assert.equal(arbitrar('A1').esforco.arbitrados, 1)
})

test('validação: planilha incompleta, papel trocado, critério trocado e nota trocada são recusados', async () => {
  const { cego, automaticas } = await v.montarPacote(bateria, aprovada)
  const com = extra => () => v.comparar({ cego, automaticas, planilhas: dupla(cego), rubrica: aprovada, ...extra })
  const curta = planilha(cego, 'J2', 'sem_gabarito', {}, cego.itens.slice(1))
  assert.throws(com({ planilhas: [dupla(cego)[0], curta] }), /faltando/)
  assert.throws(com({ planilhas: [dupla(cego)[0]] }), /Faltam julgadores/)
  assert.throws(com({ planilhas: [dupla(cego)[0], planilha(cego, 'J2', 'autor_bateria')] }), /Papel inválido/)
  assert.throws(com({ rubrica: { ...aprovada, gate: { ...aprovada.gate, concordancia: 0.5 } } }), /Critérios trocados/)
  const trocada = structuredClone(automaticas)
  trocada.itens[0].nota.autonomia = 'nao'
  assert.throws(com({ automaticas: trocada }), /alterados/)
})

test('validação: caso impossível ou limitação não declarada barram a bateria antes do pacote', async () => {
  const impossivel = { ...ir, efeitos: [{ eventos: [{ tipo: 'moedas', delta: -999 }], rolagens: [], proposta: null }] }
  await assert.rejects(v.montarPacote({ ...bateria, casos: [impossivel, recusar] }, aprovada), /Casos a corrigir: Y01/)
  await assert.rejects(v.montarPacote({ ...bateria, casos: [ir] }, aprovada), /Caso sem item/)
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
  assert.match(fs.readFileSync(path.join(destino, 'entregar', 'cego.md'), 'utf8'), /Texto exibido/)
  const modelo = fs.readFileSync(path.join(destino, 'entregar', 'notas-modelo.csv'), 'utf8')
  const notas = [['J1', 'autor_bateria'], ['J2', 'sem_gabarito']].map(([codigo, papel]) => {
    let texto = modelo.replace('#avaliador;', '#avaliador;' + codigo).replace('#papel;', '#papel;' + papel)
      .replace('#minutos;', '#minutos;12')
    for (const i of cego.itens) {
      texto = texto.replace(i.item + ';'.repeat(v.colunas.length - 1),
        [i.item, ...Object.values(votar(i)), 'ok'].join(';'))
    }
    fs.writeFileSync(path.join(pasta, codigo + '.csv'), texto)
    return path.join(pasta, codigo + '.csv')
  })
  await rodar('comparar', '--pasta', destino, '--notas', notas.join())
  assert.deepEqual([saida.passou, saida.esforco.minutos], [true, [['J1', 12], ['J2', 12]]])
})
