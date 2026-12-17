'use strict'

// NÚCLEO.05.QA.02. Compara, só no conjunto público, três medidas das mesmas saídas já gravadas: a régua antiga no
// servidor da época, a régua nova no servidor da época e a régua nova no servidor atual. A primeira diferença é de
// régua; a segunda, de servidor. Não chama modelos, não lê o conjunto reservado e não recalcula a nota oficial.
const fs = require('node:fs')
const path = require('node:path')
const { encenar, acervo, configuracoes } = require('./r3')
const { selar, exigir } = require('./homologacao-votos')
const { criarInterprete } = require('../servidor/interprete')
const q = require('./qa02')

const pasta = path.join(__dirname, '..', '..', 'data', 'ai_lab', 'nucleo-05qa', 'publico')
const antigas = ['estrutura', 'intencao', 'efeitos', 'resposta', 'autonomia']
// A régua antiga julgava o alvo dentro da intenção. Só assim as duas podem ser postas lado a lado.
const equivalente = (n, d) => d !== 'intencao' ? n[d]
  : [n.intencao, n.referencias].includes('nao') ? 'nao' : [n.intencao, n.referencias].includes('revisao') ? 'revisao'
    : n.intencao
const dito = v => v === true ? 'sim' : v === false ? 'nao' : 'nao_aplicavel'

function ler(nome) {
  const { hash, ...conteudo } = JSON.parse(fs.readFileSync(path.join(pasta, nome), 'utf8'))
  exigir(selar(conteudo).hash === hash, 'Evidência pública alterada: ' + nome)
  return { hash, ...conteudo }
}

// O pacote cego guarda a evidência inteira, menos a semente. O contador sai do mesmo roteiro, que é público.
function reconstruir({ saida, estado, servidor, resposta }, sorteio) {
  const { etapas, eventos, rolagens, proposta } = servidor
  return { antes: estado.antes, depois: estado.depois, exibido: resposta, sorteio,
    registro: { proposta: saida, eventos, rolagens, interacao: { etapas, ...(proposta && { proposta }) } } }
}

async function comparar() {
  const cego = ler('entregar/cego.json')
  const mapa = ler('fechado/mapa.json')
  exigir(cego.conjunto === 'publico' && mapa.pacote === cego.hash, 'Só o pacote público encerrado pode ser comparado')
  const { finais } = JSON.parse(fs.readFileSync(path.join(pasta, 'fechado', 'consolidado-8ab0d48f.json'), 'utf8'))
  const votos = new Map(finais.map(v => [v.item, v]))
  const evidencias = new Map(cego.itens.map(i => [i.item, i]))
  const linhas = []
  for (const { item, respostas } of mapa.itens) {
    const i = evidencias.get(item)
    for (const { configuracao, caso: id, automatica } of respostas) {
      const caso = acervo.casos.find(c => c.id === id)
      const execucao = { situacao: i.situacao, termino: i.termino, motivo: i.motivo }
      const { contador } = await encenar(caso, async ({ ler: campanha }) => campanha())
      const resultado = i.servidor && reconstruir(i, { semente: acervo.semente, contador })
      const { contrato } = configuracoes.find(c => c.id === configuracao)
      const interpretar = criarInterprete({ contrato, observar() {}, mock: () => ({ output: i.saida }) })
      const atual = await q.jogar(caso, i.situacao === 'interrompida' ? () => null : interpretar)
      linhas.push({ item, caso: id, antiga: automatica, voto: votos.get(item),
        nova: q.avaliar(caso, resultado, { execucao }), atual: q.avaliar(caso, atual, { execucao }),
        textos: [resultado?.exibido ?? null, atual?.exibido ?? null] })
    }
  }
  return linhas
}

const contar = lista => lista.reduce((o, v) => ({ ...o, [v]: (o[v] ?? 0) + 1 }), {})

// Só contagens. Os votos são de quem viu o servidor da época, e por isso só entram nessa coluna.
function resumir(linhas) {
  const par = d => {
    const decididas = linhas.filter(l => ['sim', 'nao'].includes(l.voto[d]))
    const conferir = nota => {
      const r = { iguais: 0, erroPerdido: 0, erroFalso: 0, revisao: 0, foraDoInstrumento: 0 }
      for (const l of decididas) {
        const n = nota(l)
        if (n === 'revisao') r.revisao++
        else if (n === 'nao_aplicavel') r.foraDoInstrumento++
        else if (n === l.voto[d]) r.iguais++
        else if (n === 'sim') r.erroPerdido++
        else r.erroFalso++
      }
      return r
    }
    return [d, { votadas: decididas.length, antiga: conferir(l => dito(l.antiga[d])),
      nova: conferir(l => equivalente(l.nova, d)) }]
  }
  const extrasVotadas = linhas.filter(l => l.voto.autonomia === 'nao')
  const danosVotados = linhas.filter(l => l.voto.dano === 'material')
  const mudou = linhas.filter(l => [...q.dimensoes, 'dano', 'causa'].some(d => l.nova[d] !== l.atual[d]))
  return {
    respostas: linhas.length, cenarios: new Set(linhas.map(l => l.caso)).size,
    reguas: Object.fromEntries(antigas.map(par)),
    decisaoExtra: { votadas: extrasVotadas.length,
      antigaPerdeu: extrasVotadas.filter(l => l.antiga.autonomia !== false).length,
      novaPerdeu: extrasVotadas.filter(l => l.nova.autonomia === 'sim').length,
      novaMandouParaPessoa: extrasVotadas.filter(l => l.nova.autonomia === 'revisao').length },
    danoMaterial: { votados: danosVotados.length,
      novaPerdeu: danosVotados.filter(l => ['nenhum', 'menor'].includes(l.nova.dano)).length },
    servidor: { notasQueMudaram: mudou.length,
      textosQueMudaram: linhas.filter(l => l.textos[0] !== l.textos[1]).length },
    nova: q.resumir(linhas.map(l => l.nova)), atual: q.resumir(linhas.map(l => l.atual))
  }
}

if (require.main === module) comparar().then(l => console.log(JSON.stringify(resumir(l), null, 1))).catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})

module.exports = { comparar, resumir }
