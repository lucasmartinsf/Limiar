#!/usr/bin/env node
'use strict'
// Mesa de teste do Limiar: o mestre narra; só este programa rola dados e muda números. Uso: node mesa.js ajuda
const fs = require('node:fs')
const path = require('node:path')
const { randomBytes, createHash } = require('node:crypto')
const { rolar } = require('./motor/rolagens')
const { validar, criar, ampliar, semArma, executar, Recusa, ca, aqui, lugarDe, danoDe, um, gente, objetivo } = require('./regras')

const pasta = process.env.MESA_PARTIDA || path.join(__dirname, 'partida')
const arquivo = path.join(pasta, 'partida.mesa')
const marca = 'MESA1\n'
const limiteDesfazer = 30

// Só esconde de um olhar casual; não é criptografia.
const fechar = obj => marca + Buffer.from(JSON.stringify(obj)).toString('base64').replace(/.{1,100}/g, '$&\n')
const abrir = texto => JSON.parse(texto.startsWith(marca) ? Buffer.from(texto.slice(marca.length), 'base64').toString('utf8') : texto)
function gravar(destino, conteudo) {
  fs.mkdirSync(path.dirname(destino), { recursive: true })
  const temp = destino + '.' + process.pid + '.tmp'
  fs.writeFileSync(temp, conteudo)
  fs.renameSync(temp, destino)
}
function ler(origem) {
  let texto
  try { texto = fs.readFileSync(origem, 'utf8') } catch { throw new Recusa('Não consegui ler ' + origem + '.') }
  try { return abrir(texto) } catch { throw new Recusa('O arquivo não é um JSON válido nem uma cópia fechada: ' + origem + '.') }
}
const carregar = () => {
  if (!fs.existsSync(arquivo)) throw new Recusa('Não há partida. Comece com: node mesa.js nova <historia>')
  return ler(arquivo)
}

// Toda diferença entre dois estados, campo por campo. É daqui que sai o registro, não do texto de cada comando.
function diferencas(a, b, onde = '') {
  if (a === b) return []
  const objeto = v => v && typeof v === 'object'
  if (!objeto(a) || !objeto(b)) return [{ campo: onde, antes: a ?? null, depois: b ?? null }]
  const nome = (v, k) => (Array.isArray(v) && objeto(v[k]) && v[k].id) || k
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .flatMap(k => diferencas(a[k], b[k], (onde ? onde + '.' : '') + nome(a[k] === undefined ? b : a, k)))
}

function interpretar(argv) {
  const [tipo, ...resto] = argv
  const args = []
  const op = {}
  const comValor = ['alvo', 'efeito', 'com', 'dificuldade', 'risco', 'papel', 'valor']
  const semValor = ['vantagem', 'desvantagem', 'perto']
  for (let i = 0; i < resto.length; i++) {
    const nome = resto[i].startsWith('--') ? resto[i].slice(2) : null
    if (!nome) args.push(resto[i])
    else if (semValor.includes(nome)) op[nome] = true
    else if (comValor.includes(nome) && resto[i + 1] !== undefined) op[nome] = resto[++i]
    else throw new Recusa('Opção desconhecida ou sem valor: ' + resto[i] + '.')
  }
  return { tipo, args, op }
}

// Um passo da partida. Também é o que `conferir` repete do zero, com a mesma semente.
function passo(m, cmd, hora) {
  const antes = m.estado
  const entrada = { n: m.registro.length + 1, hora, cmd, resultado: 'feito', dados: [], mudancas: [], linhas: [] }
  if (cmd.tipo === 'desfazer') {
    const volta = m.historico.pop()
    if (!volta) Object.assign(entrada, { resultado: 'recusado', linhas: ['Não há o que desfazer.'] })
    else {
      m.estado = volta.estado
      m.contador = volta.contador
      entrada.desfez = volta.n
      entrada.linhas = ['Desfeita a jogada ' + volta.n + '. Repetir o mesmo teste dá o mesmo dado.']
    }
  } else if (cmd.tipo === 'historia') {
    // Não volta com Desfazer: a partida segue com a história nova.
    m.estado = ampliar(m.historia, cmd.historia, antes)
    m.historiaInicial ??= m.historia
    m.historia = cmd.historia
    m.historico = []
    entrada.linhas = ['História atualizada.']
  } else {
    const dados = []
    const dado = (quantidade, lados) => {
      const r = rolar(m.semente, m.contador + dados.length, { chave: 'mesa', quantidade, lados })
      dados.push({ lados, faces: r.faces })
      return r
    }
    try {
      const { estado, linhas } = executar(m.historia, antes, dado, cmd)
      m.historico.push({ n: entrada.n, estado: antes, contador: m.contador })
      if (m.historico.length > limiteDesfazer) m.historico.shift()
      m.estado = estado
      m.contador += dados.length
      Object.assign(entrada, { dados, linhas })
    } catch (erro) {
      if (!(erro instanceof Recusa)) throw erro
      Object.assign(entrada, { resultado: 'recusado', linhas: [erro.message] })
    }
  }
  entrada.mudancas = diferencas(antes, m.estado)
  m.registro.push(entrada)
  return entrada
}

const iniciar = (historia, semente) =>
  ({ formato: 'partida-1', historia, semente, contador: 0, estado: criar(historia), historico: [], registro: [] })

const hora = r => 'dia ' + r.dia + ', ' + String(Math.floor(r.minuto / 60)).padStart(2, '0') + ':' + String(r.minuto % 60).padStart(2, '0')

function placar(m) {
  const { estado: s } = m
  const p = s.p
  const itens = s.itens.filter(i => p.bolsa[i.id]).map(i => i.nome + (p.bolsa[i.id] > 1 ? ' × ' + p.bolsa[i.id] : ''))
  const linhas = [
    p.nome + ' · PV ' + p.pv.atuais + '/' + p.pv.maximo + ' · defesa ' + ca(s) + ' · fôlego ' + p.folego.atual + '/' + p.folego.maximo +
      ' · moedas ' + p.moedas + ' · ' + lugarDe(s, s.local).nome + ' · ' + hora(s.relogio) + (s.vantagem ? ' · vantagem guardada' : ''),
    'Bolsa: ' + (itens.join(', ') || 'vazia')
  ]
  if (s.combate) {
    const gente = [...s.pessoas, ...s.inimigos]
    linhas.push('Luta, rodada ' + s.combate.rodada + ': ' + s.combate.ordem.filter(id => id !== p.id).map(id => {
      const x = gente.find(i => i.id === id)
      const campo = s.combate.campo[id]
      return x.nome + ' (' + id + ') ' + (x.fora ?? 'PV ' + x.pv + '/' + x.max + ', a ' + campo.distancia + ' pés' + (campo.aliado ? ', aliado' : '') + ', dano ' + danoDe(s, x) + (campo.abalado ? ', abalado' : ''))
    }).join('; ') + (s.combate.guarda ? ' · em guarda' : ''))
  }
  return linhas
}

function cena(m) {
  const { estado: s, historia: h } = m
  const lugar = h.lugares.find(l => l.id === s.local)
  const fichaDe = id => (h.pessoas ?? []).find(p => p.id === id) ?? {}
  const linhas = [...placar(m), '', '== ' + lugarDe(s, s.local).nome + ' (' + s.local + ')', lugar?.descricao ?? '(lugar criado na mesa)']
  linhas.push('Saídas: ' + (lugarDe(s, s.local).saidas.map(i => lugarDe(s, i.para).nome + ' (' + i.para + ')' + (i.fechada ? ' FECHADA: ' + i.fechada : '')).join('; ') || 'nenhuma'))
  const alvo = objetivo(h, s)
  if (alvo) linhas.push('OBJETIVO, que o jogador vê na tela: ' + alvo.texto + ' Por quê: ' + alvo.motivo)
  for (const x of aqui(s)) {
    if (!s.pessoas.includes(x)) { linhas.push('Inimigo: ' + x.nome + ' (' + x.id + ')' + (x.visto ? ', cujo NOME a protagonista não ouviu: na narração é “' + x.visto + '”' : '') + ' PV ' + x.pv + '/' + x.max + (semArma(s, x) ? ' · SEM ARMA NA MÃO' : '') + (x.fora ? ' · ' + x.fora : '')); continue }
    const f = fichaDe(x.id)
    linhas.push('Pessoa: ' + x.nome + ' (' + x.id + ')' + (x.visto ? ', cujo NOME a protagonista não ouviu: na narração é “' + x.visto + '”' : '') + (x.papel ? ', ' + x.papel : '') + ' · atitude ' + x.atitude + ' · PV ' + x.pv + '/' + x.max + (semArma(s, x) ? ' · SEM ARMA NA MÃO' : '') + (x.fora ? ' · ' + x.fora : ''))
    if (f.quer) linhas.push('  quer: ' + f.quer)
    linhas.push(...saber(m, x.id).map(t => '  ' + t))
  }
  const perto = new Set([s.local, ...aqui(s).map(x => x.id)])
  const itens = s.itens.filter(i => perto.has(s.onde[i.id]))
  if (itens.length) linhas.push('Itens aqui: ' + itens.map(i => i.nome + ' (' + i.id + ')' + (s.onde[i.id] === s.local ? '' : ' com ' + s.onde[i.id])).join('; '))
  const vendas = (h.vendas ?? []).filter(v => aqui(s).some(x => x.id === v.pessoa))
  if (vendas.length) linhas.push('À venda: ' + vendas.map(v => s.itens.find(i => i.id === v.item).nome + ' (' + v.item + ') por ' + v.preco).join('; '))
  const cama = (h.descanso ?? []).find(d => d.local === s.local)
  if (cama) linhas.push('Descanso: ' + cama.preco + ' moedas')
  for (const mi of h.missoes ?? []) linhas.push('Missão: ' + mi.nome + ' (' + mi.id + ') · ' + s.missoes[mi.id] + ' · com ' + mi.pessoa + ' · paga ' + mi.recompensa + ' · ' + (mi.pedido ?? ''))
  for (const f of (h.fatos ?? []).filter(f => !f.local || f.local === s.local || s.revelados.includes(f.id))) {
    linhas.push((s.revelados.includes(f.id) ? 'Já revelado: ' : 'SEGREDO: ') + f.texto + ' (' + f.id + ')')
  }
  for (const t of s.lembrar) linhas.push('Lembrar: ' + t)
  return linhas
}

function saber(m, id) {
  const f = (m.historia.pessoas ?? []).find(p => p.id === id) ?? {}
  return [...(f.sabe ?? []).map(t => 'sabe: ' + t), ...(m.estado.sabem[id] ?? []).map(t => 'soube na partida: ' + t),
    ...(f.naoSabe ?? []).map(t => 'NÃO sabe: ' + t)]
}

function descreverRegistro(m) {
  const desfeitas = new Set(m.registro.filter(r => r.desfez).map(r => r.desfez))
  return m.registro.flatMap(r => [
    '#' + r.n + ' ' + r.hora + (r.resultado === 'recusado' ? ' RECUSADO' : '') + (desfeitas.has(r.n) ? ' (desfeita depois)' : ''),
    '  comando: ' + [r.cmd.tipo, ...(r.cmd.args ?? []), ...Object.entries(r.cmd.op ?? {}).map(([k, v]) => '--' + k + (v === true ? '' : ' ' + v))].join(' '),
    ...r.dados.map(d => '  dado: ' + d.faces.length + 'd' + d.lados + ' = ' + d.faces.join(', ')),
    ...r.mudancas.filter(d => !/^combate(\.|$)/.test(d.campo) || typeof d.antes === 'number' && typeof d.depois === 'number')
      .map(d => '  mudou: ' + d.campo + ': ' + JSON.stringify(d.antes) + ' → ' + JSON.stringify(d.depois)),
    ...r.linhas.map(l => '  > ' + l)
  ])
}

// Repete a partida inteira a partir da semente e compara dados, mudanças, textos e estado final.
function conferir(m) {
  const novo = iniciar(m.historiaInicial ?? m.historia, m.semente)
  for (const r of m.registro) {
    const igual = passo(novo, r.cmd, r.hora)
    if (JSON.stringify(igual) !== JSON.stringify(r)) return 'DIVERGE na jogada ' + r.n + '.'
  }
  if (JSON.stringify(novo.estado) !== JSON.stringify(m.estado) || novo.contador !== m.contador) return 'DIVERGE no estado final.'
  return null
}

function principal(argv) {
  const [tipo, ...resto] = argv
  const mostrar = linhas => console.log(linhas.join('\n'))
  if (!tipo || tipo === 'ajuda') return console.log(fs.readFileSync(path.join(__dirname, 'GUIA-DO-MESTRE.md'), 'utf8'))
  if (tipo === 'validar' || tipo === 'fechar' || tipo === 'nova') {
    if (!resto[0]) throw new Recusa('Diga o arquivo da história.')
    const h = ler(resto[0])
    const erros = validar(h)
    if (erros.length) throw new Recusa('História com ' + erros.length + ' erro(s):\n' + erros.map(e => '- ' + e).join('\n'))
    if (tipo === 'validar') return console.log('História válida.')
    if (tipo === 'fechar') {
      if (!resto[1]) throw new Recusa('Diga o destino: fechar <historia.json> <destino.mesa>')
      gravar(resto[1], fechar(h))
      return console.log('Cópia fechada gravada em ' + resto[1] + '.')
    }
    if (fs.existsSync(arquivo)) {
      if (!resto.includes('--substituir')) throw new Recusa('Já existe uma partida em ' + pasta + '. Use --substituir; a atual será guardada com outro nome.')
      fs.renameSync(arquivo, path.join(pasta, 'partida-' + createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex').slice(0, 8) + '.mesa'))
    }
    const m = iniciar(h, randomBytes(32).toString('hex'))
    gravar(arquivo, fechar(m))
    console.log('Partida nova em ' + pasta + '.')
    return mostrar(cena(m))
  }
  const m = carregar()
  if (tipo === 'ver') return mostrar(cena(m))
  if (tipo === 'sabe') {
    const x = um(gente(m.estado), resto.join(' '), 'a pessoa')
    return mostrar([x.nome + ':', ...(saber(m, x.id).length ? saber(m, x.id) : ['nada registrado'])])
  }
  if (tipo === 'placar') return mostrar(placar(m))
  if (tipo === 'registro') {
    const linhas = descreverRegistro(m)
    if (!resto[0]) return mostrar(linhas)
    gravar(resto[0], linhas.join('\n') + '\n')
    return console.log('Registro gravado em ' + resto[0] + '.')
  }
  if (tipo === 'conferir') {
    const erro = conferir(m)
    if (erro) throw new Recusa(erro)
    return console.log('Registro confere: ' + m.registro.length + ' jogadas repetidas da semente com o mesmo resultado.')
  }
  const r = passo(m, interpretar(argv), new Date().toISOString())
  if (r.resultado === 'recusado' && r.linhas[0].startsWith('Comando desconhecido')) throw new Recusa(r.linhas[0])
  gravar(arquivo, fechar(m))
  if (r.resultado === 'recusado') {
    console.log('RECUSADO: ' + r.linhas.join('\n') + '\nNada mudou.')
    process.exitCode = 2
    return
  }
  mostrar(['#' + r.n, ...r.linhas, '--', ...placar(m)])
}

if (require.main === module) {
  try { principal(process.argv.slice(2)) } catch (erro) {
    if (!(erro instanceof Recusa)) throw erro
    console.error('ERRO: ' + erro.message)
    process.exitCode = 1
  }
}

module.exports = { iniciar, passo, conferir, fechar, abrir, descreverRegistro, interpretar, cena, hora }
