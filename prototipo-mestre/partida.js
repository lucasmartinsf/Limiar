'use strict'
// Uma partida salva: motor, conversa e gasto num arquivo só. Uma fala entra inteira ou não entra.
const fs = require('node:fs')
const { randomBytes } = require('node:crypto')
const { iniciar, passo, conferir, fechar, abrir, hora } = require('./mesa')
const { ca, lugarDe, objetivo } = require('./regras')
const { turno } = require('./mestre')
const { caderno } = require('./caderno')

const formato = 'partida-ia-1'

// Uma fala, com rodadas, recomeço e repetições de rede, cabe nisto. Perto do fim, o mestre só pode narrar.
const porFala = { envios: 14, ms: 90000 }
function criarLimite(relogio = Date.now) {
  const inicio = relogio()
  let envios = 0
  return {
    contar() { if (envios >= porFala.envios || (envios && relogio() - inicio > porFala.ms)) throw new Error('LIMITE'); envios++ },
    apertado: () => envios >= porFala.envios - 3 || relogio() - inicio > porFala.ms * 0.6
  }
}

// O segundo dia fica guardado no mesmo arquivo e só passa a valer na primeira fala depois que a protagonista dorme.
const parte = (aventura, capitulo) => capitulo ? aventura.depois : aventura

function criarPartida(aventura, semente = randomBytes(32).toString('hex')) {
  return { formato, versao: aventura.versao, motor: iniciar(aventura.historia, semente), turnos: [], desfeitos: [], mudancas: 0, capitulo: 0,
    abertura: aventura.abertura, caixa: { itens: [] } }
}

// Grava ao lado e troca, para uma queda no meio não estragar a partida.
function salvar(arquivo, p) {
  fs.writeFileSync(arquivo + '.tmp', fechar(p))
  if (fs.existsSync(arquivo)) fs.copyFileSync(arquivo, arquivo + '.anterior')
  fs.renameSync(arquivo + '.tmp', arquivo)
}

function carregar(arquivo, aventura) {
  let p
  try { p = abrir(fs.readFileSync(arquivo, 'utf8')) } catch {
    throw new Error('A partida salva não abriu: ' + arquivo + '. A versão anterior está em ' + arquivo + '.anterior.')
  }
  if (p.formato !== formato || p.motor.historia.titulo !== aventura.historia.titulo) throw new Error('A partida salva é de outra aventura: ' + arquivo + '. Mova esse arquivo para começar outra.')
  const erro = conferir(p.motor)
  if (erro) throw new Error('A partida salva não confere com os dados: ' + erro)
  // Texto do mestre novo entra sem mais nada. História nova entra como jogada do motor, para o registro continuar repetível.
  if (p.capitulo && !aventura.depois) throw new Error('A partida salva já está no segundo dia, e este arquivo do jogo só tem o primeiro.')
  const { historia } = parte(aventura, p.capitulo)
  if (JSON.stringify(p.motor.historia) !== JSON.stringify(historia)) {
    try { passo(p.motor, { tipo: 'historia', historia: structuredClone(historia) }, null) } catch (recusa) {
      throw new Error(recusa.message + '\nA partida salva está inteira em ' + arquivo + '. Use o arquivo do jogo com que ela começou, ou mova a partida para outra pasta para começar outra.')
    }
  }
  p.mudancas ??= p.turnos.length + (p.desfeitos ??= []).length
  p.versao = aventura.versao
  return p
}

async function jogarFala({ p, aventura, fala, pedir, agora = () => new Date().toISOString(), relogio }) {
  const limite = criarLimite(relogio)
  let motor = structuredClone(p.motor)
  const inicio = Date.now()
  const chamadasPagas = p.caixa.itens.length
  let { capitulo } = p
  if (!capitulo && aventura.depois && p.turnos.some(t => t.dormiu)) {
    capitulo = 1
    // Se não servir, a fala é recusada e a partida fica como estava, à espera de um arquivo corrigido.
    try { passo(motor, { tipo: 'historia', historia: structuredClone(aventura.depois.historia) }, null) } catch { throw new Error('SEGUNDO_DIA') }
  }
  const jogar = () => turno({ aventura: parte(aventura, capitulo).mestre, anteriores: [{ j: null, m: p.abertura }, ...p.turnos], partida: motor, fala, pedir, limite })
  const pronto = structuredClone(motor)
  let r
  // Se o mestre se perder, a fala recomeça uma vez do zero, com os mesmos dados, antes de incomodar o jogador.
  try { r = await jogar() } catch (erro) {
    if (erro.message !== 'SEM_NARRACAO') throw erro
    motor = pronto
    r = await jogar()
  }
  p.motor = motor
  p.capitulo = capitulo
  p.mudancas++
  p.turnos.push({ j: fala, m: r.texto, numeros: r.numeros, quando: agora(), ms: Date.now() - inicio, feitos: r.comandos.filter(c => c.resultado === 'feito').length,
    pagas: p.caixa.itens.length - chamadasPagas, dormiu: r.comandos.some(c => c.cmd.tipo === 'descansar' && c.resultado === 'feito'),
    chamadas: r.chamadas, declarado: r.declarado, avisos: r.avisos })
}

// Desfazer volta a fala inteira. O motor guarda só as últimas jogadas, e o gasto não volta.
function podeDesfazer(p) {
  const t = p.turnos.at(-1)
  return Boolean(t) && t.feitos <= p.motor.historico.length
}
function desfazer(p) {
  if (!podeDesfazer(p)) return false
  const t = p.turnos.pop()
  for (let i = 0; i < t.feitos; i++) passo(p.motor, { tipo: 'desfazer', args: [], op: {} }, null)
  p.desfeitos.push(t)
  p.mudancas++
  return true
}

function vista(p) {
  const alvo = objetivo(p.motor.historia, p.motor.estado)
  const s = p.motor.estado
  const eu = s.p
  const bolsa = s.itens.filter(i => eu.bolsa[i.id]).map(i => i.nome + (eu.bolsa[i.id] > 1 ? ' × ' + eu.bolsa[i.id] : '') + (Object.values(eu.equipamento).includes(i.id) ? ' (em uso)' : ''))
  return {
    n: p.mudancas, abertura: p.abertura, podeDesfazer: podeDesfazer(p), dormiu: !p.capitulo && p.turnos.at(-1)?.dormiu === true,
    turnos: p.turnos.map(({ j, m, numeros }) => ({ j, m, numeros })),
    objetivo: alvo && { texto: alvo.texto, motivo: alvo.motivo },
    ficha: { nome: eu.nome, vida: eu.pv.atuais + ' de ' + eu.pv.maximo, defesa: ca(s), folego: eu.folego.atual, moedas: eu.moedas,
      lugar: lugarDe(s, s.local).nome, hora: hora(s.relogio), bolsa },
    luta: s.combate ? s.combate.ordem.filter(id => id !== eu.id).map(id => [...s.pessoas, ...s.inimigos].find(x => x.id === id)).filter(x => !x.fora)
      .map(x => (x.visto ?? x.nome) + (s.combate.campo[x.id].aliado ? ', ao seu lado' : '') + ': vida ' + x.pv + ' de ' + x.max) : null,
    caderno: caderno(p)
  }
}

module.exports = { criarPartida, salvar, carregar, jogarFala, desfazer, vista }
