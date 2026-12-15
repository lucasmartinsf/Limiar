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
      proposta_invalida: 'O intérprete devolveu uma proposta inválida. Revise ou tente novamente.',
      provedor_indisponivel: 'O intérprete não respondeu. Tente novamente ou use os botões.',
      historico_vazio: 'Não há ações para desfazer.'
    }
    el('erro').textContent = mensagens[erro.message] || 'Falha ao consultar o servidor. Tente novamente.'
    el('retorno').textContent = el('erro').textContent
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

function enviar(rota, acao, texto) {
  carregar(async () => {
    el('retorno').textContent = texto ? 'Interpretando…' : ''
    const revisao = atual?.revisao ?? 0
    const chave = JSON.stringify([rota, revisao, acao, texto])
    if (tentativa?.chave !== chave) tentativa = { chave, operacao: crypto.randomUUID() }
    const dados = await requisitar(rota, { operacao: tentativa.operacao, revisao, acao, texto })
    tentativa = null
    if (texto) {
      el('texto').value = ''
      requestAnimationFrame(() => el('texto').focus({ preventScroll: true }))
    }
    el('retorno').textContent = ''
    mostrar(dados)
  })
}

function comandos(c) {
  const painel = el('interacoes')
  const saidas = el('saidas')
  const caminho = api + '/' + c.id
  const agir = acao => enviar(caminho + '/acao', acao)
  informacoes(c, agir)
  comercio(c, agir)
  painel.replaceChildren()
  saidas.replaceChildren()
  saidas.hidden = Boolean(c.pendencia || c.combate)
  if (c.combate) return turno(painel, c.combate, agir)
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

function turno(painel, combate, agir) {
  const { rodada, ativo, ordem, movimento, alcance, acao, bonus } = combate
  const atual = ordem.find(i => i.id === ativo)
  painel.append(criar('small', 'Rodada ' + rodada + ' · Turno de ' + atual.nome))
  const lista = criar('ol', '', 'ordem')
  for (const i of ordem) {
    const situacao = i.derrotado ? ' · derrotado' : i.distancia ? ' · ' + i.distancia + ' pés' : ''
    lista.append(criar('li', i.nome + situacao, i.id === ativo ? 'ativo' : ''))
  }
  const recursos = [acao && '1 ação', bonus && '1 bônus', movimento + ' pés de movimento'].filter(Boolean)
  painel.append(lista, criar('p', recursos.join(' · ')))
  painel.append(criar('p', 'Alcance de ' + alcance + ' pés. Atacar encerra seu turno.'))
  if (combate.folego) botao(painel, 'Usar fôlego', 'coracao', () => agir({ tipo: 'folego' }), 'Bônus')
  for (const { id: alvo, nome, aproximar, atacar } of ordem) {
    if (aproximar) botao(painel, 'Aproximar de ' + nome, 'seta', () => agir({ tipo: 'aproximar', alvo }))
    if (atacar) {
      const atacarAlvo = evento => {
        if (evento.detail <= 1) agir({ tipo: 'atacar', alvo })
      }
      botao(painel, 'Atacar ' + nome, 'dado', atacarAlvo).className = 'ouro'
    }
  }
  if (combate.passar) botao(painel, 'Encerrar turno', 'voltar', () => agir({ tipo: 'passar' }))
}

function moedas(valor) {
  return valor + (valor === 1 ? ' moeda' : ' moedas')
}

function comercio(c, agir) {
  const painel = el('ofertas')
  painel.hidden = !c.ofertas.length && !c.descansoMinutos
  painel.replaceChildren(criar('small', 'Comércio e serviços'))
  for (const o of c.ofertas) {
    const linha = criar('div', '', 'oferta')
    const descricao = criar('div', o.nome + (o.unidades > 1 ? ' × ' + o.unidades : ''))
    descricao.append(criar('p', o.vendedor + ' · ' + moedas(o.preco) + (o.servico ? ' por diária' : ' cada')))
    linha.append(descricao)
    const qtd = document.createElement('input')
    qtd.type = 'number'
    qtd.value = qtd.min = '1'
    qtd.required = true
    qtd.setAttribute('aria-label', 'Quantidade de ' + o.nome)
    if (!o.servico) linha.append(qtd)
    const confirmar = criar('button', o.servico ? 'Contratar' : 'Comprar')
    confirmar.onclick = evento => {
      if (evento.detail > 1 || !qtd.reportValidity()) return
      agir({ tipo: 'comprar', oferta: o.id, quantidade: o.servico ? 1 : qtd.valueAsNumber })
    }
    linha.append(confirmar)
    painel.append(linha)
  }
  if (c.descansoMinutos) {
    const descansar = () => agir({ tipo: 'descansar' })
    botao(painel, 'Descansar', 'livro', descansar, c.descansoMinutos / 60 + ' horas').className = 'ouro'
  }
}

function informacoes(c, agir) {
  const { dia, minuto } = c.relogio
  const hora = [Math.floor(minuto / 60), minuto % 60].map(n => String(n).padStart(2, '0')).join(':')
  const f = c.personagem.folego
  el('situacao').replaceChildren(criar('span', 'Dia ' + dia + ' · ' + hora),
    criar('span', 'Fôlego ' + f.atual + '/' + f.maximo),
    criar('span', c.hospedagem ? 'Diária disponível' : 'Sem diária'))
  const itens = el('inventario')
  itens.replaceChildren()
  for (const item of c.personagem.inventario) {
    const linha = criar('div', item.nome + ' × ' + item.quantidade, 'item')
    if (item.equipado) linha.append(criar('span', 'Em uso · ' + item.equipado))
    if (item.usar) botao(linha, 'Usar', 'coracao', () => agir({ tipo: 'usar', item: item.id }))
    itens.append(linha)
  }
  const missoes = el('missoes')
  missoes.hidden = !c.missoes.length
  missoes.replaceChildren()
  const fases = { oferecida: 'Oferta', ativa: 'Ativa', pronta: 'Pronta para entrega', concluida: 'Concluída' }
  for (const m of c.missoes) {
    const titulo = 'Missão · ' + fases[m.fase] + ' · ' + moedas(m.recompensa)
    missoes.append(criar('small', titulo), criar('strong', m.nome), criar('p', m.pedido))
    if (m.fase === 'ativa' && !c.combate) {
      missoes.append(criar('p', m.objetivoCumprido ? 'Volte a Bram.' : 'Encontro pendente.'))
    }
    if (m.fase === 'pronta' && !m.entregar) missoes.append(criar('p', 'Volte a Bram na Estalagem Azul.'))
    if (m.aceitar || m.entregar) {
      const escolher = () => agir({ tipo: m.aceitar ? 'aceitar' : 'entregar', missao: m.id })
      botao(missoes, m.aceitar ? 'Aceitar missão' : 'Entregar missão', 'livro', escolher).className = 'ouro'
    }
  }
}

function diario(c) {
  const chat = el('chat')
  chat.replaceChildren()
  if (!c.chat.length) {
    chat.append(criar('small', 'Início da jornada'),
      criar('p', 'Escolha uma interação para começar a jornada de Lia.'))
  }
  const rotulos = {
    sucesso: 'Sucesso', falha: 'Falha', interacao: 'Interação', informacao: 'Informação',
    pendencia: 'Teste pendente', esclarecimento: 'Esclareça', naoSuportada: 'Ação indisponível',
    confirmacao: 'Confirme a compra'
  }
  for (const { pedido, texto, teste, etapas } of c.chat) {
    const artigo = document.createElement('article')
    artigo.append(criar('div', 'Lia · ' + pedido, 'intencao'))
    const resumo = etapas?.map(p => rotulos[p.resultado]).join(' → ')
    artigo.append(criar('small', resumo || 'Narrador'))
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
  el('saldo').textContent = moedas(c.personagem.moedas)
  el('desfazer').disabled = !c.podeDesfazer
  comandos(c)
  diario(c)
}

function retomar(id) {
  carregar(async () => mostrar(await requisitar(api + '/' + id)))
}

function menu() {
  carregar(async () => {
    el('texto').value = ''
    el('retorno').textContent = ''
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

el('mensagem').onsubmit = evento => {
  evento.preventDefault()
  const texto = el('texto').value.trim()
  if (!ocupado && texto) enviar(api + '/' + atual.id + '/texto', undefined, texto)
}
el('criar').onclick = () => enviar(api)
el('desfazer').onclick = evento => {
  if (evento.detail < 2) enviar(api + '/' + atual.id + '/desfazer')
}
el('campanhas').onclick = menu
if (/^#[a-f0-9]{64}$/.test(location.hash)) retomar(location.hash.slice(1))
else menu()
