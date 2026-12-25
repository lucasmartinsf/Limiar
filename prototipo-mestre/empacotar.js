'use strict'
// Junta código, página e dados num arquivo só: node empacotar.js <dados.json> <referencias.json> <destino.js>
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const [dadosEm, refsEm, destino] = process.argv.slice(2)
const dados = { ...JSON.parse(fs.readFileSync(dadosEm, 'utf8')), referencias: JSON.parse(fs.readFileSync(refsEm, 'utf8')) }
for (const c of dados.cenas) if (!dados.referencias[c.id]?.texto) throw new Error('Sem referência: ' + c.id)
const arquivos = ['dia1.js', 'mestre.js', 'ia.js', 'mesa.js', 'regras.js', 'motor/rolagens.js', 'motor/integridade.js', 'motor/estado.js', 'motor/conteudo.js', 'motor/ficha.json']
const fonte = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^#!.*\n/, '')
dados.versao = createHash('sha256').update(arquivos.map(fonte).join('') + JSON.stringify(dados)).digest('hex').slice(0, 12)
const modulos = arquivos.map(f => JSON.stringify(f) + ': function (module, exports, require, __dirname) {\n' + (f.endsWith('.json') ? 'module.exports = ' : '') + fonte(f) + '\n}')
fs.writeFileSync(destino, `// Limiar, dia 1: teste do modelo barato. Rode no PowerShell: node ${path.basename(destino)}
// Os dados do fim do arquivo estão fechados para você não ver as respostas antes de comparar.
'use strict'
const modulos = {
${modulos.join(',\n')}
}
const prontos = {}
function carregar(nome) {
  if (prontos[nome]) return prontos[nome].exports
  const module = prontos[nome] = { exports: {} }
  const pedir = alvo => {
    if (!alvo.startsWith('.')) return require(alvo)
    const id = require('node:path').posix.join(require('node:path').posix.dirname(nome), alvo)
    return carregar([id, id + '.js', id + '.json'].find(x => modulos[x]))
  }
  modulos[nome](module, module.exports, pedir, __dirname)
  return module.exports
}
const abrir = t => Buffer.from(t, 'base64').toString('utf8')
if (Number(process.versions.node.split('.')[0]) < 20) { console.error('Este teste precisa do Node 20 ou mais novo.'); process.exit(1) }
const pagina = abrir('${Buffer.from(fs.readFileSync(path.join(__dirname, 'pagina.html'))).toString('base64')}')
const dados = JSON.parse(abrir('${Buffer.from(JSON.stringify(dados)).toString('base64')}'))
if (require.main === module) carregar('dia1.js').principal({ dados, pagina, pasta: __dirname }).catch(erro => { console.error('\\n' + erro.message); process.exitCode = 1 })
else module.exports = { dados, pagina, carregar }
`)
console.log(destino + ' · versão ' + dados.versao)
