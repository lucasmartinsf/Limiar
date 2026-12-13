'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { criarServidor } = require('../servidor/http')
const { criar, temporario, compra, escritaParcial, rolagem } = require('./temporario')

async function conectar(t, servico) {
  const servidor = criarServidor(servico)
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

  const r = await s.confirmar(id, { operacao: 'secreta', revisao: 1, acao: { tipo: 'teste' } }, (_, rolar) => {
    rolar(rolagem)
    return compra
  })
  const resposta = await http('/campanhas/' + id)
  assert.deepEqual(resposta, {
    status: 200,
    dados: {
      id, revisao: 2, presentes: ['nara'],
      personagem: {
        id: 'lia', local: 'portao', pv: { atuais: 12, maximo: 12 }, moedas: 6,
        inventario: r.estado.personagem.inventario
      }
    }
  })
  const arquivo = JSON.parse(await pasta.ler(id))
  for (const chave of [arquivo.semente, arquivo.hashAventura, 'secreta', 'diario', 'historico', 'matilha', 'toca']) {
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
  for (const rota of [url, '/acao', '/pendencia', '/eventos', url + '/acao', url + '/confirmar']) {
    assert.equal((await http(rota, { eventos: compra })).status, 404)
  }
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
