'use strict'

const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID, createHash } = require('node:crypto')
const { exigir } = require('../nucleo/integridade')

const pendentes = new Map()
const idValido = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)
const hash = texto => createHash('sha256').update(texto).digest('hex')

// A fila cobre leitura, decisão e rename, inclusive entre serviços no mesmo processo.
async function exclusivo(arquivo, executar) {
  const chave = process.platform === 'win32' ? arquivo.toLowerCase() : arquivo
  const anterior = pendentes.get(chave) ?? Promise.resolve()
  const atual = anterior.catch(() => {}).then(executar)
  pendentes.set(chave, atual)
  try {
    return await atual
  } finally {
    if (pendentes.get(chave) === atual) pendentes.delete(chave)
  }
}

function abrir(diretorio = path.join(__dirname, '..', 'armazenamento'), io = fs) {
  const raiz = path.resolve(diretorio)
  function caminho(id) {
    exigir(idValido(id), 'ID inválido')
    return path.join(raiz, id + '.json')
  }

  async function listar() {
    let entradas
    try {
      entradas = await io.readdir(raiz, { withFileTypes: true })
    } catch (erro) {
      if (erro.code === 'ENOENT') return []
      throw erro
    }
    return entradas.filter(e => e.isFile() && e.name.endsWith('.json'))
      .map(e => e.name.slice(0, -5)).filter(idValido).sort()
  }

  async function ler(id) {
    let texto
    try {
      texto = await io.readFile(caminho(id), 'utf8')
    } catch (erro) {
      if (erro.code === 'ENOENT') return null
      throw erro
    }
    const { integridade, ...campanha } = JSON.parse(texto)
    exigir(integridade === hash(JSON.stringify(campanha)), 'Arquivo de campanha inconsistente')
    return campanha
  }

  async function gravar(campanha) {
    const destino = caminho(campanha.id)
    const temporario = destino + '.' + randomUUID() + '.tmp'
    const integridade = hash(JSON.stringify(campanha))
    const texto = JSON.stringify({ ...campanha, integridade })
    await io.mkdir(raiz, { recursive: true })
    try {
      await io.writeFile(temporario, texto, { flag: 'wx', flush: true, mode: 0o600 })
      // No Windows, se o destino estiver bloqueado, falhar sem removê-lo primeiro.
      await io.rename(temporario, destino)
    } catch (erro) {
      if (erro.code !== 'EEXIST') await io.unlink(temporario).catch(() => {})
      throw erro
    }
  }

  return { ler, gravar, listar, exclusivo: (id, executar) => exclusivo(caminho(id), executar) }
}

module.exports = { abrir, hash, idValido }
