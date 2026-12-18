'use strict'

// NÚCLEO.05.QA.02.2c. Conferência da bateria antes do pacote, com saída sanitizada: só hash, versão, régua, contagens
// e ids. Nunca imprime frase, leitura, citados, saída ou gabarito, para que quem opera a rodada não leia o conteúdo.
// Não muda nada: só lê a bateria e roda o mesmo `conferir` da validação.
// Uso, na raiz do repositório: node limiar-nucleo/avaliacao/qa02-preflight.js --bateria data/ai_lab/PASTA/bateria.json
const fs = require('node:fs')
const { parseArgs } = require('node:util')
const v = require('./qa02-validar')
const { reguaDe, aprovada } = require('./homologacao-votos')

async function preflight(arquivo, rubrica = v.rubrica) {
  const b = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  let c = null
  await v.principal(['conferir', '--bateria', arquivo], { rubrica, escrever: x => { c = JSON.parse(x) } })
  const { gate } = rubrica
  const citados = b.casos.filter(caso => Array.isArray(caso.citados))
  const pendencias = [
    ...(aprovada(rubrica) ? [] : ['régua sem aprovação']),
    ...(c.tamanho ? [] : [`itens diferentes de ${gate.itens} ou menos de ${gate.casosMinimos} casos`]),
    ...(c.naoExecutados >= gate.naoExecutadosMinimos ? [] : [`menos de ${gate.naoExecutadosMinimos} não executados`]),
    ...(c.recusados.length ? ['casos recusados no ensaio: ' + c.recusados.map(e => e.id).join(', ')] : [])]
  return { versao: b.versao, bateria: c.bateria, rubrica: rubrica.versao, regua: reguaDe(rubrica),
    aprovada: aprovada(rubrica), itens: c.itens, casos: c.casos, naoExecutados: c.naoExecutados,
    casosComCitados: citados.length, casosComCitadosVazio: citados.filter(caso => !caso.citados.length).length,
    casosSemCitados: b.casos.length - citados.length, limitacoesDeclaradas: c.limitacoes.length,
    recusados: c.recusados.map(e => e.id), pronta: !pendencias.length, pendencias,
    observacao: 'Decisões extras e danos só se confirmam pelos votos, no resultado.' }
}

if (require.main === module) {
  const { values } = parseArgs({ options: { bateria: { type: 'string' } } })
  preflight(values.bateria).then(r => console.log(JSON.stringify(r, null, 2)),
    erro => { console.error(erro.message); process.exitCode = 1 })
}

module.exports = { preflight }
