'use strict'

const el = id => document.getElementById(id)
const api = '/campanhas'
let atual
let ocupado = false
let tentativa

function criar(tag, texto, classe) {
  const item = document.createElement(tag)
  item.textContent = texto
  if (classe) item.className = classe
  return item
}

function botao(pai, texto, icone, executar, detalhe) {
  const b = criar('button', texto)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const uso = document.createElementNS(svg.namespaceURI, 'use')
  uso.setAttribute('href', '#' + icone)
  svg.append(uso)
  b.prepend(svg)
  if (detalhe) b.append(criar('span', detalhe))
  b.onclick = executar
  pai.append(b)
  return b
}

async function requisitar(rota, pedido) {
  const res = await fetch(rota, pedido && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pedido)
  })
  const dados = await res.json()
  if (!res.ok) throw new Error(dados.erro)
  return dados
}

async function carregar(tarefa) {
  if (ocupado) return
  ocupado = true
  document.querySelector('main').inert = true
  el('erro').hidden = true
  try {
    await tarefa()
  } catch (erro) {
    const mensagens = {
      aventura_incompativel: 'Esta campanha usa outra versão da aventura. O arquivo foi preservado.',
      revisao_divergente: 'A campanha mudou em outra janela. Confira a versão atual antes de agir.',
      campanha_inexistente: 'Campanha não encontrada.',
      historico_vazio: 'Não há ações para desfazer.'
    }
    el('erro').textContent = mensagens[erro.message] || 'Falha ao consultar o servidor. Tente novamente.'
    el('erro').hidden = false
    if (erro.message === 'revisao_divergente' && atual) {
      tentativa = null
      const dados = await requisitar(api + '/' + atual.id).catch(() => null)
      if (dados) mostrar(dados)
    }
  } finally {
    ocupado = false
    document.querySelector('main').inert = false
  }
}

function enviar(rota, acao) {
  carregar(async () => {
    const revisao = atual?.revisao ?? 0
    const chave = JSON.stringify([rota, revisao, acao])
    if (tentativa?.chave !== chave) tentativa = { chave, operacao: crypto.randomUUID() }
    const dados = await requisitar(rota, { operacao: tentativa.operacao, revisao, acao })
    tentativa = null
    mostrar(dados)
  })
}

function comandos(c) {
  const painel = el('interacoes')
  const saidas = el('saidas')
  const caminho = api + '/' + c.id
  const agir = acao => enviar(caminho + '/acao', acao)
  painel.replaceChildren()
  saidas.replaceChildren()
  saidas.hidden = Boolean(c.pendencia)
  if (c.pendencia) {
    const { dado, bonus } = c.pendencia
    painel.append(criar('small', 'Teste de persuasão'))
    painel.append(criar('p', 'Nara aguarda sua resposta. Role para descobrir se Lia consegue convencê-la.'))
    const resolver = tipo => enviar(caminho + '/pendencia', { tipo })
    botao(painel, 'Rolar 1d' + dado + ' + ' + bonus, 'dado', () => resolver('rolar')).className = 'ouro'
    botao(painel, 'Cancelar teste', 'voltar', () => resolver('cancelar'))
    return
  }
  painel.append(criar('small', 'Interações'))
  for (const { id, nome, papel } of c.presentes) {
    botao(painel, 'Falar com ' + nome, 'fala', () => agir({ tipo: 'falar', npc: id }), papel)
  }
  botao(painel, 'Examinar o local', 'olho', () => agir({ tipo: 'examinar' }))
  if (c.opcoes.persuadir) {
    botao(painel, 'Persuadir Nara', 'dado', () => agir({ tipo: 'persuadir' })).className = 'ouro'
  }
  if (c.opcoes.suborno !== null) {
    botao(painel, 'Oferecer suborno', 'moeda', () => agir({ tipo: 'subornar' }), c.opcoes.suborno + ' moedas')
  }
  saidas.append(criar('small', 'Saídas'))
  for (const { nome, id, visitado, bloqueio } of c.saidas) {
    const ir = () => agir({ tipo: 'mover', destino: id })
    const b = botao(saidas, nome, 'seta', ir, visitado ? 'Visitado' : 'Não visitado')
    b.disabled = Boolean(bloqueio)
    if (bloqueio) saidas.append(criar('p', bloqueio))
  }
}

function diario(c) {
  const chat = el('chat')
  chat.replaceChildren()
  if (!c.chat.length) {
    chat.append(criar('small', 'Início da jornada'),
      criar('p', 'Escolha uma interação para começar a jornada de Lia.'))
  }
  for (const { pedido, texto, teste } of c.chat) {
    const artigo = document.createElement('article')
    artigo.append(criar('div', 'Lia · ' + pedido, 'intencao'))
    artigo.append(criar('small', 'Narrador'))
    if (teste) {
      const status = teste.sucesso ? 'Sucesso' : 'Falha'
      const conta = teste.face + ' + ' + teste.bonus + ' = ' + teste.total
      artigo.append(criar('div', status + ' · ' + conta, 'resultado' + (teste.sucesso ? ' sucesso' : '')))
    }
    artigo.append(criar('p', texto))
    chat.append(artigo)
  }
  chat.scrollTop = chat.scrollHeight
}

function tela(jogando) {
  document.body.classList.toggle('em-jogo', jogando)
  for (const id of ['jogo', 'ficha', 'campanhas']) el(id).hidden = !jogando
  el('criar').hidden = jogando
  el('salvas').hidden = true
}

function mostrar(c) {
  atual = c
  tela(true)
  history.replaceState(null, '', '#' + c.id)
  el('paisagem').dataset.local = c.personagem.local
  el('legenda').textContent = 'A vigília da Estalagem Azul'
  el('titulo').textContent = c.local.nome
  el('descricao').textContent = c.local.descricao
  el('pv').textContent = c.personagem.pv.atuais + '/' + c.personagem.pv.maximo
  el('saldo').textContent = c.personagem.moedas
  el('desfazer').disabled = !c.podeDesfazer
  comandos(c)
  diario(c)
}

function retomar(id) {
  carregar(async () => mostrar(await requisitar(api + '/' + id)))
}

function menu() {
  carregar(async () => {
    const { campanhas } = await requisitar(api)
    atual = null
    history.replaceState(null, '', '/')
    tela(false)
    el('paisagem').dataset.local = 'portao'
    el('legenda').textContent = 'Aventura de nível 1'
    el('titulo').textContent = 'A vigília da Estalagem Azul'
    el('descricao').textContent = 'Guie Lia por uma fortaleza na neve, onde cada uivo faz soar o sino da guarda.'
    el('lista').replaceChildren()
    for (const id of campanhas) {
      botao(el('lista'), 'Lia · ' + id.slice(0, 8), 'livro', () => retomar(id))
    }
    el('salvas').hidden = !campanhas.length
  })
}

el('criar').onclick = () => enviar(api)
el('desfazer').onclick = evento => {
  if (evento.detail < 2) enviar(api + '/' + atual.id + '/desfazer')
}
el('campanhas').onclick = menu
if (/^#[a-f0-9]{64}$/.test(location.hash)) retomar(location.hash.slice(1))
else menu()
