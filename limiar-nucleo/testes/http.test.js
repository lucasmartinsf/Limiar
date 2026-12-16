'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { criarServidor } = require('../servidor/http')
const { criar, temporario, compra, escritaParcial, rolagem } = require('./temporario')

async function conectar(t, servico, interpretar) {
  const servidor = criarServidor(servico, interpretar)
  servidor.listen(0, '127.0.0.1')
  await once(servidor, 'listening')
  t.after(() => new Promise(resolve => servidor.close(resolve)))
  const base = 'http://127.0.0.1:' + servidor.address().port
  return async (rota, corpo) => {
    const opcoes = corpo === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo)
    }
    const r = await fetch(base + rota, opcoes)
    return { status: r.status, dados: await r.json() }
  }
}

test('HTTP real cria e lista sem duplicação e projeta somente campos públicos', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const http = await conectar(t, s)
  const pedido = { operacao: 'nova', revisao: 0 }
  const primeira = await http('/campanhas', pedido)
  assert.equal(primeira.status, 201)
  const { id } = primeira.dados
  const repetida = await http('/campanhas', pedido)
  assert.equal(repetida.status, 200)
  assert.deepEqual(repetida.dados, { ...primeira.dados, situacao: 'repetida' })
  assert.deepEqual(await http('/campanhas'), { status: 200, dados: { campanhas: [id] } })

  await s.confirmar(id, { operacao: 'secreta', revisao: 1, acao: { tipo: 'teste' } }, (_, rolar) => {
    rolar(rolagem)
    return compra
  })
  const resposta = await http('/campanhas/' + id)
  assert.deepEqual(resposta, {
    status: 200,
    dados: {
      id, revisao: 2, presentes: [{ id: 'nara', nome: 'Nara', papel: 'guarda' }],
      local: {
        nome: 'Portão exterior', descricao: 'Nara guarda a passagem. Um sino toca a cada uivo além da muralha.'
      },
      saidas: [{
        id: 'patio', nome: 'Pátio da fortaleza', visitado: false,
        bloqueio: 'Você precisa de autorização para atravessar o portão.'
      }],
      opcoes: { persuadir: true, suborno: 2 }, pendencia: null, combate: null, chat: [], podeDesfazer: true,
      relogio: { dia: 1, minuto: 480 }, hospedagem: false, descansoMinutos: null, ofertas: [], missoes: [],
      personagem: {
        id: 'lia', local: 'portao', pv: { atuais: 12, maximo: 12 }, moedas: 6,
        folego: { atual: 1, maximo: 1 },
        inventario: [
          { id: 'tonico', nome: 'Tônico', quantidade: 2, equipado: null, usar: false },
          { id: 'espada', nome: 'Espada de ronda', quantidade: 1, equipado: 'arma', usar: false },
          { id: 'cota', nome: 'Cota de sentinela', quantidade: 1, equipado: 'armadura', usar: false },
          { id: 'escudo', nome: 'Escudo de ronda', quantidade: 1, equipado: 'escudo', usar: false }
        ]
      },
      referencias: {
        lugares: [
          { id: 'portao', nome: 'Portão exterior', atual: true, saida: false, bloqueio: null, visitado: true },
          { id: 'patio', nome: 'Pátio da fortaleza', atual: false, saida: true, visitado: false,
            bloqueio: 'Você precisa de autorização para atravessar o portão.' }
        ],
        npcs: [{ id: 'nara', nome: 'Nara', papel: 'guarda', presente: true }], inimigos: [], ofertas: [], missoes: [],
        itens: [
          { id: 'espada', nome: 'Espada de ronda', quantidade: 1, usavel: false },
          { id: 'cota', nome: 'Cota de sentinela', quantidade: 1, usavel: false },
          { id: 'escudo', nome: 'Escudo de ronda', quantidade: 1, usavel: false },
          { id: 'tonico', nome: 'Tônico', quantidade: 2, usavel: true }
        ]
      }
    }
  })
  const arquivo = JSON.parse(await pasta.ler(id))
  for (const chave of [arquivo.semente, arquivo.hashAventura, 'secreta', 'diario', 'historico', 'matilha', '"toca"']) {
    assert.ok(!JSON.stringify([primeira, repetida, resposta]).includes(chave))
  }
})

test('HTTP rejeita estado, dados, eventos e campos extras sem abrir uma rota de testes', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const http = await conectar(t, s)
  const url = '/campanhas/' + id
  assert.equal((await http('/campanhas', '{')).status, 400)
  assert.equal((await http('/campanhas', {})).status, 400)
  assert.equal((await http('/campanhas', { operacao: 'x', revisao: 1 })).status, 409)
  assert.equal((await http('/campanhas/errado')).status, 400)
  assert.equal((await http('/campanhas/' + '0'.repeat(64))).status, 404)
  const antes = await pasta.ler(id)
  for (const extra of [
    { estado: {} }, { eventos: compra }, { moedas: 99 }, { inventario: [] }, { resultado: [20] },
    { missao: 'concluida' }, { rolagem }, { semente: 'x' }, { resolver: 'teste' }, { acao: { tipo: 'ganhar' } }
  ]) {
    const pedido = { operacao: 'cliente', revisao: 0, ...extra }
    assert.equal((await http('/campanhas', pedido)).status, 400)
    assert.equal((await http(url + '/desfazer', { ...pedido, revisao: 1 })).status, 400)
  }
  for (const rota of [url, '/acao', '/pendencia', '/eventos', url + '/confirmar']) {
    assert.equal((await http(rota, { eventos: compra })).status, 404)
  }
  for (const acao of [
    { tipo: 'moedas', delta: 2 }, { tipo: 'examinar', eventos: compra }, { tipo: 'rolar' },
    { tipo: 'falar', npc: 'nara', cd: 1 }, { tipo: 'mover', destino: 4 }
  ]) {
    assert.equal((await http(url + '/acao', { operacao: 'invalida', revisao: 1, acao })).status, 400)
  }
  const falsificado = { operacao: 'r', revisao: 1, acao: { tipo: 'rolar', face: 20 } }
  assert.equal((await http(url + '/pendencia', falsificado)).status, 400)
  assert.equal(await pasta.ler(id), antes)
  assert.deepEqual(await s.listar(), [id])
})

test('HTTP protege Desfazer contra clique duplo, versão antiga e concorrência', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const http = await conectar(t, s)
  const url = '/campanhas/' + id + '/desfazer'
  assert.deepEqual(await http(url, { operacao: 'vazio', revisao: 1 }),
    { status: 409, dados: { erro: 'historico_vazio' } })
  for (let i = 1; i <= 3; i++) {
    await s.confirmar(id, { operacao: 'p' + i, revisao: i, acao: { tipo: 'comprar' } }, () => compra)
  }
  const pedido = { operacao: 'duplo', revisao: 4 }
  const respostas = await Promise.all([http(url, pedido), http(url, pedido)])
  assert.deepEqual(respostas.map(r => r.dados.situacao).sort(), ['confirmada', 'repetida'])
  assert.ok(respostas.every(r => r.status === 200 && r.dados.revisao === 5 && r.dados.personagem.moedas === 4))
  assert.equal((await http(url, { operacao: 'outro', revisao: 4 })).status, 409)
  assert.equal((await http(url, { operacao: 'p1', revisao: 5 })).status, 409)
  const disputa = await Promise.all(['a', 'b'].map(operacao => http(url, { operacao, revisao: 5 })))
  assert.deepEqual(disputa.map(r => r.status).sort(), [200, 409])
  const final = await s.carregar(id)
  assert.equal(final.revisao, 6)
  assert.equal(final.estado.personagem.dinheiro.moedas, 6)
})

test('HTTP responde 500 genérico sem revelar detalhes e sem desfazer em caso de falha de disco', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  await s.confirmar(id, { operacao: 'pagamento', revisao: 1, acao: { tipo: 'comprar' } }, () => compra)
  const antes = await pasta.ler(id)
  const http = await conectar(t, pasta.abrir({ io: escritaParcial }))
  const falha = await http('/campanhas/' + id + '/desfazer', { operacao: 'desfazer', revisao: 2 })
  assert.deepEqual(falha, { status: 500, dados: { erro: 'falha_interna' } })
  assert.equal(await pasta.ler(id), antes)
})

test('Host local exige a porta em uso e Host recusado não cria nem desfaz campanha', async t => {
  const { request } = require('node:http')
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  await s.confirmar(id, { operacao: 'compra', revisao: 1, acao: { tipo: 'comprar' } }, () => compra)
  const antes = await pasta.ler(id)
  const servidor = criarServidor(s)
  servidor.listen(0, '127.0.0.1')
  await once(servidor, 'listening')
  t.after(() => new Promise(resolve => servidor.close(resolve)))
  const port = servidor.address().port
  const url = '/campanhas/' + id
  function enviar(host, path, pedido) {
    return new Promise((resolve, reject) => {
      const headers = { host, 'content-type': 'application/json' }
      const metodo = pedido ? 'POST' : 'GET'
      const r = request({ hostname: '127.0.0.1', port, path, headers, method: metodo }, res => {
        res.resume()
        res.on('end', () => resolve(res.statusCode))
      })
      r.on('error', reject)
      r.end(JSON.stringify(pedido))
    })
  }
  assert.equal(await enviar('localhost:' + port, url), 200)
  assert.equal(await enviar('127.0.0.1:' + port, url), 200)
  for (const host of ['externo.invalid:' + port, 'localhost:1', 'localhost', '127.0.0.1.externo.invalid:' + port]) {
    assert.equal(await enviar(host, url), 400)
    assert.equal(await enviar(host, '/campanhas', { operacao: 'indevida', revisao: 0 }), 400)
    assert.equal(await enviar(host, url + '/desfazer', { operacao: 'voltar', revisao: 2 }), 400)
  }
  assert.deepEqual(await s.listar(), [id])
  assert.equal(await pasta.ler(id), antes)
})

const disco = require('../servidor/arquivos')

function conferirPrivacidade(dados) {
  const privado = /"(cd|semente|contador|diario|historico|rolagens|eventos|hashAventura|flags|estado|exige)":/
  assert.doesNotMatch(JSON.stringify(dados), privado)
}

for (const [rota, semente, face, sucesso] of [['A', '12', 9, true], ['B', '0c', 6, false]]) {
  test('jornada HTTP ' + rota + ' por ' + (sucesso ? 'persuasão' : 'suborno após falha'), async t => {
    const pasta = await temporario(t)
    let http = await conectar(t, pasta.abrir())
    const criacao = await http('/campanhas', { operacao: 'iniciar', revisao: 0 })
    assert.equal(criacao.status, 201)
    let c = criacao.dados
    const url = '/campanhas/' + c.id
    // Somente a fixture em disco fixa a sequência. Nenhum parâmetro HTTP escolhe as faces.
    const arquivos = disco.abrir(pasta.diretorio)
    const fixture = await arquivos.ler(c.id)
    fixture.semente = semente.padStart(64, '0')
    await arquivos.gravar(fixture)
    let i = 0
    async function enviar(acao, endpoint = 'acao') {
      const pedido = { operacao: 'op-' + ++i, revisao: c.revisao, acao }
      const r = await http(url + '/' + endpoint, pedido)
      assert.equal(r.status, 200)
      assert.equal(r.dados.revisao, c.revisao + 1)
      conferirPrivacidade(r.dados)
      c = r.dados
      return pedido
    }
    const ir = destino => enviar({ tipo: 'mover', destino })
    const falar = npc => enviar({ tipo: 'falar', npc })
    const desfazer = () => enviar(undefined, 'desfazer')
    const resolver = () => enviar({ tipo: 'rolar' }, 'pendencia')
    const presentes = () => c.presentes.map(n => n.id)
    assert.deepEqual(presentes(), ['nara'])
    await ir('patio')
    assert.equal(c.personagem.local, 'portao')
    assert.match(c.chat.at(-1).texto, /autorização/)
    const antes = await arquivos.ler(c.id)
    const conversa = await falar('nara')
    const apos = await arquivos.ler(c.id)
    assert.deepEqual(apos.estado, antes.estado)
    assert.deepEqual(apos.diario.at(-1).eventos, [])
    assert.match(c.chat.at(-1).texto, /Nara/)
    assert.deepEqual((await http(url + '/acao', conversa)).dados, { ...c, situacao: 'repetida' })
    assert.equal(c.podeDesfazer, false)
    assert.equal(c.chat.length, 2)
    await enviar({ tipo: 'persuadir' })
    assert.deepEqual(c.pendencia, { dado: 20, bonus: 3 })
    http = await conectar(t, pasta.abrir())
    const reaberta = await http(url)
    assert.deepEqual(reaberta.dados.pendencia, c.pendencia)
    conferirPrivacidade(reaberta.dados)
    await enviar({ tipo: 'subornar' })
    assert.equal(c.personagem.moedas, 8)
    assert.ok(c.pendencia)
    await enviar({ tipo: 'cancelar' }, 'pendencia')
    assert.equal(c.pendencia, null)
    assert.equal(c.opcoes.persuadir, true)
    await enviar({ tipo: 'persuadir' })
    const original = await resolver()
    assert.equal(c.pendencia, null)
    const teste = { face, bonus: 3, total: face + 3, sucesso }
    assert.deepEqual(c.chat.at(-1).teste, teste)
    assert.deepEqual((await http(url + '/pendencia', original)).dados, { ...c, situacao: 'repetida' })
    await desfazer()
    assert.ok(c.pendencia)
    assert.ok(!c.chat.some(l => l.teste))
    assert.equal((await http(url + '/pendencia', original)).dados.situacao, 'revertida')
    await resolver()
    assert.deepEqual(c.chat.at(-1).teste, teste)
    assert.equal(c.opcoes.persuadir, false)
    if (!sucesso) {
      await ir('patio')
      assert.equal(c.personagem.local, 'portao')
      assert.equal(c.opcoes.suborno, 2)
      const pagar = await enviar({ tipo: 'subornar' })
      assert.equal((await http(url + '/acao', pagar)).dados.situacao, 'repetida')
    }
    await enviar({ tipo: 'subornar' })
    assert.equal(c.personagem.moedas, sucesso ? 8 : 6)
    assert.equal(c.saidas[0].bloqueio, null)
    await ir('patio')
    assert.deepEqual(presentes(), ['rui'])
    assert.ok(!c.saidas.some(s => s.id === 'toca'))
    await falar('rui')
    await enviar({ tipo: 'examinar' })
    assert.match(c.saidas.find(s => s.id === 'toca').bloqueio, /missão/)
    await ir('toca')
    assert.equal(c.personagem.local, 'patio')
    await ir('estalagem')
    assert.deepEqual(presentes(), ['bram'])
    await falar('bram')
    assert.match(c.chat.at(-1).texto, /Bram/)
    await ir('patio')
    assert.deepEqual(presentes(), ['rui'])
    await ir('portao')
    assert.deepEqual(presentes(), ['nara'])
    assert.equal(c.personagem.local, 'portao')
    assert.equal(c.personagem.moedas, sucesso ? 8 : 6)
    assert.equal((await arquivos.ler(c.id)).contador, 1)
    assert.deepEqual((await http(url)).dados.chat, c.chat)
    t.diagnostic(rota + ' · face ' + face + ', Bram visitado, volta ao portão com ' + c.personagem.moedas + ' moedas')
  })
}

test('HTTP informa saldo insuficiente sem alterar a ficha ou liberar entrada', async t => {
  const pasta = await temporario(t)
  const ficha = structuredClone(require('../dados/personagens/lia.json'))
  ficha.dinheiro.moedas = 1
  const http = await conectar(t, pasta.abrir({ ficha }))
  const { dados } = await http('/campanhas', { operacao: 'criar', revisao: 0 })
  const r = await http('/campanhas/' + dados.id + '/acao', {
    operacao: 'pagar', revisao: 1, acao: { tipo: 'subornar' }
  })
  assert.equal(r.status, 200)
  assert.match(r.dados.chat[0].texto, /suficientes/)
  assert.equal(r.dados.personagem.moedas, 1)
  assert.ok(r.dados.saidas[0].bloqueio)
})

test('03b por HTTP da persuasão frustrada à retomada após descanso', async t => {
  const pasta = await temporario(t)
  let http = await conectar(t, pasta.abrir())
  const { dados: inicial } = await http('/campanhas', { operacao: 'iniciar', revisao: 0 })
  const url = '/campanhas/' + inicial.id
  const arquivos = disco.abrir(pasta.diretorio)
  const fixture = await arquivos.ler(inicial.id)
  fixture.semente = '0c'.padStart(64, '0')
  await arquivos.gravar(fixture)
  let c = inicial
  async function agir(acao, rota = 'acao') {
    const pedido = { operacao: 'o' + c.revisao, revisao: c.revisao, acao }
    const r = await http(url + '/' + rota, pedido)
    assert.equal(r.status, 200)
    assert.equal(r.dados.revisao, c.revisao + 1)
    conferirPrivacidade(r.dados)
    c = r.dados
    return pedido
  }
  function tonicos() {
    return c.personagem.inventario.find(i => i.id === 'tonico').quantidade
  }
  assert.equal(c.personagem.moedas, 8)
  await agir({ tipo: 'persuadir' })
  await agir({ tipo: 'rolar' }, 'pendencia')
  assert.deepEqual(c.chat.at(-1).teste, { face: 6, bonus: 3, total: 9, sucesso: false })
  await agir({ tipo: 'subornar' })
  assert.equal(c.personagem.moedas, 6)
  await agir({ tipo: 'mover', destino: 'patio' })
  assert.equal(c.ofertas.length, 1)
  const [oferta] = c.ofertas
  assert.equal(oferta.preco, 2)
  assert.equal(oferta.vendedor, 'Rui')
  const comprar = { tipo: 'comprar', oferta: oferta.id, quantidade: 1 }
  const original = await pasta.ler(c.id)
  for (const acao of [{ ...comprar, preco: 0 }, { ...comprar, quantidade: -2 }, { ...comprar, item: 'espada' }]) {
    const pedido = { operacao: 'invalida', revisao: c.revisao, acao }
    assert.equal((await http(url + '/acao', pedido)).status, 400)
  }
  assert.equal(await pasta.ler(c.id), original)
  const compra = await agir(comprar)
  assert.equal(c.personagem.moedas, 4)
  assert.equal(tonicos(), 2)
  assert.deepEqual((await http(url + '/acao', compra)).dados, { ...c, situacao: 'repetida' })
  await agir(undefined, 'desfazer')
  assert.equal(c.personagem.moedas, 6)
  assert.equal(tonicos(), 1)
  assert.equal((await http(url + '/acao', compra)).dados.situacao, 'revertida')
  await agir(comprar)
  await agir({ tipo: 'examinar' })
  assert.ok(c.saidas.find(s => s.id === 'toca').bloqueio)
  await agir({ tipo: 'mover', destino: 'estalagem' })
  assert.deepEqual(c.missoes, [])
  const aceitar = { tipo: 'aceitar', missao: 'vigilia' }
  const entregar = { tipo: 'entregar', missao: 'vigilia' }
  await agir(aceitar)
  assert.deepEqual(c.missoes, [])
  await agir({ tipo: 'falar', npc: 'bram' })
  assert.equal(c.missoes[0].fase, 'oferecida')
  assert.ok(c.missoes[0].aceitar)
  await agir(aceitar)
  await agir(entregar)
  assert.equal(c.missoes[0].fase, 'ativa')
  assert.equal(c.missoes[0].entregar, false)
  assert.equal(c.personagem.moedas, 4)
  const diaria = { tipo: 'comprar', oferta: 'diaria', quantidade: 1 }
  const reserva = await agir(diaria)
  assert.equal(c.personagem.moedas, 1)
  assert.equal(c.hospedagem, true)
  assert.equal(c.descansoMinutos, 480)
  assert.ok(!c.ofertas.some(o => o.id === 'diaria'))
  const descanso = await agir({ tipo: 'descansar' })
  assert.equal(c.hospedagem, false)
  http = await conectar(t, pasta.abrir())
  const retomada = (await http(url)).dados
  assert.equal(retomada.personagem.moedas, 1)
  assert.deepEqual(retomada.personagem.inventario, c.personagem.inventario)
  assert.equal(tonicos(), 2)
  assert.equal(retomada.personagem.inventario.length, 4)
  assert.equal(retomada.missoes[0].fase, 'ativa')
  assert.equal(retomada.missoes[0].objetivoCumprido, false)
  assert.equal(retomada.hospedagem, false)
  assert.equal(retomada.descansoMinutos, null)
  assert.deepEqual(retomada.relogio, { dia: 1, minuto: 960 })
  const salvo = await arquivos.ler(c.id)
  assert.equal(salvo.estado.encontros.matilha, 'intacto')
  for (const p of [reserva, descanso]) {
    const repetida = (await http(url + '/acao', p)).dados
    assert.deepEqual(repetida, { ...retomada, situacao: 'repetida' })
  }
  await agir(undefined, 'desfazer')
  assert.equal(c.hospedagem, true)
  assert.equal(c.personagem.moedas, 1)
  assert.deepEqual(c.relogio, { dia: 1, minuto: 480 })
  assert.deepEqual((await http(url + '/acao', descanso)).dados, { ...c, situacao: 'revertida' })
  await agir({ tipo: 'descansar' })
  assert.deepEqual((await arquivos.ler(c.id)).estado, salvo.estado)
  await agir({ tipo: 'descansar' })
  assert.deepEqual((await arquivos.ler(c.id)).estado, salvo.estado)
  t.diagnostic('Face 6, 1 moeda, 2 tônicos, dia 1 às 16h, sem diária, missão ativa e matilha intacta.')
})

test('cerveja em campanha independente, recompensa única após vitória em fixture interna', async t => {
  const pasta = await temporario(t)
  const servidor = pasta.abrir()
  const http = await conectar(t, servidor)
  const { dados } = await http('/campanhas', { operacao: 'cerveja', revisao: 0 })
  const url = '/campanhas/' + dados.id + '/acao'
  let revisao = 1
  async function agir(acao) {
    const pedido = { operacao: 'p' + revisao, revisao, acao }
    const r = await http(url, pedido)
    assert.equal(r.status, 200)
    revisao = r.dados.revisao
    return r.dados
  }
  await agir({ tipo: 'subornar' })
  await agir({ tipo: 'mover', destino: 'patio' })
  await agir({ tipo: 'mover', destino: 'estalagem' })
  const cerveja = await agir({ tipo: 'comprar', oferta: 'venda-cerveja', quantidade: 1 })
  assert.equal(cerveja.personagem.moedas, 5)
  assert.equal(cerveja.personagem.inventario.find(i => i.id === 'cerveja').quantidade, 1)
  assert.deepEqual(cerveja.personagem.pv, dados.personagem.pv)
  assert.equal(cerveja.hospedagem, false)
  await agir({ tipo: 'falar', npc: 'bram' })
  await agir({ tipo: 'aceitar', missao: 'vigilia' })
  const fixture = await servidor.confirmar(dados.id, {
    operacao: 'vitoria', revisao, acao: { tipo: 'fixture' }
  }, () => [{ tipo: 'encontro', id: 'matilha', estado: 'vencido' }])
  revisao = fixture.revisao
  const pronta = await agir({ tipo: 'falar', npc: 'bram' })
  assert.equal(pronta.missoes[0].fase, 'pronta')
  assert.equal(pronta.missoes[0].entregar, true)
  const acao = { tipo: 'entregar', missao: 'vigilia' }
  const pedido = { operacao: 'p' + revisao, revisao, acao }
  const paga = await agir(acao)
  assert.equal(paga.personagem.moedas, 11)
  assert.equal(paga.missoes[0].fase, 'concluida')
  const registro = JSON.parse(await pasta.ler(dados.id)).diario.at(-1)
  assert.deepEqual(registro.eventos.map(e => e.tipo), ['missao', 'moedas'])
  assert.deepEqual((await http(url, pedido)).dados, { ...paga, situacao: 'repetida' })
  assert.equal((await agir(acao)).personagem.moedas, 11)
})

async function iniciarCombate(t, semente) {
  const pasta = await temporario(t)
  let http = await conectar(t, pasta.abrir())
  const nova = await http('/campanhas', { operacao: 'aventura', revisao: 0 })
  assert.equal(nova.status, 201)
  let c = nova.dados
  const url = '/campanhas/' + c.id
  const arquivos = disco.abrir(pasta.diretorio)
  const fixture = await arquivos.ler(c.id)
  fixture.semente = semente.padStart(64, '0')
  await arquivos.gravar(fixture)

  const pedido = acao => ({ operacao: 'turno-' + c.revisao, revisao: c.revisao, acao })
  const enviar = (dados, rota = 'acao') => http(url + '/' + rota, dados)
  async function agir(acao) {
    const r = await enviar(pedido(acao), acao ? 'acao' : 'desfazer')
    assert.equal(r.status, 200)
    assert.equal(r.dados.revisao, c.revisao + 1)
    conferirPrivacidade(r.dados)
    c = r.dados
    return c
  }
  async function reabrir(io) {
    http = await conectar(t, pasta.abrir({ io }))
    const r = await http(url)
    assert.equal(r.status, 200)
    c = r.dados
    return c
  }
  const ir = destino => agir({ tipo: 'mover', destino })
  await agir({ tipo: 'subornar' })
  await ir('patio')
  await agir({ tipo: 'comprar', oferta: 'venda-tonico', quantidade: 1 })
  await ir('estalagem')
  await agir({ tipo: 'falar', npc: 'bram' })
  await agir({ tipo: 'aceitar', missao: 'vigilia' })
  await ir('patio')
  await agir({ tipo: 'examinar' })
  assert.equal(c.saidas.find(s => s.id === 'toca').bloqueio, null)
  const inicio = await ir('toca')
  assert.equal(inicio.combate.rodada, 1)
  assert.equal(inicio.combate.ativo, 'lia')
  assert.deepEqual(inicio.saidas, [])
  assert.deepEqual(inicio.ofertas, [])
  assert.doesNotMatch(JSON.stringify(inicio.combate), /"(ca|pv|ataque|danoFixo|inimigos|total|exige)":/)
  assert.deepEqual(inicio.combate.ordem.map(i => i.id), ['lia', 'lobo-cinza', 'lobo-ruivo'])
  return { inicio, agir, ir, reabrir, enviar, pedido, ler: () => pasta.ler(inicio.id) }
}

test('04 A por HTTP, ataque indivisível, reabertura, vitória e recompensa única', async t => {
  const { agir, ir, reabrir, inicio, pedido, enviar, ler } = await iniciarCombate(t, '76d')
  const cinza = { tipo: 'atacar', alvo: 'lobo-cinza' }
  const ruivo = { tipo: 'atacar', alvo: 'lobo-ruivo' }
  assert.equal((await enviar(pedido({ ...cinza, face: 20 }))).status, 400)
  const longe = await agir(cinza)
  assert.deepEqual(longe.combate, inicio.combate)
  assert.equal(JSON.parse(await ler()).contador, 3)
  const perto = await agir({ ...cinza, tipo: 'aproximar' })
  assert.equal(perto.combate.movimento, 0)
  assert.deepEqual((await reabrir()).combate, perto.combate)
  const original = pedido(cinza)
  const erro = await agir(cinza)
  assert.match(erro.chat.at(-1).texto, /4 \+ 5 = 9. Erro/)
  assert.equal(erro.combate.rodada, 2)
  assert.deepEqual((await enviar(original)).dados, { ...erro, situacao: 'repetida' })
  const antes = await agir()
  assert.deepEqual(antes.combate, perto.combate)
  assert.equal((await enviar(original)).dados.situacao, 'revertida')
  const deNovo = await agir(cinza)
  assert.deepEqual(deNovo.combate, erro.combate)
  assert.deepEqual(deNovo.chat, erro.chat)
  const disputa = pedido(cinza)
  const respostas = await Promise.all([enviar(disputa), enviar({ ...disputa, operacao: 'outra-aba' })])
  assert.deepEqual(respostas.map(r => r.status).sort(), [200, 409])
  const um = await reabrir()
  assert.equal(um.revisao, deNovo.revisao + 1)
  assert.equal(um.combate.ordem[1].derrotado, true)
  assert.equal(JSON.parse(await ler()).diario.at(-1).rolagens.length, 2)
  const ultimo = await agir(ruivo)
  assert.equal(ultimo.combate.rodada, 4)
  const salvo = await ler()
  await reabrir(escritaParcial)
  const final = pedido(ruivo)
  assert.equal((await enviar(final)).status, 500)
  assert.equal(await ler(), salvo)
  assert.deepEqual((await reabrir()).combate, ultimo.combate)
  const vitoria = await agir(ruivo)
  assert.equal(vitoria.combate, null)
  assert.equal(vitoria.missoes[0].fase, 'pronta')
  assert.equal(vitoria.personagem.moedas, 4)
  const registro = JSON.parse(await ler()).diario.at(-1)
  assert.deepEqual(registro.rolagens[0].faces, [8])
  assert.deepEqual(registro.eventos.slice(-3).map(i => i.tipo), ['encerrarCombate', 'encontro', 'missao'])
  assert.deepEqual((await enviar(final)).dados, { ...vitoria, situacao: 'repetida' })
  assert.deepEqual((await agir()).combate, ultimo.combate)
  const repetida = await agir(ruivo)
  assert.deepEqual(repetida.chat, vitoria.chat)
  const patio = await ir('patio')
  assert.ok(patio.saidas.find(s => s.id === 'toca').bloqueio)
  assert.equal((await ir('toca')).personagem.local, 'patio')
  await ir('estalagem')
  const entregar = { tipo: 'entregar', missao: 'vigilia' }
  const paga = await agir(entregar)
  assert.equal(paga.personagem.moedas, 10)
  await agir(entregar)
  const fim = await reabrir()
  assert.deepEqual(fim.personagem, paga.personagem)
  assert.equal(fim.personagem.local, 'estalagem')
  assert.equal(fim.missoes[0].fase, 'concluida')
  assert.equal(fim.personagem.pv.atuais, 12)
  assert.equal(fim.personagem.inventario.find(i => i.id === 'tonico').quantidade, 2)
  assert.equal(JSON.parse(await ler()).estado.encontros.matilha, 'vencido')
  t.diagnostic('A · 4 ataques, vitória, Estalagem Azul, 10 moedas, 12 PV, 2 tônicos, missão concluída.')
})

test('04 B por HTTP, derrota por turnos normais, resgate persistido, cura e nova tentativa', async t => {
  const { agir, inicio, ir, ler, reabrir, enviar, pedido } = await iniciarCombate(t, '05')
  const passar = { tipo: 'passar' }
  for (const pv of [8, 8, 6, 4, 2]) assert.equal((await agir(passar)).personagem.pv.atuais, pv)
  const antes = await ler()
  const ultimo = pedido(passar)
  await reabrir(escritaParcial)
  assert.equal((await enviar(ultimo)).status, 500)
  assert.equal(await ler(), antes)
  await reabrir()
  const derrota = await agir(passar)
  assert.match(derrota.chat.at(-1).texto, /Derrota. Rui/)
  assert.deepEqual((await enviar(ultimo)).dados, { ...derrota, situacao: 'repetida' })
  const c = await reabrir()
  assert.equal(c.combate, null)
  assert.equal(c.personagem.local, 'patio')
  assert.equal(c.personagem.pv.atuais, 1)
  assert.equal(c.personagem.moedas, 4)
  assert.deepEqual(c.personagem.inventario.map(i => i.quantidade), inicio.personagem.inventario.map(i => i.quantidade))
  assert.equal(c.missoes[0].fase, 'ativa')
  assert.equal(c.missoes[0].objetivoCumprido, false)
  assert.equal(JSON.parse(await ler()).estado.encontros.matilha, 'intacto')
  assert.equal(c.saidas.find(s => s.id === 'toca').bloqueio, null)
  assert.equal((await agir()).personagem.pv.atuais, 2)
  assert.deepEqual((await agir(passar)).chat, derrota.chat)
  const cura = await agir({ tipo: 'usar', item: 'tonico' })
  assert.equal(cura.personagem.pv.atuais, 5)
  assert.equal(cura.personagem.inventario.find(i => i.id === 'tonico').quantidade, 1)
  const volta = await ir('toca')
  assert.equal(volta.combate.rodada, 1)
  assert.equal(volta.combate.ordem.filter(i => i.derrotado === false).length, 2)
  t.diagnostic('B · 6 turnos sem atacar, resgate no pátio com 1 PV, missão ativa, tônico e reentrada.')
})

test('B1 conversas preservam snapshots e somem com a alteração de que dependiam', async t => {
  const pasta = await temporario(t)
  const http = await conectar(t, pasta.abrir())
  const { dados: c } = await http('/campanhas', { operacao: 'b1', revisao: 0 })
  const url = '/campanhas/' + c.id
  const falar = revisao => ({ operacao: 'fala' + revisao, revisao, acao: { tipo: 'falar', npc: 'nara' } })
  await http(url + '/acao', falar(1))
  await http(url + '/acao', { revisao: 2, operacao: 'pagar', acao: { tipo: 'subornar' } })
  for (let i = 3; i < 35; i++) await http(url + '/acao', falar(i))
  const salvo = JSON.parse(await pasta.ler(c.id))
  assert.deepEqual(salvo.historico.map(h => h.operacao), ['pagar'])
  const r = await http(url + '/desfazer', { operacao: 'voltar', revisao: 35 })
  assert.equal(r.dados.chat.length, 1)
  assert.equal(r.dados.personagem.moedas, 8)
  assert.equal(r.dados.podeDesfazer, false)
  assert.equal((await http(url + '/acao', falar(34))).dados.situacao, 'revertida')
  assert.equal((await http(url + '/acao', falar(1))).dados.situacao, 'repetida')
  assert.equal(JSON.parse(await pasta.ler(c.id)).diario.length, 36)
})

test('B2 Desfazer e trocar de alvo preserva a rolagem de Lia', async t => {
  const { agir, ler } = await iniciarCombate(t, '05')
  await agir({ tipo: 'passar' })
  async function golpe(alvo) {
    await agir({ tipo: 'atacar', alvo })
    return JSON.parse(await ler()).diario.at(-1).rolagens[0]
  }
  const primeiro = await golpe('lobo-cinza')
  await agir()
  assert.deepEqual(await golpe('lobo-ruivo'), primeiro)
  assert.equal(primeiro.chave, 'ataque.lia')
})

const { criarInterprete } = require('../servidor/interprete')

test('05 jornada de texto pelo Gateway e MockProvider, da conversa à recompensa', async t => {
  const pasta = await temporario(t)
  const metricas = []
  const interpretar = criarInterprete({ observar: m => metricas.push(m) })
  const http = await conectar(t, pasta.abrir(), interpretar)
  let c = (await http('/campanhas', { operacao: 'inicio05', revisao: 0 })).dados
  const url = '/campanhas/' + c.id
  const arquivos = disco.abrir(pasta.diretorio)
  const fixture = await arquivos.ler(c.id)
  fixture.semente = '18'.padStart(64, '0')
  await arquivos.gravar(fixture)
  async function dizer(texto, resultados) {
    const pedido = { operacao: 'fala-' + c.revisao, revisao: c.revisao, texto }
    const r = await http(url + '/texto', pedido)
    assert.equal(r.status, 200)
    c = r.dados
    conferirPrivacidade(c)
    const ultima = c.chat.at(-1)
    assert.equal(ultima.pedido, texto)
    assert.deepEqual(ultima.etapas.map(p => p.resultado), resultados.split(' '))
    return pedido
  }
  await dizer('Oi, Nara!', 'interacao')
  await dizer('Convenço Nara e entro.', 'pendencia')
  assert.ok(c.pendencia)
  assert.equal(c.personagem.local, 'portao')
  await dizer('Rolo o dado.', 'falha')
  assert.equal(c.chat.at(-1).teste.face, 1)
  await dizer('Pago o suborno.', 'confirmacao')
  assert.deepEqual([c.personagem.moedas, c.proposta.total], [8, 2])
  await dizer('Confirmo.', 'sucesso')
  await dizer('Quero entrar na fortaleza.', 'sucesso')
  const antes = await arquivos.ler(c.id)
  await dizer('Quanto custa um tônico?', 'informacao')
  assert.match(c.chat.at(-1).texto, /2 moedas/)
  assert.deepEqual((await arquivos.ler(c.id)).estado, antes.estado)
  await dizer('Compre dois tônicos.', 'confirmacao')
  assert.match(c.chat.at(-1).texto, /Tônico × 2 por 4 moedas\. Confirma\?/)
  assert.deepEqual(c.chat.at(-1).termos, [{ oferta: 'venda-tonico', quantidade: 2, total: 4 }])
  assert.deepEqual((await arquivos.ler(c.id)).estado, antes.estado)
  const compra = await dizer('Confirmo.', 'sucesso')
  assert.equal(c.personagem.moedas, 2)
  assert.equal(c.personagem.inventario.find(i => i.id === 'tonico').quantidade, 3)
  await dizer('Confirmo.', 'esclarecimento')
  assert.equal(c.personagem.moedas, 2)
  await dizer('Vou à estalagem e falo com Bram.', 'sucesso sucesso')
  await dizer('Compro uma cerveja e aceito a missão.', 'confirmacao')
  assert.match(c.chat.at(-1).texto, /Depois: aceitar Silêncio para o sino\. Confirma\?/)
  await dizer('Compro uma cerveja por uma moeda e aceito a missão.', 'confirmacao')
  assert.deepEqual([c.personagem.moedas, c.missoes[0].fase], [2, 'oferecida'])
  await dizer('Confirmo.', 'sucesso sucesso')
  assert.equal(c.missoes[0].fase, 'ativa')
  assert.equal(c.personagem.moedas, 1)
  await dizer('Volto ao pátio e examino as pegadas.', 'sucesso sucesso')
  await dizer('Entro na toca.', 'sucesso')
  await dizer('Me aproximo do cinza.', 'sucesso')
  await dizer('Ataco o cinza.', 'sucesso')
  assert.equal(c.personagem.pv.atuais, 10)
  await dizer('Uso meu fôlego.', 'sucesso')
  assert.equal(c.personagem.folego.atual, 0)
  assert.ok(c.combate.acao)
  await dizer('Ataco o ruivo.', 'sucesso')
  assert.equal(c.missoes[0].fase, 'pronta')
  await dizer('Volto pelo pátio até Bram.', 'sucesso sucesso')
  await dizer('Entrego a missão.', 'sucesso')
  const outro = await conectar(t, pasta.abrir(), interpretar)
  const final = (await outro(url)).dados
  assert.equal(final.personagem.local, 'estalagem')
  assert.equal(final.personagem.moedas, 7)
  assert.equal(final.personagem.pv.atuais, 12)
  assert.equal(final.missoes[0].fase, 'concluida')
  assert.equal(final.combate, null)
  assert.deepEqual((await outro(url + '/texto', compra)).dados, { ...final, situacao: 'repetida' })
  // Três dos 22 pedidos são aceites da lista fechada e dispensam o intérprete.
  assert.equal(metricas.length, 19)
  assert.ok(metricas.every(m => m.usd === 0 && m.status === 'OK' && m.provider === 'mock'))
  t.diagnostic('22 entradas, 19 chamadas, 7 moedas, 12 PV, fôlego 0, missão concluída e compra repetida sem chamada.')
})

test('05 uma confirmação por sequência, prefixo válido, concorrência, Desfazer e cache após falha', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const url = '/campanhas/' + id
  const suborno = { operacao: 'suborno', revisao: 1, acao: { tipo: 'subornar' } }
  assert.equal((await (await conectar(t, s))(url + '/acao', suborno)).status, 200)
  const metricas = []
  const interpretar = criarInterprete({
    observar: m => metricas.push(m),
    mock: () => ({ output: { passos: [
      { tipo: 'mover', destino: 'patio', referencia: null },
      { tipo: 'comprar', oferta: null, referencia: 'cerveja', quantidade: 1, total: 1 }
    ], excedente: true } })
  })
  let falhar = true
  const io = { ...escritaParcial, writeFile(...args) {
    if (falhar) return escritaParcial.writeFile(...args)
    return require('node:fs/promises').writeFile(...args)
  } }
  const http = await conectar(t, pasta.abrir({ io }), interpretar)
  const p = { operacao: 'tres', revisao: 2, texto: 'Entro, compro e bebo.' }
  const enviar = pedido => http(url + '/texto', pedido)
  const original = await pasta.ler(id)
  assert.equal((await enviar(p)).status, 500)
  assert.equal(await pasta.ler(id), original)
  falhar = false
  const dupla = await Promise.all([enviar(p), enviar(p)])
  assert.deepEqual(dupla.map(r => r.dados.situacao).sort(), ['confirmada', 'repetida'])
  const c = dupla[0].dados
  assert.equal(c.personagem.moedas, 6)
  assert.equal(c.personagem.local, 'patio')
  assert.deepEqual(c.chat.at(-1).etapas.map(p => p.resultado), ['sucesso', 'esclarecimento'])
  assert.match(c.chat.at(-1).texto, /Não reconheci essa oferta[\s\S]*mais de duas etapas/)
  assert.equal((await enviar({ ...p, texto: 'outra' })).status, 409)
  assert.equal((await enviar({ ...p, operacao: 'outra' })).status, 409)
  const volta = await http(url + '/desfazer', { operacao: 'undo', revisao: 3 })
  assert.deepEqual([volta.dados.personagem.moedas, volta.dados.personagem.local], [6, 'portao'])
  assert.equal((await enviar(p)).dados.situacao, 'revertida')
  assert.equal(metricas.length, 1)
})

test('05 provedor e validação falham sem gravação, retry, exposição de dados ou fallback', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const url = '/campanhas/' + id + '/texto'
  const original = await pasta.ler(id)
  const metricas = []
  const mensagens = []
  const sem = { referencia: null }
  const incorretos = [
    { tipo: 'rolar', face: 20 }, { tipo: 'atacar', alvo: 'x', ...sem }, { tipo: 'atacar', alvo: null, dano: 1, ...sem },
    { tipo: 'comprar', oferta: null, quantidade: 1, total: null, preco: 0, ...sem }, { tipo: 'moedas', delta: 30 },
    { tipo: 'comprar', oferta: null, quantidade: 0, total: null, ...sem }, { tipo: 'subornar', eventos: [] },
    { tipo: 'mover', destino: 'toca', ...sem }, { tipo: 'mover', destino: 'patio', referencia: 'pátio' },
    { tipo: 'falar', npc: 'bram', ...sem }, { tipo: 'informar', assunto: 'venda-tonico', sobre: null, ...sem },
    { tipo: 'esclarecer', opcoes: ['matilha'] }, { tipo: 'mover', destino: null, referencia: ' ' }
  ].map(passo => ({ passos: [{ tipo: 'subornar' }, passo], excedente: false }))
  incorretos.push({ passos: Array(3).fill({ tipo: 'examinar' }), excedente: false }, { passos: [{ tipo: 'examinar' }] },
    { passos: [], excedente: false }, null)
  const http = await conectar(t, s, criarInterprete({
    observar: m => metricas.push(m),
    mock: req => {
      mensagens.push(req.prompt)
      if (!incorretos.length) throw Error('sem conexão')
      return { output: incorretos.shift() }
    }
  }))
  const pedido = { operacao: 'texto', revisao: 1, texto: 'Falo com Nara.' }
  for (const dados of [{ preco: 0 }, { texto: '' }, { texto: 'x'.repeat(501) }, { eventos: [] }]) {
    assert.equal((await http(url, { ...pedido, ...dados })).status, 400)
  }
  const n = incorretos.length
  for (let i = 0; i <= n; i++) {
    const r = await http(url, { ...pedido, operacao: 'o' + i })
    assert.equal(r.status, 502)
    assert.equal(r.dados.erro, i < n ? 'proposta_invalida' : 'provedor_indisponivel')
  }
  assert.equal(await pasta.ler(id), original)
  assert.equal(metricas.length, n + 1)
  assert.equal(mensagens.length, n + 1)
  assert.ok(metricas.slice(0, n).every(m => m.status === 'INVALID'))
  for (const prompt of mensagens) {
    conferirPrivacidade(JSON.parse(prompt))
    assert.ok(!prompt.includes(id) && !prompt.includes('matilha'))
  }
})
