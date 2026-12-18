'use strict'

const { DatabaseSync } = require('node:sqlite')
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const arquivos = require('../arquivos')
const { hash } = arquivos
const { criarServico, ErroOperacao } = require('../campanhas')

// O envelope normal, a revisão da proposta e a contabilidade têm um só ponto de commit.
// O serviço de campanhas serializa e verifica seu próprio formato, sem abrir arquivos de campanhas.
function motor(sessao) {
  let temporario
  const io = {
    async readFile() {
      if (!sessao.save) throw Object.assign(Error(), { code: 'ENOENT' })
      return sessao.save
    },
    async mkdir() {},
    async writeFile(_, texto) { temporario = texto },
    async rename() { sessao.save = temporario },
    async unlink() { temporario = undefined }
  }
  return criarServico({ diretorio: 'alpha-virtual', io })
}

function abrir(diretorio) {
  mkdirSync(diretorio, { recursive: true, mode: 0o700 })
  const { exclusivo } = arquivos.abrir(diretorio)
  const db = new DatabaseSync(path.join(diretorio, 'sessoes.sqlite'))
  db.exec(`
    PRAGMA busy_timeout=2000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS sessoes (
      id TEXT PRIMARY KEY, versao INTEGER NOT NULL, dados TEXT NOT NULL, digest TEXT NOT NULL,
      autorizacao TEXT UNIQUE
    ) STRICT;
  `)
  const inserir = db.prepare('INSERT OR IGNORE INTO sessoes VALUES (?, 1, ?, ?, ?)')
  const atualizar = db.prepare(
    'UPDATE sessoes SET versao = versao + 1, dados = ?, digest = ? WHERE id = ? AND versao = ?')
  function ler(id) {
    const linha = db.prepare('SELECT * FROM sessoes WHERE id = ?').get(id)
    if (!linha) throw new ErroOperacao(404, 'campanha_inexistente')
    const s = JSON.parse(linha.dados)
    if (s.id !== id || linha.digest !== hash(linha.dados)) throw Error('Integridade')
    return { ...s, versao: linha.versao }
  }
  // Compare-and-swap também entre processos. Perder uma disputa nunca repete a chamada.
  function gravar(sessao) {
    const { versao, ...s } = sessao
    const dados = JSON.stringify(s)
    const digest = hash(dados)
    const r = versao ? atualizar.run(dados, digest, s.id, versao)
      : inserir.run(s.id, dados, digest, s.autorizacao)
    if (!r.changes) throw new ErroOperacao(409, 'revisao_divergente')
    sessao.versao = (versao ?? 0) + 1
  }
  return {
    ler, gravar, exclusivo, fechar: () => db.close(),
    listar: () => db.prepare('SELECT id FROM sessoes ORDER BY rowid DESC').all().map(l => l.id)
  }
}

module.exports = { abrir, motor }
