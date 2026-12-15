'use strict'

// Exclusivo para as respostas arquivadas em 05.R. Não consulta catálogo nem provedor externo.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { createHash } = require('node:crypto')
const { cenarios, a } = require('./cenarios')
const { criarInterprete } = require('../servidor/interprete')
const { projetar } = require('../servidor/http')
const { executarProposta, avaliarOriginal, avaliar, falha } = require('./avaliador')
const { avaliarConsolidada } = require('./consolidacao')

const hashes = {
  'oficial.jsonl': 'beba19dc7ec78f65b96a816c269c3660a5a10ad8cc3ea80dee49d448438a3401',
  'extra.jsonl': '6b5e31e55acfaee8ccc134ce6e97d42b38699d6ef1e2b7947fd98125869ff066',
  'extra.json': '3d649dae931629d217d651d2009f4c4a82001916f6c730d4e6e579d34e9700c9'
}

async function reavaliar(pasta) {
  function ler(nome) {
    const dados = readFileSync(join(pasta, nome))
    assert.equal(createHash('sha256').update(dados).digest('hex'), hashes[nome], nome)
    return dados.toString('utf8').trim()
  }
  const extras = JSON.parse(ler('extra.json')).map(x => {
    const c = cenarios.find(c => c.id === x.base)
    for (const k of ['passos', 'resultados', 'efeitos', 'dados']) assert.deepEqual(x[k], c[k])
    return { ...c, id: x.id, fonte: x }
  })
  const linhas = []
  const chaves = new Set()
  for (const lote of ['oficial', 'extra']) {
    let modelo
    for (const r of ler(lote + '.jsonl').split('\n').map(JSON.parse)) {
      if (r.type === 'start') modelo = r.model
      if (r.type !== 'response') continue
      const c = (lote === 'oficial' ? cenarios : extras).find(c => c.id === r.id)
      const chave = [lote, r.i, r.id].join('-')
      assert(!chaves.has(chave))
      chaves.add(chave)
      const linha = { chave, lote, modelo, id: r.id, original: r.result ?? { erro: r.err } }
      if (r.meta.error || r.meta.finish === 'length') {
        assert(!r.proposal && !r.result)
        linha.r1 = falha(c.id, r.meta.error ? r.err : 'TRUNCADA')
      } else {
        const interpretar = criarInterprete({
          mock: () => ({ output: JSON.parse(r.meta.raw) }), observar() {}, contrato: 'nucleo-05'
        })
        const visao = projetar(a, { estado: c.estado, chat: c.chat })
        const validar = () => interpretar(visao, c.fonte.frase, c.id)
        if (!r.proposal) {
          assert.equal(r.err, 'INVALID')
          await assert.rejects(validar, /INVALID/)
          linha.r1 = falha(c.id, 'SCHEMA')
        } else {
          const p = await validar()
          assert.deepEqual(p, r.proposal)
          const execucao = executarProposta(c, p)
          assert.deepEqual(avaliarOriginal(c, p, execucao), r.result, chave)
          linha.r1 = avaliar(c, p, execucao)
          linha.consolidada = avaliarConsolidada(c, p, execucao)
          const { eventos, faces, textos, etapas } = execucao
          linha.execucao = { eventos, faces, textos, etapas }
        }
      }
      linha.consolidada ??= linha.r1
      linhas.push(linha)
    }
  }
  assert.equal(linhas.length, 526)
  return linhas
}

if (require.main === module) {
  reavaliar(process.argv[2]).then(linhas => {
    for (const linha of linhas) console.log(JSON.stringify(linha))
  }).catch(e => { console.error(e); process.exitCode = 1 })
}

module.exports = { reavaliar }
