'use strict'

// NÚCLEO.05.QA.02.2c. Conferência da bateria antes do pacote, com saída sanitizada: só hash, versão, régua, contagens
// e posições de casos. Nunca imprime frase, leitura, citados, saída, gabarito nem id de caso, para que quem opera a
// rodada não leia o conteúdo. Erros saem com mensagens fixas: nada da entrada, do caminho ou da pilha vai ao terminal.
// Não muda nada: só lê a bateria e roda o mesmo `conferir` da validação.
// Uso, na raiz do repositório: node limiar-nucleo/avaliacao/qa02-preflight.js --bateria data/ai_lab/PASTA/bateria.json
const fs = require('node:fs')
const { parseArgs } = require('node:util')
const v = require('./qa02-validar')
const { reguaDe, aprovada } = require('./homologacao-votos')

// Erro com mensagem fixa, que pode ir ao terminal.
class Recusa extends Error {}
// Mensagens do `conferir` que são texto fixo; qualquer outra falha vira a genérica.
const fixas = new Set(['Bateria sem versão, semente ou código de autor válidos', 'Casos repetidos',
  'Caso sem item ou item sem caso', 'Cada item tem saida ou retorno, não os dois'])
const generica = 'A conferência falhou; detalhes omitidos para não expor a bateria'

async function preflight(arquivo, rubrica = v.rubrica) {
  let texto, b, c = null
  try { texto = fs.readFileSync(arquivo, 'utf8') } catch { throw new Recusa('Não foi possível ler a bateria') }
  try { b = JSON.parse(texto) } catch { throw new Recusa('A bateria não é um JSON válido') }
  try {
    await v.principal(['conferir', '--bateria', arquivo], { rubrica, escrever: x => { c = JSON.parse(x) } })
  } catch (erro) {
    throw new Recusa(fixas.has(erro?.message) ? erro.message : 'A bateria não passou na conferência')
  }
  const { gate } = rubrica
  const citados = b.casos.filter(caso => Array.isArray(caso.citados))
  // Posição do caso na bateria, a partir de 1. O id é texto livre do autor e não é mostrado.
  const recusados = c.recusados.map(e => b.casos.findIndex(caso => caso.id === e.id) + 1)
  const pendencias = [
    ...(aprovada(rubrica) ? [] : ['régua sem aprovação']),
    ...(c.tamanho ? [] : [`itens diferentes de ${gate.itens} ou menos de ${gate.casosMinimos} casos`]),
    ...(c.naoExecutados >= gate.naoExecutadosMinimos ? [] : [`menos de ${gate.naoExecutadosMinimos} não executados`]),
    ...(recusados.length ? ['casos recusados no ensaio, por posição na bateria: ' + recusados.join(', ')] : [])]
  return { versao: b.versao, bateria: c.bateria, rubrica: rubrica.versao, regua: reguaDe(rubrica),
    aprovada: aprovada(rubrica), itens: c.itens, casos: c.casos, naoExecutados: c.naoExecutados,
    casosComCitados: citados.length, casosComCitadosVazio: citados.filter(caso => !caso.citados.length).length,
    casosSemCitados: b.casos.length - citados.length, limitacoesDeclaradas: c.limitacoes.length,
    recusados, pronta: !pendencias.length, pendencias,
    observacao: 'Decisões extras e danos só se confirmam pelos votos, no resultado.' }
}

async function cli(args) {
  let arquivo
  try { arquivo = parseArgs({ args, options: { bateria: { type: 'string' } } }).values.bateria } catch { }
  if (!arquivo) throw new Recusa('Uso: --bateria data/ai_lab/PASTA/bateria.json')
  return preflight(arquivo)
}

if (require.main === module) {
  cli(process.argv.slice(2)).then(r => console.log(JSON.stringify(r, null, 2)),
    erro => { console.error(erro instanceof Recusa ? erro.message : generica); process.exitCode = 1 })
}

module.exports = { preflight, cli, Recusa }
