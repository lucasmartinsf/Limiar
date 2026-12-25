'use strict'
// Respostas de referência, escritas por um modelo forte sem custo de API, com as mesmas instruções, a mesma cena e o mesmo motor.
// node referencia.js <dados.json> <pasta> cena <n> | motor <n> <comando> [<comando>...] | responder <n> <arquivo.txt> | juntar
const fs = require('node:fs')
const path = require('node:path')
const { mensagens, executarLista, mostrar, numeros } = require('./mestre')

const [arquivo, pasta, acao, n, ...resto] = process.argv.slice(2)
const dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
const local = id => path.join(pasta, id + '.json')
const ler = c => fs.existsSync(local(c.id)) ? JSON.parse(fs.readFileSync(local(c.id), 'utf8')) : { partida: c.partida, chamadas: [] }
const gravar = (c, x) => { fs.mkdirSync(pasta, { recursive: true }); fs.writeFileSync(local(c.id), JSON.stringify(x)) }

if (acao === 'juntar') {
  const r = {}
  for (const c of dados.cenas) {
    const x = ler(c)
    if (!x.texto) throw new Error('Falta a resposta da cena ' + c.id)
    r[c.id] = { texto: x.texto, numeros: numeros(x.partida, c.partida.registro.length, c.partida.estado), chamadas: x.chamadas }
  }
  fs.writeFileSync(path.join(pasta, 'referencias.json'), JSON.stringify(r))
  console.log('referencias.json gravado, com ' + Object.keys(r).length + ' cenas.')
} else {
  const c = dados.cenas[Number(n) - 1]
  if (!c) throw new Error('Cena de 1 a ' + dados.cenas.length)
  const x = ler(c)
  if (acao === 'cena') {
    for (const m of mensagens({ aventura: dados.aventura, ...c })) console.log('\n===== ' + m.role + '\n' + m.content)
  } else if (acao === 'motor') {
    if (x.texto) throw new Error('Esta cena já tem resposta.')
    const saida = executarLista(x.partida, resto)
    x.chamadas.push(...saida)
    gravar(c, x)
    console.log(mostrar(saida))
  } else if (acao === 'responder') {
    x.texto = fs.readFileSync(resto[0], 'utf8').trim()
    gravar(c, x)
    console.log('Resposta da cena ' + n + ' guardada, com ' + x.texto.split(/\s+/).length + ' palavras.')
  } else throw new Error('Ação: cena, motor, responder ou juntar')
}
