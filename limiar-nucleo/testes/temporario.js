'use strict'

const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { criarServico } = require('../servidor/campanhas')

async function temporario(t) {
  const pasta = await fs.mkdtempDisposable(path.join(os.tmpdir(), 'limiar-nucleo-'))
  if (t) t.after(() => pasta.remove())
  const diretorio = pasta.path
  const caminho = id => path.join(diretorio, id + '.json')
  const ler = id => fs.readFile(caminho(id), 'utf8')
  const abrir = opcoes => criarServico({ diretorio, ...opcoes })
  return { diretorio, caminho, ler, abrir, remover: () => pasta.remove() }
}

const escritaParcial = {
  ...fs,
  async writeFile(arquivo, texto, opcoes) {
    await fs.writeFile(arquivo, texto.slice(0, 47), opcoes)
    throw new Error('Escrita interrompida')
  }
}

const criar = (servico, operacao = 'nova') => servico.criar({ operacao, revisao: 0 })
const compra = [{ tipo: 'moedas', delta: -2 }, { tipo: 'inventario', item: 'tonico', delta: 1 }]
const rolagem = { chave: 'sorte', quantidade: 4, lados: 20 }

module.exports = { temporario, escritaParcial, criar, compra, rolagem }
