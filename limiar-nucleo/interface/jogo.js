'use strict'

const el = id => document.getElementById(id)
const api = '/campanhas'
const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)')
let atual
let ocupado = false
let tentativa
// Campanha cujo histórico está no diário; outra campanha recomeça a leitura pelo fim.
let exibida = null
// Conflito cuja recarga falhou: o estado na tela é sabidamente antigo até uma leitura bem-sucedida.
let desatualizada = false

const rotulos = {
  sucesso: 'Realizada', falha: 'Falha', interacao: 'Interação', informacao: 'Informação',
  pendencia: 'Teste pendente', esclarecimento: 'Esclareça', naoSuportada: 'Ação indisponível',
  confirmacao: 'Proposta'
}
const etapas = {
  mover: 'Deslocamento', falar: 'Conversa', examinar: 'Exame do local', persuadir: 'Persuasão',
  subornar: 'Suborno', comprar: 'Compra', confirmar: 'Confirmação', aceitar: 'Aceite de missão',
  entregar: 'Entrega de missão', rolar: 'Rolagem', cancelar: 'Cancelamento do teste', informar: 'Pergunta',
  interagir: 'Gesto', esclarecer: 'Esclarecimento', naoSuportada: 'Pedido', aproximar: 'Aproximação',
  atacar: 'Ataque', folego: 'Fôlego', passar: 'Fim do turno', usar: 'Uso de item', descansar: 'Descanso'
}
const mensagens = {
  aventura_incompativel: 'Esta campanha usa outra versão da aventura. O arquivo foi preservado.',
  revisao_divergente: 'A campanha mudou em outra janela. O estado foi atualizado: confira e escolha de novo.',
  campanha_inexistente: 'Campanha não encontrada.',
  proposta_invalida: 'O intérprete devolveu uma proposta inválida. Revise ou tente novamente.',
  proposta_vencida: 'A proposta não vale mais. Nada foi cobrado.',
  provedor_indisponivel: 'O intérprete não respondeu. Tente novamente ou use os botões.',
  historico_vazio: 'Não há ações para desfazer.'
}
const antiga = 'A campanha mudou em outra janela e a versão atual não pôde ser carregada. ' +
  'Recarregue a campanha antes de agir; seu rascunho foi mantido.'
// Erros que uma repetição idêntica não resolve.
const definitivos = new Set(['aventura_incompativel', 'revisao_divergente', 'campanha_inexistente', 'historico_vazio',
  'texto_invalido', 'comando_invalido', 'pedido_invalido', 'id_invalido', 'identificador_incompativel',
  'campanha_existente', 'proposta_vencida'])

function criar(tag, texto, classe) {
  const item = document.createElement(tag)
  item.textContent = texto
  if (classe) item.className = classe
  return item
}

function botao(pai, texto, icone, executar, detalhe) {
  const b = criar('button', texto)
  b.type = 'button'
  b.dataset.chave = texto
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

let descritos = 0
function descrever(alvo, texto, classe) {
  const nota = criar('p', texto, classe)
  nota.id = 'nota-' + ++descritos
  alvo.setAttribute('aria-describedby', nota.id)
  return nota
}

async function requisitar(rota, pedido, signal) {
  const res = await fetch(rota, pedido ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pedido)
  } : { signal })
  const dados = await res.json()
  if (!res.ok) throw new Error(dados.erro)
  return dados
}

// Toda requisição bloqueia a página inteira, inclusive o botão Campanhas no cabeçalho.
function ocupar(sim, progresso = '') {
  document.body.classList.toggle('ocupado', sim)
  document.querySelector('main').inert = sim
  document.querySelector('main').setAttribute('aria-busy', String(sim))
  el('campanhas').disabled = sim
  el('atividade').textContent = progresso
}

function avisar(texto, repetir, rotulo = 'Tentar de novo') {
  for (const id of ['erro', 'aviso']) {
    const caixa = el(id)
    caixa.replaceChildren()
    caixa.hidden = !texto
    if (!texto) continue
    caixa.append(criar('span', texto))
    if (repetir) botao(caixa, rotulo, 'voltar', repetir)
  }
}

function lembrarFoco() {
  const f = document.activeElement
  if (!f || f === document.body) return null
  return f.dataset.chave ? { chave: f.dataset.chave } : f.id ? { id: f.id } : null
}

const substitutos = '#interacoes button, #missoes button, #ofertas button, #saidas button, #criar, #lista button'

function restaurarFoco(foco) {
  if (!foco || document.querySelector('dialog[open]')) return
  const visivel = b => b && !b.disabled && !b.closest('[inert]') && b.getClientRects().length
  let alvo = foco.id ? el(foco.id) : document.querySelector('[data-chave="' + CSS.escape(foco.chave) + '"]')
  if (globalThis.alpha && foco.id === 'texto') {
    // Enter no fim da revisão não deve disparar um comando de jogo por acidente.
    if (document.activeElement !== document.body && visivel(document.activeElement)) return
    if (atual?.pendencia) alvo = el('interacoes').querySelector('button.ouro')
    else if (!visivel(alvo)) alvo = el('chat')
  }
  // Sem o controle anterior, o foco vai ao primeiro comando disponível da nova situação.
  if (!visivel(alvo)) alvo = [...document.querySelectorAll(substitutos)].find(visivel)
  if (visivel(alvo)) alvo.focus({ preventScroll: true })
}

async function carregar(tarefa, { progresso = 'Consultando o servidor…', repetir, foco } = {}) {
  if (ocupado) return
  ocupado = true
  const anterior = foco ?? lembrarFoco()
  let falha = null
  avisar(null)
  ocupar(true, progresso)
  try {
    await tarefa()
  } catch (erro) {
    const codigo = erro.message
    falha = [mensagens[codigo] || 'Falha ao consultar o servidor. Tente novamente.',
      !definitivos.has(codigo) && repetir]
    if (codigo === 'identificador_incompativel') tentativa = null
    if (['revisao_divergente', 'proposta_vencida'].includes(codigo) && atual) {
      tentativa = null
      const dados = await requisitar(api + '/' + atual.id).catch(() => null)
      if (dados) mostrar(dados, false)
      else desatualizar(true)
    }
  } finally {
    ocupado = false
    ocupar(false)
    // Só uma leitura (GET) recupera o estado; nenhum comando é repetido.
    if (falha && desatualizada) falha = [antiga, recarregar, 'Recarregar campanha']
    // Alertas só são anunciados fora da região inerte.
    if (falha) avisar(...falha)
    restaurarFoco(anterior)
  }
}

function desatualizar(sim) {
  desatualizada = sim
  el('jogo').classList.toggle('desatualizado', sim)
  el('comandos').inert = sim
  for (const b of document.querySelectorAll('#mensagem button, .proposta button')) b.disabled = sim
  el('desfazer').disabled = sim || !atual?.podeDesfazer
}

function recarregar() {
  const id = atual.id
  carregar(async () => mostrar(await requisitar(api + '/' + id), false),
    { progresso: 'Recarregando a campanha…', foco: { chave: 'Recarregar campanha' } })
}

function enviar(rota, acao, texto) {
  if (desatualizada) return
  const progresso = texto ? 'Interpretando o pedido…' : !atual ? 'Criando campanha…'
    : rota.endsWith('/desfazer') ? 'Desfazendo a última ação…' : 'Resolvendo a ação…'
  carregar(async () => {
    const revisao = atual?.revisao ?? 0
    const chave = JSON.stringify([rota, revisao, acao, texto])
    if (tentativa?.chave !== chave) tentativa = { chave, operacao: crypto.randomUUID() }
    const pedido = { operacao: tentativa.operacao, revisao, acao, texto }
    const dados = globalThis.alpha ? await globalThis.alpha.enviar(rota, pedido, atual) : await requisitar(rota, pedido)
    tentativa = null
    // Apaga só o texto confirmado, nunca um rascunho diferente. Na Alpha, uma falha do intérprete preserva o texto.
    if (texto && el('texto').value.trim() === texto && !dados.erroAlpha) el('texto').value = ''
    mostrar(dados, true)
  }, { progresso, repetir: () => enviar(rota, acao, texto), foco: texto ? { id: 'texto' } : undefined })
}

function comandos(c) {
  const painel = el('interacoes')
  const saidas = el('saidas')
  const caminho = api + '/' + c.id
  const agir = acao => enviar(caminho + '/acao', acao)
  informacoes(c, agir)
  missoes(c, agir)
  comercio(c, agir)
  painel.replaceChildren()
  saidas.replaceChildren()
  saidas.hidden = Boolean(c.pendencia || c.combate)
  if (c.combate) return turno(painel, c, agir)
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
    botao(painel, 'Oferecer suborno', 'moeda', () => agir({ tipo: 'subornar' }), moedas(c.opcoes.suborno))
  }
  saidas.append(criar('small', 'Saídas'))
  for (const { nome, id, visitado, bloqueio } of c.saidas) {
    const ir = () => agir({ tipo: 'mover', destino: id })
    const b = botao(saidas, nome, 'seta', ir, bloqueio ? 'Bloqueada' : visitado ? 'Visitado' : 'Não visitado')
    b.disabled = Boolean(bloqueio)
    if (bloqueio) saidas.append(descrever(b, bloqueio))
  }
}

function etiqueta(texto, tipo) {
  const marca = criar('span', texto, 'etiqueta')
  marca.dataset.tipo = tipo
  return marca
}

function turno(painel, c, agir) {
  const { rodada, ativo, ordem, movimento, alcance, acao, bonus } = c.combate
  const vez = ordem.find(i => i.id === ativo)
  const proprio = ativo === c.personagem.id
  painel.append(criar('small', 'Combate · Rodada ' + rodada), criar('strong', 'Turno de ' + vez.nome, 'vez'))
  const lista = criar('ol', '', 'ordem')
  lista.setAttribute('aria-label', 'Ordem de iniciativa')
  for (const i of ordem) {
    const linha = criar('li', '')
    linha.append(criar('span', i.nome, 'nome'))
    if (i.id === ativo) {
      linha.setAttribute('aria-current', 'true')
      linha.append(etiqueta('Agindo', 'ativo'))
    }
    if (i.derrotado) linha.append(etiqueta('Derrotado', 'derrotado'))
    else if (i.distancia !== undefined) {
      const perto = i.distancia <= alcance
      const texto = i.distancia + ' pés · ' + (perto ? 'ao alcance' : 'fora de alcance')
      linha.append(etiqueta(texto, perto ? 'perto' : 'longe'))
    }
    linha.dataset.derrotado = Boolean(i.derrotado)
    lista.append(linha)
  }
  painel.append(lista)
  if (!proprio) return painel.append(criar('p', 'Aguardando o turno de ' + vez.nome + '.'))
  const recursos = criar('ul', '', 'recursos')
  recursos.setAttribute('aria-label', 'Recursos do turno')
  for (const [nome, livre, valor] of [['Ação', acao, acao ? 'disponível' : 'usada'],
    ['Bônus', bonus, bonus ? 'disponível' : 'usado'], ['Movimento', movimento > 0, movimento + ' pés']]) {
    const item = criar('li', '')
    item.append(criar('span', nome), criar('b', valor))
    item.dataset.livre = Boolean(livre)
    recursos.append(item)
  }
  painel.append(recursos, criar('p', 'Alcance da arma: ' + alcance + ' pés. Atacar encerra o turno.'))
  for (const { id: alvo, nome, distancia, derrotado, aproximar, atacar } of ordem) {
    if (alvo === c.personagem.id || derrotado) continue
    if (aproximar) {
      botao(painel, 'Aproximar de ' + nome, 'seta', () => agir({ tipo: 'aproximar', alvo }), 'Movimento')
    }
    const atacarAlvo = evento => {
      if (evento.detail <= 1) agir({ tipo: 'atacar', alvo })
    }
    const motivo = distancia > alcance ? 'Fora de alcance' : !acao ? 'Ação usada' : 'Indisponível'
    const b = botao(painel, 'Atacar ' + nome, 'dado', atacarAlvo, atacar ? 'Ação' : motivo)
    if (atacar) b.className = 'ouro'
    else b.disabled = true
  }
  const pv = c.personagem.pv
  const semFolego = !bonus ? 'Bônus usado' : pv.atuais >= pv.maximo ? 'PV no máximo' : 'Indisponível'
  const folego = botao(painel, 'Usar fôlego', 'coracao', () => agir({ tipo: 'folego' }),
    c.combate.folego ? 'Bônus' : semFolego)
  folego.disabled = !c.combate.folego
  if (c.combate.passar) botao(painel, 'Encerrar turno', 'voltar', () => agir({ tipo: 'passar' }))
}

function moedas(valor) {
  return valor + (valor === 1 ? ' moeda' : ' moedas')
}

function unidades(valor) {
  return valor + (valor === 1 ? ' unidade' : ' unidades')
}

// Prévia local do custo; preço, limite e elegibilidade continuam decididos pelo servidor.
function comercio(c, agir) {
  const painel = el('ofertas')
  painel.hidden = !c.ofertas.length && !c.descansoMinutos
  painel.replaceChildren(criar('small', 'Comércio e serviços'))
  for (const o of c.ofertas) {
    const linha = criar('div', '', 'oferta')
    const descricao = criar('div', '', 'produto')
    const lote = o.unidades > 1 ? ' (' + unidades(o.unidades) + ')' : ''
    descricao.append(criar('strong', o.nome),
      criar('p', o.vendedor + ' · ' + moedas(o.preco) + (o.servico ? ' por diária' : ' por compra' + lote)))
    linha.append(descricao)
    const confirmar = criar('button', o.servico ? 'Contratar' : 'Comprar')
    confirmar.type = 'button'
    confirmar.dataset.chave = confirmar.textContent + ' ' + o.nome
    confirmar.setAttribute('aria-label', confirmar.dataset.chave)
    const total = criar('p', '', 'total')
    total.setAttribute('aria-live', 'polite')
    const qtd = document.createElement('input')
    qtd.type = 'number'
    qtd.value = qtd.min = qtd.step = '1'
    qtd.inputMode = 'numeric'
    qtd.required = true
    qtd.setAttribute('aria-label', 'Quantidade de compras de ' + o.nome)
    const atualizar = () => {
      const q = o.servico ? 1 : qtd.valueAsNumber
      const valido = Number.isSafeInteger(q) && q >= 1 && Number.isSafeInteger(q * o.preco)
      qtd.setCustomValidity(valido ? '' : 'Informe uma quantidade inteira a partir de 1.')
      const falta = valido && q * o.preco > c.personagem.moedas
      total.dataset.alerta = !valido || falta
      if (!valido) total.textContent = 'Quantidade inválida: use um número inteiro a partir de 1.'
      else if (o.servico) total.textContent = 'Total: ' + moedas(o.preco) + ' por 1 diária'
      else total.textContent = 'Total: ' + moedas(q * o.preco) + ' por ' + unidades(q * o.unidades)
      if (falta) total.textContent += '. Saldo insuficiente: Lia tem ' + moedas(c.personagem.moedas) + '.'
    }
    qtd.oninput = atualizar
    confirmar.onclick = evento => {
      if (evento.detail > 1 || !qtd.reportValidity()) return
      agir({ tipo: 'comprar', oferta: o.id, quantidade: o.servico ? 1 : qtd.valueAsNumber })
    }
    const controles = criar('div', '', 'controles')
    if (!o.servico) controles.append(qtd)
    controles.append(confirmar)
    linha.append(controles, total)
    total.id = 'total-' + o.id
    confirmar.setAttribute('aria-describedby', total.id)
    atualizar()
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
  const situacao = el('situacao')
  situacao.replaceChildren()
  for (const [nome, valor] of [['Relógio', 'Dia ' + dia + ' · ' + hora], ['Fôlego', f.atual + '/' + f.maximo],
    ['Hospedagem', c.hospedagem ? 'Diária disponível' : 'Sem diária']]) {
    const item = criar('li', '')
    item.append(criar('span', nome), criar('b', valor))
    situacao.append(item)
  }
  const slots = { arma: 'Arma', armadura: 'Armadura', escudo: 'Escudo' }
  const itens = el('inventario')
  itens.replaceChildren()
  const inventario = c.personagem.inventario
  el('resumo-bolsa').textContent = 'Inventário e equipamentos (' + inventario.length + ')'
  for (const item of inventario) {
    const linha = criar('li', '', 'item')
    const nome = criar('span', item.nome, 'nome')
    nome.append(criar('b', ' × ' + item.quantidade))
    linha.append(nome)
    if (item.equipado) linha.append(etiqueta('Em uso · ' + (slots[item.equipado] ?? item.equipado), 'uso'))
    if (item.usar) {
      const b = botao(linha, 'Usar', 'coracao', () => agir({ tipo: 'usar', item: item.id }))
      b.dataset.chave = 'Usar ' + item.nome
      b.setAttribute('aria-label', b.dataset.chave)
    }
    itens.append(linha)
  }
}

function missoes(c, agir) {
  const painel = el('missoes')
  painel.hidden = !c.missoes.length
  painel.replaceChildren()
  const fases = { oferecida: 'Oferta', ativa: 'Ativa', pronta: 'Pronta para entrega', concluida: 'Concluída' }
  for (const m of c.missoes) {
    painel.append(criar('small', 'Missão · ' + (fases[m.fase] ?? m.fase) + ' · ' + moedas(m.recompensa)),
      criar('strong', m.nome), criar('p', m.pedido))
    if (m.fase === 'ativa' && !c.combate) {
      painel.append(criar('p', m.objetivoCumprido ? 'Volte a Bram.' : 'Encontro pendente.', 'objetivo'))
    }
    if (m.fase === 'pronta' && !m.entregar) painel.append(criar('p', 'Volte a Bram na Estalagem Azul.', 'objetivo'))
    if (m.aceitar || m.entregar) {
      const escolher = () => agir({ tipo: m.aceitar ? 'aceitar' : 'entregar', missao: m.id })
      botao(painel, m.aceitar ? 'Aceitar missão' : 'Entregar missão', 'livro', escolher).className = 'ouro'
    }
  }
}

// Natureza do registro pelo resultado publicado e pelo teste, sem eventos nem inferência. Em `acoes.resposta`,
// só um teste malsucedido produz falha com efeito; qualquer outra falha é uma resposta sem eventos.
const naturezas = {
  proposta: 'Proposta · aguarda sua confirmação', execucao: 'Executada pela mesa', recusa: 'Recusada · nada mudou',
  pergunta: 'Não executada · a mesa pergunta', resposta: 'Resposta · sem efeito no jogo'
}
function natureza(resultado, teste) {
  if (resultado === 'confirmacao') return 'proposta'
  if (['sucesso', 'pendencia'].includes(resultado)) return 'execucao'
  if (resultado === 'falha' && teste?.sucesso === false) return 'execucao'
  if (['falha', 'naoSuportada'].includes(resultado)) return 'recusa'
  if (resultado === 'esclarecimento') return 'pergunta'
  return ['informacao', 'interacao'].includes(resultado) ? 'resposta' : null
}

function registro({ pedido, texto, teste, etapas: passos, resultado, entendidoAlpha }) {
  const artigo = document.createElement('article')
  const fala = criar('div', '', 'fala')
  fala.append(criar('small', 'Lia'), criar('p', pedido))
  const resposta = criar('div', '', 'resposta')
  const tipo = natureza(resultado, teste)
  if (tipo) {
    artigo.dataset.natureza = tipo
    resposta.append(criar('small', naturezas[tipo], 'natureza'))
  }
  const selos = criar('div', '', 'selos')
  if (resultado) {
    const selo = criar('span', rotulos[resultado] ?? resultado, 'selo')
    selo.dataset.resultado = resultado
    selos.append(selo)
  }
  if (teste) {
    const conta = 'Teste: ' + teste.face + ' + ' + teste.bonus + ' = ' + teste.total
    const selo = criar('span', conta + ' · ' + (teste.sucesso ? 'Sucesso' : 'Falha'), 'selo teste')
    selo.dataset.resultado = teste.sucesso ? 'sucesso' : 'falha'
    selos.append(selo)
  }
  if (selos.childElementCount) resposta.append(selos)
  if (passos?.length > 1) {
    const lista = criar('ol', '', 'etapas')
    lista.setAttribute('aria-label', 'Etapas do pedido')
    for (const [i, { tipo, resultado: r }] of passos.entries()) {
      // O teste publicado é o da última etapa que rolou; só ela pode ser uma falha executada.
      const n = natureza(r, i === passos.length - 1 && teste)
      const item = criar('li', (etapas[tipo] ?? tipo) + ': ' + (rotulos[r] ?? r) + (n ? ' · ' + rotulo(n) : ''))
      item.dataset.resultado = r
      if (n) item.dataset.natureza = n
      lista.append(item)
    }
    resposta.append(lista)
  }
  resposta.append(criar('p', texto, 'texto'))
  // ALPHA.A3. Montada pelo servidor quando a mesa respondeu sem cartão.
  if (entendidoAlpha) resposta.append(criar('p', entendidoAlpha, 'entendido'))
  artigo.append(fala, resposta)
  return artigo
}

function rotulo(n) {
  return { proposta: 'proposta', execucao: 'executada', recusa: 'recusada', pergunta: 'não executada',
    resposta: 'sem efeito' }[n]
}

// Proposta da revisão exibida, com tudo o que o aceite executa. O botão devolve o ID dela e dispensa o intérprete.
function proposta({ id: campanha, proposta: { id, etapas: passos, total } }) {
  const caixa = criar('div', '', 'proposta')
  caixa.setAttribute('role', 'group')
  caixa.setAttribute('aria-label', 'Proposta aguardando confirmação')
  const lista = document.createElement('ol')
  lista.append(...passos.map(texto => criar('li', texto)))
  caixa.append(lista)
  const confirmar = evento => {
    if (evento.detail < 2) enviar(api + '/' + campanha + '/acao', { tipo: 'confirmar', proposta: id })
  }
  const b = botao(caixa, 'Confirmar', 'moeda', confirmar, moedas(total))
  b.className = 'ouro'
  caixa.append(descrever(b, 'Qualquer outra ação descarta a proposta.'))
  return caixa
}

function distanciaDoFim(chat) {
  return chat.scrollHeight - chat.scrollTop - chat.clientHeight
}

function suavidade(suave) {
  return suave && !movimentoReduzido.matches ? 'smooth' : 'auto'
}

// Salto explícito: vai ao fim do diário, inclusive dentro de uma resposta longa.
function irAoFim(chat) {
  chat.scrollTo({ top: chat.scrollHeight - chat.clientHeight, behavior: suavidade(true) })
}

// Nova resposta: mostra a mais recente desde o início, mesmo quando é maior que a área visível.
function acompanhar(chat, suave) {
  const ultimo = chat.lastElementChild
  const fim = chat.scrollHeight - chat.clientHeight
  const inicio = (globalThis.alpha && ultimo?.querySelector('.resposta')) || ultimo
  const topo = ultimo && ultimo.offsetHeight > chat.clientHeight ? Math.min(inicio.offsetTop - 8, fim) : fim
  chat.scrollTo({ top: topo, behavior: suavidade(suave) })
}

function diario(c, nova, interacao) {
  const chat = el('chat')
  const seguir = nova || interacao || distanciaDoFim(chat) < 60
  const posicao = chat.scrollTop
  chat.replaceChildren()
  if (!c.chat.length) {
    chat.append(criar('small', 'Início da jornada'),
      criar('p', 'Escolha uma interação para começar a jornada de Lia.', 'texto'))
  }
  for (const entrada of c.chat) chat.append(registro(entrada))
  if (c.proposta) chat.lastElementChild.querySelector('.resposta').append(proposta(c))
  // As marcações e a faixa Alpha mudam a altura útil. Meça só após montar o painel.
  globalThis.alpha?.mostrar(c)
  if (seguir) acompanhar(chat, !nova)
  else chat.scrollTop = posicao
  marcarFim()
  const ultima = c.chat.at(-1)
  if (interacao && ultima) el('anuncio').textContent = (rotulos[ultima.resultado] ?? 'Resposta') + '. ' + ultima.texto
}

function marcarFim() {
  el('fim').hidden = distanciaDoFim(el('chat')) < 60
}

function tela(jogando) {
  desatualizar(false)
  document.body.classList.toggle('em-jogo', jogando)
  for (const id of ['jogo', 'ficha', 'campanhas']) el(id).hidden = !jogando
  el('criar').hidden = jogando
  el('salvas').hidden = true
}

function mostrar(c, interacao) {
  const nova = exibida !== c.id
  atual = c
  exibida = c.id
  tela(true)
  history.replaceState(null, '', '#' + c.id)
  el('paisagem').dataset.local = c.personagem.local
  el('legenda').textContent = 'A vigília da Estalagem Azul'
  el('titulo').textContent = c.local.nome
  el('descricao').textContent = c.local.descricao
  const { atuais, maximo } = c.personagem.pv
  el('pv').textContent = atuais + '/' + maximo
  el('medidor').style.width = Math.max(0, Math.min(100, atuais / maximo * 100)) + '%'
  el('ficha').dataset.ferida = atuais * 3 <= maximo
  el('saldo').textContent = moedas(c.personagem.moedas)
  el('desfazer').disabled = !c.podeDesfazer
  comandos(c)
  diario(c, nova, interacao)
  contar()
}

function retomar(id) {
  carregar(async () => mostrar(await requisitar(api + '/' + id), false),
    { progresso: 'Carregando a campanha…', repetir: () => retomar(id) })
}

function menu() {
  carregar(async () => {
    const { campanhas, perfis } = await requisitar(api)
    el('texto').value = ''
    contar()
    el('anuncio').textContent = ''
    atual = null
    exibida = null
    tentativa = null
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
    globalThis.alpha?.menu(perfis)
  }, { progresso: 'Carregando campanhas…', repetir: menu })
}

// O servidor aceita até 500 unidades UTF-16 (String.length), a mesma contagem do maxlength do campo.
const limiteTexto = 500
function contar() {
  const n = el('texto').value.length
  const contador = el('contador')
  const restam = limiteTexto - n
  contador.textContent = n + '/' + limiteTexto + ' caracteres' +
    (restam === 0 ? ' · limite atingido' : restam <= 50 ? ' · restam ' + restam : '')
  contador.dataset.alerta = restam <= 50
  if (restam === 0 && contador.dataset.avisado !== 'true') el('anuncio').textContent = 'Limite de caracteres atingido.'
  contador.dataset.avisado = restam === 0
}

el('texto').oninput = contar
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
el('chat').onscroll = marcarFim
el('fim').onclick = () => {
  irAoFim(el('chat'))
  el('chat').focus({ preventScroll: true })
}
if (/^#[a-f0-9]{64}$/.test(location.hash)) retomar(location.hash.slice(1))
else menu()
