'use strict'

// Reconciliação das marcações locais do Alpha com um armazenamento que falha. Carrega o script da interface num
// contexto isolado; nenhum navegador, servidor ou rede.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const codigo = readFileSync(path.join(__dirname, '../interface/alpha-feedback.js'), 'utf8')
const chave = 'limiar.alpha.feedback.1.s1'
const nota = (categoria, comentario = '') => ({ categoria, comentario })

function ambiente(inicial = {}) {
  const dados = new Map(Object.entries(inicial))
  const falhas = { leitura: false, escrita: false }
  const localStorage = {
    getItem: k => {
      if (falhas.leitura) throw Error('leitura')
      return dados.has(k) ? dados.get(k) : null
    },
    setItem: (k, v) => {
      if (falhas.escrita) throw Error('escrita')
      dados.set(k, String(v))
    },
    removeItem: k => {
      if (falhas.escrita) throw Error('escrita')
      dados.delete(k)
    }
  }
  const contexto = vm.createContext({ localStorage })
  vm.runInContext(codigo, contexto)
  const f = contexto.alphaFeedback
  const disco = () => dados.has(chave) ? JSON.parse(dados.get(chave)) : undefined
  const totais = () => {
    const { totais, temporario } = f.contar('s1')
    return { ...Object.fromEntries(Object.entries(totais).filter(([, n]) => n)), temporario }
  }
  return { f, falhas, dados, disco, totais }
}

test('ausência de dados não é falha de leitura', () => {
  const a = ambiente()
  assert.deepEqual(a.totais(), { temporario: false })
  a.falhas.leitura = true
  assert.deepEqual(a.totais(), { temporario: true })
})

test('falha de leitura antes da primeira leitura não sobrescreve as notas salvas', () => {
  const a = ambiente({ [chave]: JSON.stringify({ 2: nota('autonomia', 'antiga') }) })
  a.falhas.leitura = true
  a.f.marcar('s1', 3, nota('interface'))
  assert.deepEqual(a.disco(), { 2: nota('autonomia', 'antiga') })
  // Sem leitura válida, a contagem mostra só o que se sabe e avisa que é parcial.
  assert.deepEqual(a.totais(), { interface: 1, temporario: true })
  a.falhas.leitura = false
  assert.deepEqual(a.totais(), { autonomia: 1, interface: 1, temporario: false })
  assert.deepEqual(a.disco(), { 2: nota('autonomia', 'antiga'), 3: nota('interface') })
})

test('falha transitória preserva as notas, as edições e as exclusões deliberadas', () => {
  const a = ambiente({ [chave]: JSON.stringify({ 2: nota('autonomia'), 4: nota('outro'), 5: nota('lentidao') }) })
  assert.deepEqual(a.totais(), { autonomia: 1, outro: 1, lentidao: 1, temporario: false })
  a.falhas.leitura = true
  a.f.marcar('s1', 4)
  a.f.marcar('s1', 5, nota('narrativa', 'editada'))
  a.f.marcar('s1', 6, nota('interface'))
  // A base conhecida continua contada durante a falha.
  assert.deepEqual(a.totais(), { autonomia: 1, narrativa: 1, interface: 1, temporario: true })
  assert.equal(Object.keys(a.disco()).length, 3)
  a.falhas.leitura = false
  assert.deepEqual(a.totais(), { autonomia: 1, narrativa: 1, interface: 1, temporario: false })
  assert.deepEqual(a.disco(), { 2: nota('autonomia'), 5: nota('narrativa', 'editada'), 6: nota('interface') })
})

test('a reconciliação reaplica as mudanças sobre o que estiver salvo ao recuperar', () => {
  const a = ambiente({ [chave]: JSON.stringify({ 2: nota('autonomia') }) })
  a.totais()
  a.falhas.leitura = true
  a.f.marcar('s1', 2)
  // Outra aba gravou durante a falha; a exclusão deliberada vale só para a revisão 2.
  a.dados.set(chave, JSON.stringify({ 2: nota('autonomia'), 7: nota('outro') }))
  a.falhas.leitura = false
  assert.deepEqual(a.totais(), { outro: 1, temporario: false })
  assert.deepEqual(a.disco(), { 7: nota('outro') })
})

test('apagar tudo durante a falha remove as notas salvas ao recuperar e mantém as marcações posteriores', () => {
  const a = ambiente({ [chave]: JSON.stringify({ 2: nota('autonomia'), 3: nota('outro') }) })
  a.falhas.leitura = true
  a.f.marcar('s1')
  a.f.marcar('s1', 8, nota('lentidao'))
  assert.equal(Object.keys(a.disco()).length, 2)
  a.falhas.leitura = false
  assert.deepEqual(a.totais(), { lentidao: 1, temporario: false })
  assert.deepEqual(a.disco(), { 8: nota('lentidao') })
  a.f.marcar('s1')
  assert.equal(a.disco(), undefined)
})

test('falha de gravação mantém pendências até a gravação voltar', () => {
  const a = ambiente({ [chave]: JSON.stringify({ 2: nota('autonomia') }) })
  a.falhas.escrita = true
  a.f.marcar('s1', 3, nota('interface'))
  a.f.marcar('s1', 2)
  assert.deepEqual(a.totais(), { interface: 1, temporario: true })
  assert.deepEqual(a.disco(), { 2: nota('autonomia') })
  a.falhas.escrita = false
  assert.deepEqual(a.totais(), { interface: 1, temporario: false })
  assert.deepEqual(a.disco(), { 3: nota('interface') })
})

test('conteúdo ilegível nunca é sobrescrito', () => {
  for (const bruto of ['{quebrado', '[]', JSON.stringify({ 2: nota('inventada') })]) {
    const a = ambiente({ [chave]: bruto })
    a.f.marcar('s1', 3, nota('outro'))
    a.f.marcar('s1')
    assert.deepEqual(a.totais(), { temporario: true })
    assert.equal(a.dados.get(chave), bruto)
  }
})
