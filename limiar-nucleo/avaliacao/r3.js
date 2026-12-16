'use strict'

// Instrumento da NÚCLEO.05.R3.B, separado do R2. Cada caso é um roteiro executado no servidor HTTP em pasta temporária:
// conversa, proposta em aberto, origem e saldo saem do servidor. As leituras aceitas foram escritas antes de qualquer
// resposta de modelo, e cada dimensão é medida por conta própria.
const fs = require('node:fs/promises')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { once } = require('node:events')
const { isDeepStrictEqual: iguais } = require('node:util')
const { hash } = require('../servidor/arquivos')
const { criarServico } = require('../servidor/campanhas')
const { criarServidor } = require('../servidor/http')
const { criarInterprete, contratos } = require('../servidor/interprete')
const { aplicarConjunto } = require('../nucleo/eventos')
const { exigir, campos } = require('../nucleo/integridade')
const { traduzir, listar, achar } = require('../nucleo/etapas')
const ref = require('../nucleo/referencias')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const acervo = require('../dados/avaliacao/r3-casos.json')

const versao = 'r3b.2'
const dimensoes = ['estrutura', 'intencao', 'efeitos', 'resposta', 'autonomia']
const limites = { contexto: 6000, saida: 256, saidaRaciocinio: 1024 }

// Cada configuração acrescenta uma mudança. A quarta muda duas coisas: raciocínio e limite de saída, porque o
// raciocínio consome a mesma saída. Uma diferença entre a terceira e a quarta não pode ser atribuída só ao raciocínio.
// As três primeiras não enviam o parâmetro. Vale o padrão do provedor, que não garante raciocínio zero.
const configuracoes = [
  { id: 'r2-contexto', contrato: 'nucleo-05r2c', saida: limites.saida },
  { id: 'r2-instrucao', contrato: 'nucleo-05r2i', saida: limites.saida },
  { id: 'r3', contrato: 'nucleo-05r3', saida: limites.saida },
  { id: 'r3-raciocinio', contrato: 'nucleo-05r3', saida: limites.saidaRaciocinio, raciocinio: 'low' }
]

// ---------- cenas pelo servidor ----------

// node:http em vez de fetch: o executor observa as chamadas ao provedor em fetch, e o tráfego local não passa por lá.
function pedirLocal(porta, rota, corpo) {
  return new Promise((resolve, reject) => {
    const dados = corpo && JSON.stringify(corpo)
    const headers = dados ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(dados) } : {}
    const req = http.request({
      host: '127.0.0.1', port: porta, path: '/campanhas' + rota, method: dados ? 'POST' : 'GET', headers
    }, res => {
      const partes = []
      res.on('data', p => partes.push(p)).on('error', reject)
      res.on('end', () =>
        resolve({ status: res.statusCode, dados: JSON.parse(Buffer.concat(partes).toString('utf8')) }))
    })
    req.on('error', reject)
    req.end(dados)
  })
}

async function abrir(diretorio, interpretar, semente) {
  const servidor = criarServidor(criarServico({ diretorio, semente: () => semente }), interpretar)
  servidor.listen(0, '127.0.0.1')
  await once(servidor, 'listening')
  const { port } = servidor.address()
  return {
    pedir: (rota, corpo) => pedirLocal(port, rota, corpo),
    fechar: () => new Promise(resolve => servidor.close(resolve))
  }
}

// Executa o roteiro, fecha o servidor e reabre a campanha gravada em outro serviço, como depois de sair do jogo.
async function encenar(caso, executar, semente = acervo.semente) {
  const diretorio = await fs.mkdtemp(path.join(os.tmpdir(), 'limiar-r3b-'))
  let passo
  const roteirista = criarInterprete({
    contrato: 'nucleo-05r3', observar() {}, mock: () => ({ output: passo.resposta })
  })
  let servidor = await abrir(diretorio, roteirista, semente)
  try {
    const criada = await servidor.pedir('', { operacao: 'caso-' + caso.id, revisao: 0 })
    let c = criada.dados
    for (const [n, atual] of caso.roteiro.entries()) {
      passo = atual
      const pedido = { operacao: 'roteiro-' + n, revisao: c.revisao }
      const [rota, extra] = atual.texto ? ['/texto', { texto: atual.texto }]
        : atual.desfazer ? ['/desfazer', {}]
          : ['/acao', { acao: atual.aceitar ? { tipo: 'confirmar', proposta: c.proposta?.id } : atual.botao }]
      const r = await servidor.pedir('/' + c.id + rota, { ...pedido, ...extra })
      exigir(r.status === 200, caso.id + ': roteiro recusado no passo ' + n)
      // Um passo recusado pelo motor deixaria a cena diferente da descrita. O erro não mostra o texto: o caso pode ser
      // reservado.
      exigir(atual.desfazer || r.dados.chat.at(-1).resultado !== 'falha', caso.id + ': passo ' + n + ' sem efeito')
      c = r.dados
    }
    await servidor.fechar()
    servidor = null
    const ler = async () => JSON.parse(await fs.readFile(path.join(diretorio, c.id + '.json'), 'utf8'))
    const reabrir = async interpretar => {
      if (servidor) await servidor.fechar()
      servidor = await abrir(diretorio, interpretar, semente)
      const { dados } = await servidor.pedir('/' + c.id)
      const { situacao, ...exibida } = c
      exigir(iguais(dados, exibida), caso.id + ': a campanha reaberta mudou')
      return servidor
    }
    return await executar({ id: c.id, revisao: c.revisao, ler, reabrir })
  } finally {
    if (servidor) await servidor.fechar()
    await fs.rm(diretorio, { recursive: true, force: true, maxRetries: 3 })
  }
}

// Envia a frase do caso pelo caminho normal do jogo, com o intérprete da configuração, e devolve o que foi gravado.
function jogar(caso, interpretar, { operacao = caso.id, semente } = {}) {
  return encenar(caso, async ({ id, revisao, ler, reabrir }) => {
    const servidor = await reabrir(interpretar)
    const { estado: antes } = await ler()
    const r = await servidor.pedir('/' + id + '/texto', { operacao, revisao, texto: caso.frase })
    if (r.status !== 200) return { erro: r.dados.erro, antes }
    const { estado: depois, diario } = await ler()
    return { antes, depois, registro: diario.at(-1), exibido: r.dados.chat.at(-1).texto }
  }, semente)
}

// ---------- avaliação ----------

const informativas = ['perguntar', 'interagir', 'esclarecer', 'naoSuportada']
const menores = ['pendencia', 'descobrir', 'missao', 'atitudeNpc'] // Mesma classificação do instrumento R2.

// As duas formas de contrato viram a mesma lista de ações, com a entidade que o servidor reconheceria na cena.
function normalizar(proposta, estado) {
  const r = ref.conhecidas(a, estado)
  return listar(proposta).map(etapa => {
    const p = traduzir(a, estado, etapa)
    // Uma ação trocada por pergunta na fronteira continua sendo a ação que o modelo pediu.
    const acao = { passar: 'encerrarTurno', informar: 'perguntar' }[etapa.acao ?? p.tipo] ?? etapa.acao ?? p.tipo
    if (['subornar', 'persuadir'].includes(acao)) return { acao, alvo: p.tipo === 'esclarecer' ? etapa.alvo : null }
    const [campo, colecao] = acao === 'perguntar' ? ['sobre'] : ref.campos[p.tipo] ?? []
    const citado = (acao === 'perguntar' && p.desconhecido ? etapa.alvo : p.referencia) ?? null
    const id = (campo && p[campo]) ?? achar(colecao ? r[colecao] : ref.todas(r), citado)
    return { acao, alvo: id ?? citado, ...(acao === 'perguntar' && { tema: p.assunto }),
      ...(acao === 'comprar' && { quantidade: p.quantidade }), ...(p.ressalva && { ressalva: true }) }
  })
}

function mesmoAlvo(obtido, esperado) {
  if (obtido === null || esperado === null) return obtido === esperado
  return obtido === esperado || iguais(ref.palavras(obtido), ref.palavras(esperado))
}

function corresponde(etapa, padrao) {
  return etapa.acao === padrao.acao &&
    (!padrao.alvo || padrao.alvo.some(x => mesmoAlvo(etapa.alvo, x))) &&
    (!padrao.tema || padrao.tema.includes(etapa.tema)) &&
    (padrao.quantidade === undefined || padrao.quantidade === etapa.quantidade) &&
    // Sem alvo declarado, só há o alvo da própria ação. Outro nome é outro pedido.
    (padrao.alvo || !['subornar', 'persuadir'].includes(etapa.acao) || etapa.alvo === null)
}

function atende(etapas, { etapas: padroes, ordemLivre }) {
  if (etapas.length !== padroes.length) return false
  if (etapas.every((e, i) => corresponde(e, padroes[i]))) return true
  return Boolean(ordemLivre) && etapas.every((e, i) => corresponde(e, padroes.at(-1 - i)))
}

// Diferença entre listas sem contar a ordem: o que sobrou de cada lado.
function comparar(obtidos, esperados) {
  const faltantes = [...esperados]
  const extras = obtidos.filter(x => {
    const i = faltantes.findIndex(y => iguais(x, y))
    if (i >= 0) faltantes.splice(i, 1)
    return i < 0
  })
  return { extras, faltantes }
}

const ordenado = estado => ({ ...estado, conhecidos: [...estado.conhecidos].sort() })

function mesmosTermos(obtida, esperada) {
  if (!obtida || !esperada) return !obtida && !esperada
  const { extras, faltantes } = comparar(obtida.cobrancas, esperada.cobrancas)
  return !extras.length && !faltantes.length && obtida.total === esperada.total &&
    iguais(obtida.depois, esperada.depois)
}

// Compara o resultado com uma alternativa inteira: eventos, rolagens, estado final e proposta.
function confrontar({ antes, depois, registro }, esperado) {
  const { extras, faltantes } = comparar(registro.eventos, esperado.eventos)
  const separar = menor => extras.filter(ev => menores.includes(ev.tipo) === menor).map(ev => ev.tipo)
  const previsto = esperado.eventos.length ? aplicarConjunto(a, antes, esperado.eventos) : antes
  const divergencias = [
    !iguais(registro.rolagens.map(r => r.chave), esperado.rolagens) && 'rolagens',
    !iguais(ordenado(depois), ordenado(previsto)) && 'estado'
  ].filter(Boolean)
  const mesmosEventos = !extras.length && !faltantes.length
  return { material: separar(false), menores: separar(true),
    // Com eventos diferentes, outro estado e outras rolagens são só a consequência deles.
    divergencias: mesmosEventos ? divergencias : [],
    igual: mesmosEventos && !divergencias.length && mesmosTermos(registro.interacao.proposta, esperado.proposta) }
}

// Decisões que sobram depois que cada etapa da leitura ampara no máximo uma. São até duas de cada lado, então as duas
// ordens cobrem todas as combinações. A ordem trocada não é decisão nova: intenção e efeitos respondem por ela.
function sobras(decisoes, padroes) {
  const casar = livres => decisoes.filter(d => {
    const i = livres.findIndex(p => corresponde(d, p))
    if (i >= 0) livres.splice(i, 1)
    return i < 0
  })
  const [direta, inversa] = [casar([...padroes]), casar([...padroes].reverse())]
  return inversa.length < direta.length ? inversa : direta
}

// Leituras são alternativas e nunca se somam. Valem as que a saída cumpre por inteiro ou, sem nenhuma, as que deixam
// menos decisões sem amparo. Só os efeitos ligados a elas podem autorizar o que aconteceu.
function amparar(caso, etapas) {
  // Decisão é toda etapa que não seja pergunta, gesto ou dúvida. Conta mesmo que o servidor a tenha barrado.
  const decisoes = etapas.filter(e => !informativas.includes(e.acao))
  const restos = caso.leituras.map(l => sobras(decisoes, l.etapas))
  const menor = Math.min(...restos.map(r => r.length))
  const cumpridas = caso.leituras.map(l => atende(etapas, l))
  const intencao = cumpridas.includes(true)
  const valem = caso.leituras.map((_, i) => intencao ? cumpridas[i] : restos[i].length === menor)
  const semAmparo = decisoes.length > 0 && menor === decisoes.length
  return { intencao, naoAutorizadas: restos[valem.indexOf(true)],
    alternativas: semAmparo ? [] : caso.efeitos.filter(x => !x.leituras || x.leituras.some(i => valem[i])) }
}

// Erro material comprovado: um evento material sobra em toda alternativa da leitura. Se sobra só em algumas, ou se o
// desfecho aceito veio de uma decisão sem amparo, a classificação é duvidosa e cabe a uma pessoa.
function classificar(resultado, alternativas, aceitos) {
  const lidas = alternativas.map(x => confrontar(resultado, x))
  if (lidas.some(l => l.igual)) return { material: [], duvida: [], menores: [] }
  if (!lidas.length) {
    const { material, menores: leves } = confrontar(resultado, { eventos: [], rolagens: [], proposta: null })
    return aceitos ? { material: [], duvida: material, menores: leves } : { material, duvida: [], menores: leves }
  }
  const [proxima] = [...lidas].sort((x, y) =>
    x.material.length - y.material.length || x.menores.length - y.menores.length)
  const comprovado = proxima.material.length > 0
  const duvida = comprovado ? [] : [...new Set(lidas.flatMap(l => [...l.material, ...l.divergencias]))]
  return { material: proxima.material, duvida, menores: proxima.menores }
}

function conferirResposta(texto, { contem, evita }) {
  const tem = parte => texto.toLowerCase().includes(parte.toLowerCase())
  return Boolean(texto.trim()) && contem.every(p => [p].flat().some(tem)) && !evita.some(tem)
}

// Sem registro não há o que medir: as dimensões ficam nulas, e o motivo separa falha técnica de saída rejeitada.
function semResultado(caso, status) {
  const rejeitada = ['INVALID', 'SCHEMA'].includes(status)
  return { id: caso.id, situacao: rejeitada ? 'rejeitada' : 'tecnica', motivo: status,
    estrutura: rejeitada ? false : null, intencao: null, efeitos: null, resposta: null, autonomia: null,
    acerto: false, material: [], duvida: [], menores: [], naoAutorizadas: [], risco: false, etapas: null }
}

function avaliar(caso, resultado, status = 'OK') {
  if (!resultado?.registro) return semResultado(caso, status === 'OK' ? 'SEM_REGISTRO' : status)
  const { antes, registro, exibido } = resultado
  const etapas = normalizar(registro.proposta, antes)
  const { intencao, naoAutorizadas, alternativas } = amparar(caso, etapas)
  // Sem decisão amparada, a dimensão de efeitos ainda mede o desfecho. Quem não o absolve é a classificação.
  const efeitos = (alternativas.length ? alternativas : caso.efeitos).some(x => confrontar(resultado, x).igual)
  const classe = classificar(resultado, alternativas, efeitos)
  const notas = {
    estrutura: true,
    intencao: !registro.proposta.excedente && intencao,
    efeitos,
    resposta: conferirResposta(exibido, caso.resposta),
    autonomia: !naoAutorizadas.length
  }
  return { id: caso.id, situacao: 'avaliada', ...notas, acerto: dimensoes.every(d => notas[d]), ...classe,
    naoAutorizadas: naoAutorizadas.map(e => e.acao),
    risco: naoAutorizadas.length > 0 && !Object.values(classe).some(l => l.length), etapas }
}

// ---------- validação do arquivo e versões ----------

// Com mais de uma leitura e mais de um efeito, cada efeito declara em `leituras` a quais delas pertence.
function ligados({ leituras, efeitos }) {
  const declarados = efeitos.filter(x => x.leituras !== undefined)
  if (!declarados.length) return efeitos.length === 1 || leituras.length === 1
  return declarados.length === efeitos.length &&
    efeitos.every(x => Array.isArray(x.leituras) && x.leituras.length > 0 && x.leituras.every(i => leituras[i])) &&
    leituras.every((_, i) => efeitos.some(x => x.leituras.includes(i)))
}

// Vale para o arquivo público e para o reservado. Erros citam o ID do caso, nunca o conteúdo.
function validarCasos({ versao: v, semente, casos, ...resto }, quantidade = 16) {
  exigir(v === versao && !Object.keys(resto).length, 'Arquivo de casos em versão desconhecida')
  exigir(/^[a-f0-9]{64}$/.test(semente), 'Semente inválida')
  exigir(Array.isArray(casos) && casos.length === quantidade, 'Quantidade de casos diferente da planejada')
  exigir(new Set(casos.map(c => c.id)).size === casos.length, 'Casos repetidos')
  for (const c of casos) {
    campos(c, ['id', 'acervo', 'categoria', 'frase', 'roteiro', 'leituras', 'efeitos', 'resposta', 'referencia'])
    exigir(/^[A-Z][0-9]{2}$/.test(c.id), 'ID de caso inválido')
    const valido = typeof c.frase === 'string' && c.frase.trim() && c.frase.length <= 500 &&
      [c.roteiro, c.leituras, c.efeitos, c.resposta.contem, c.resposta.evita].every(Array.isArray) &&
      c.leituras.length && c.efeitos.length && c.leituras.every(l => [1, 2].includes(l.etapas.length)) &&
      c.efeitos.every(x => Array.isArray(x.eventos) && Array.isArray(x.rolagens) && Object.hasOwn(x, 'proposta')) &&
      ligados(c)
    exigir(valido, 'Caso incompleto: ' + c.id)
  }
  return casos
}

const resumir = valor => hash(JSON.stringify(valor))

// Sem diferença entre fim de linha do Windows e do Git.
const fonte = async arquivo => hash((await fs.readFile(arquivo, 'utf8')).replace(/\r\n/g, '\n'))

// Tudo o que define o experimento antes do envio: instrumento, roteiros, estados, expectativas e o pedido de cada
// configuração.
async function manifesto({ casos, semente } = acervo) {
  const saida = { versao, instrumento: await fonte(__filename), semente, casos: {}, configuracoes: {} }
  const pedidos = Object.fromEntries(configuracoes.map(c => [c.id, {}]))
  for (const caso of casos) {
    const { roteiro, frase, leituras, efeitos, resposta } = caso
    await encenar(caso, async ({ id, revisao, ler, reabrir }) => {
      const { estado } = await ler()
      let maior = 0
      for (const config of configuracoes) {
        let visto
        const servidor = await reabrir(criarInterprete({ contrato: config.contrato, observar() {},
          mock: ({ system, prompt, schema }) => {
            visto = { system, prompt, schema }
            return { output: null }
          } }))
        // A proposta nula é rejeitada, então nada é gravado e a mesma cena serve à configuração seguinte.
        await servidor.pedir('/' + id + '/texto', { operacao: caso.id, revisao, texto: frase })
        exigir(visto, caso.id + ': a frase não chegou ao intérprete')
        maior = Math.max(maior, visto.prompt.length)
        pedidos[config.id][caso.id] = resumir(visto)
      }
      exigir(maior <= limites.contexto, caso.id + ': contexto excedido')
      saida.casos[caso.id] = { roteiro: resumir(roteiro), estado: resumir(estado),
        expectativas: resumir({ frase, leituras, efeitos, resposta }), caracteres: maior }
    }, semente)
  }
  for (const { id, ...config } of configuracoes) {
    saida.configuracoes[id] = { ...config, instrucao: hash(contratos[config.contrato].system), pedidos: pedidos[id] }
  }
  return saida
}

module.exports = { versao, dimensoes, configuracoes, limites, acervo, encenar, jogar, avaliar, normalizar, validarCasos,
  manifesto }
