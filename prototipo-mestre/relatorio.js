'use strict'
// Relatório de uma partida salva: só contagens e tempos, sem nada da história.
// node relatorio.js <partida.mesa> [falas.mesa]   O segundo arquivo recebe, em cópia fechada, as falas com aviso, falha ou desfeitas.
const fs = require('node:fs')
const { abrir, fechar, conferir } = require('./mesa')

// Intervalo maior que este conta como pausa, não como jogo.
const pausa = 20 * 60000

function relatar(p) {
  const todas = [...p.turnos, ...p.desfeitos].sort((a, b) => a.quando < b.quando ? -1 : 1)
  const sessoes = []
  for (const t of todas) {
    const fim = Date.parse(t.quando)
    const atual = sessoes.at(-1)
    if (atual && fim - t.ms - atual.fim <= pausa) atual.fim = fim
    else sessoes.push({ inicio: fim - t.ms, fim })
  }
  const horas = sessoes.reduce((n, s) => n + s.fim - s.inicio, 0) / 3600000
  const esperas = todas.map(t => t.ms / 1000).sort((a, b) => a - b)
  const { itens } = p.caixa
  const gasto = itens.reduce((n, i) => n + (i.custo ?? i.reserva), 0)
  // Uma chamada que falhou e foi repetida com sucesso aparece aqui, mesmo que o jogador não tenha notado.
  const falhas = {}
  for (const i of itens) if (i.status !== 'ok') falhas[i.status] = (falhas[i.status] ?? 0) + 1
  const feitas = p.turnos.flatMap(t => t.chamadas).filter(c => c.ok)
  const tipo = c => c.comando.trim().split(/\s+/)[0]
  const tem = (c, re) => c.linhas.some(l => re.test(l))
  const testes = feitas.filter(c => tem(c, /(SUCESSO|FALHA)\.$/) && ['teste', 'improvisar', 'atacar', 'fugir'].includes(tipo(c)))
  const falhou = testes.filter(c => tem(c, /FALHA\.$/))
  const efeito = c => /--efeito\s+(\S+)/.exec(c.comando)?.[1] ?? 'nenhum'
  return {
    falas: p.turnos.length, desfeitas: p.desfeitos.length, sessoes: sessoes.length, minutos: horas * 60,
    gasto, semRecibo: itens.filter(i => i.custo === null).length, porHora: horas ? gasto / horas : null, chamadasPagas: itens.length,
    porFala: todas.length ? todas.reduce((n, t) => n + t.pagas, 0) / todas.length : 0, esperaMediana: esperas[Math.floor(esperas.length / 2)] ?? 0, esperaPior: esperas.at(-1) ?? 0,
    lutas: feitas.filter(c => tipo(c) === 'combate').length, derrotas: feitas.filter(c => tem(c, /^DERROTA/)).length,
    improvisos: testes.filter(c => tipo(c) === 'improvisar' && efeito(c) !== 'nenhum' && !falhou.includes(c)).length,
    testes: testes.length, falhasNoDado: falhou.length,
    falhasComConsequencia: falhou.filter(c => tem(c, /^Consequência: |^Atitude de .+ → |sofre \d+ de dano/)).length,
    recusados: p.turnos.flatMap(t => t.chamadas).filter(c => !c.ok && !c.barrado).length,
    avisos: p.turnos.filter(t => t.avisos.length).length, avisosQueFicaram: p.turnos.filter(t => t.avisos.some(a => a.startsWith('Ficou: '))).length,
    falhasDeChamada: falhas, descobertas: p.motor.estado.revelados.length, dormiu: p.turnos.some(t => t.dormiu),
    retomadas: (p.aberturas ?? []).filter(a => a.falas).length, retomouDepoisDeDormir: (p.aberturas ?? []).some(a => p.turnos.slice(0, a.falas).some(t => t.dormiu) && p.turnos.length > a.falas),
    confere: conferir(p.motor) ?? 'sim'
  }
}

const suspeitas = p => [...p.turnos, ...p.desfeitos.map(t => ({ ...t, desfeita: true }))]
  .filter(t => t.desfeita || t.avisos.length || t.chamadas.some(c => !c.ok && !c.barrado))

function escrever(r) {
  const n = (v, casas = 1) => v.toFixed(casas).replace('.', ',')
  const falhas = Object.entries(r.falhasDeChamada).map(([k, v]) => k + ' × ' + v).join(', ') || 'nenhuma'
  return [
    'Falas: ' + r.falas + ' · desfeitas: ' + r.desfeitas + ' · sessões: ' + r.sessoes + ' · tempo de jogo: ' + n(r.minutos) + ' min (pausas acima de ' + pausa / 60000 + ' min não contam)',
    'Gasto: US$ ' + n(r.gasto, 4) + ' · por hora de jogo: ' + (r.porHora === null ? 'sem tempo medido' : 'US$ ' + n(r.porHora, 4)) + ' · sem recibo, contadas pelo pior caso: ' + r.semRecibo,
    'Chamadas ao modelo: ' + r.chamadasPagas + ' · por fala: ' + n(r.porFala) + ' · falhas de chamada: ' + falhas,
    'Espera por fala: mediana ' + n(r.esperaMediana) + ' s · pior ' + n(r.esperaPior) + ' s',
    'Lutas: ' + r.lutas + ' · derrotas: ' + r.derrotas + ' · improvisos com efeito: ' + r.improvisos,
    'Testes com dado: ' + r.testes + ' · falhas no dado: ' + r.falhasNoDado + ' · com consequência no motor: ' + r.falhasComConsequencia,
    'Falas com aviso: ' + r.avisos + ' · aviso que ficou: ' + r.avisosQueFicaram + ' · comandos recusados: ' + r.recusados,
    'Fatos descobertos: ' + r.descobertas + ' · dormiu: ' + (r.dormiu ? 'sim' : 'não'),
    'Programa reaberto com a partida em andamento: ' + r.retomadas + ' · reaberto depois de dormir e jogado: ' + (r.retomouDepoisDeDormir ? 'sim' : 'não'),
    'Registro repete igual a partir da semente: ' + r.confere
  ].join('\n')
}

if (require.main === module) {
  const [origem, destino] = process.argv.slice(2)
  const p = abrir(fs.readFileSync(origem, 'utf8'))
  console.log(escrever(relatar(p)))
  if (destino) {
    const lista = suspeitas(p)
    fs.writeFileSync(destino, fechar(lista))
    console.log('\nFalas para ler, em cópia fechada: ' + lista.length + ' em ' + destino)
  }
}

module.exports = { relatar, escrever, suspeitas }
