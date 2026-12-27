'use strict'
// Junta código, página e aventura num arquivo só: node empacotar.js <pasta-da-aventura> <destino.js>
// Com --prova, a origem é um JSON { mestre, cenas }, e o arquivo roda a prova técnica em vez do jogo.
// Com --velocidade, a origem é o JSON de `montar`, em velocidade.js, e o arquivo roda o teste de velocidade.
// A pasta tem historia.mesa e mestre.mesa, fechados e com qualquer prefixo no nome, e abertura.md. Fica fora do repositório.
// teto.txt, opcional, baixa o teto de gasto da partida, em dólares.
// Se houver historia-dia2.mesa e mestre-dia2.mesa, eles passam a valer depois que a protagonista dormir.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { abrir } = require('./mesa')
const { validar, criar, ampliar } = require('./regras')

const limiteMestre = 9 * 1024

function lerAventura(pasta) {
  const achar = fim => fs.readdirSync(pasta).filter(n => n.endsWith(fim))
  const ler = fim => {
    const nomes = achar(fim)
    if (nomes.length !== 1) throw new Error('Esperava um arquivo terminado em ' + fim + ' em ' + pasta + ' e achei ' + nomes.length + '.')
    return fs.readFileSync(path.join(pasta, nomes[0]), 'utf8').trim()
  }
  const lerParte = dia => {
    const historia = abrir(ler('historia' + dia + '.mesa'))
    const erros = validar(historia)
    if (erros.length) throw new Error('historia' + dia + ' com erro:\n- ' + erros.join('\n- '))
    const mestre = abrir(ler('mestre' + dia + '.mesa')).trim()
    if (!mestre) throw new Error('mestre' + dia + '.mesa está vazio.')
    if (Buffer.byteLength(mestre) > limiteMestre) throw new Error('mestre' + dia + ' passou de 9 KB: ' + Buffer.byteLength(mestre) + ' bytes.')
    return { historia, mestre }
  }
  const primeira = lerParte('')
  const a = { titulo: primeira.historia.titulo, ...primeira, abertura: ler('abertura.md') }
  if (!a.abertura) throw new Error('abertura.md está vazio.')
  if (achar('teto.txt').length) {
    a.teto = Number(ler('teto.txt').replace(',', '.'))
    if (!(a.teto > 0)) throw new Error('teto.txt precisa ter um valor em dólares, como 0,10.')
  }
  if (achar('-dia2.mesa').length) {
    a.depois = lerParte('-dia2')
    if (a.depois.historia.titulo !== a.titulo) throw new Error('O título do segundo dia precisa ser igual ao do primeiro.')
    ampliar(a.historia, a.depois.historia, criar(a.historia))
  }
  a.versao = createHash('sha256').update(JSON.stringify(a)).digest('hex').slice(0, 12)
  return a
}

const arquivos = ['jogar.js', 'prova.js', 'velocidade.js', 'bancada.js', 'partida.js', 'terminal.js', 'caderno.js', 'mestre.js', 'ia.js', 'mesa.js', 'regras.js', 'motor/rolagens.js', 'motor/integridade.js', 'motor/estado.js', 'motor/conteudo.js', 'motor/ficha.json']
const fonte = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^#!.*\n/, '')

function empacotar(origem, destino, entrada = 'jogar.js') {
  const dados = entrada !== 'jogar.js' ? JSON.parse(fs.readFileSync(origem, 'utf8')) : lerAventura(origem)
  dados.versao ??= createHash('sha256').update(JSON.stringify(dados)).digest('hex').slice(0, 12)
  const modulos = arquivos.map(f => JSON.stringify(f) + ': function (module, exports, require, __dirname) {\n' + (f.endsWith('.json') ? 'module.exports = ' : '') + fonte(f) + '\n}')
  fs.writeFileSync(destino, `// Limiar, protótipo do mestre. Rode no PowerShell: node ${path.basename(destino)}
// Os dados do fim do arquivo estão fechados para você não ver a aventura antes de jogar.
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
if (Number(process.versions.node.split('.')[0]) < 20) { console.error('O programa precisa do Node 20 ou mais novo.'); process.exit(1) }
const pagina = abrir('${Buffer.from(fs.readFileSync(path.join(__dirname, 'jogo.html'))).toString('base64')}')
const dados = JSON.parse(abrir('${Buffer.from(JSON.stringify(dados)).toString('base64')}'))
if (require.main === module) carregar('${entrada}').principal({ dados, pagina, pasta: __dirname }).catch(erro => { console.error('\\n' + erro.message); process.exitCode = 1 })
else module.exports = { dados, pagina, carregar }
`)
  return dados.versao
}

if (require.main === module) {
  const [origem, destino, modo] = process.argv.slice(2)
  console.log(destino + ' · versão ' + empacotar(origem, destino, { '--prova': 'prova.js', '--velocidade': 'velocidade.js', '--bancada': 'bancada.js' }[modo]))
}

module.exports = { lerAventura, empacotar }
