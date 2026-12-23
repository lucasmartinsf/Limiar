'use strict'

// Caminho protegido do texto livre no jogo (NÚCLEO.05.R3.A). O intérprete pede; só um aceite da proposta exibida
// cobra. intencoes.js é o resolvedor histórico da avaliação R2 e aqui só responde a perguntas e gestos sem efeito.
const acoes = require('./acoes')
const intencoes = require('./intencoes')
const { aplicarConjunto } = require('./eventos')
const { traduzir, listar } = require('./etapas')
const { exigir } = require('./integridade')
const ref = require('./referencias')

const semEfeito = p => ['informar', 'interagir', 'esclarecer', 'naoSuportada'].includes(p.tipo)
const comercial = p => ['comprar', 'subornar', 'confirmar'].includes(p.tipo)
const vencida = 'A proposta não vale mais. Nada foi cobrado.'

const moedas = n => n + (n === 1 ? ' moeda' : ' moedas')
const maiuscula = texto => texto[0].toUpperCase() + texto.slice(1)
const minuscula = texto => texto[0].toLowerCase() + texto.slice(1)
const simples = (resultado, texto) => ({ eventos: [], rolagens: 0, resultado, texto })
const recusar = texto => simples('falha', texto + ' Nada foi cobrado.')
const etapa = (tipo, r) => ({ tipo, resultado: r.resultado, eventos: r.eventos.length, rolagens: r.rolagens })

// Lista fechada, comparada com a frase inteira. Interrogação ou palavra a mais reprova; nada aqui interpreta.
const aceites = ['sim', 'claro', 'claro que sim', 'confirmo', 'confirmado', 'aceito', 'fechado', 'sim confirmo',
  'sim aceito', 'confirmo a compra', 'confirmo o pedido', 'confirmo o pagamento']

function aceiteTextual(texto) {
  const frase = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[.,!]/g, ' ')
  return aceites.includes(frase.trim().replace(/\s+/g, ' '))
}

function motor(a, e, rolar, comando) {
  let rolagens = 0
  const { eventos, interacao: { resultado, texto, teste } } = acoes.resolver(a, e, pedido => {
    rolagens++
    return rolar(pedido)
  }, comando)
  return { eventos, rolagens, resultado, texto, teste }
}

// Um trabalho já pago responde pelo pagamento, sem repetir o pedido como se estivesse em aberto.
function trabalhos(a, e, sobre) {
  const conhecidos = Object.entries(a.missoes).filter(([id, m]) => e.missoes[id] !== m.oferta.de)
  const foco = conhecidos.filter(([id]) => id === sobre)
  const lista = foco.length ? foco : conhecidos
  if (!lista.some(([id, m]) => e.missoes[id] === m.recompensa.para)) return null
  return lista.map(([id, m]) => {
    const paga = e.missoes[id] === m.recompensa.para
    const npc = a.npcs.find(n => n.id === m.npc).nome
    return m.nome + (paga ? ' · concluída. ' + npc + ' já pagou ' + moedas(m.recompensa.moedas) + '.'
      : ' · ' + e.missoes[id] + '. ' + m.pedido)
  }).join('\n')
}

// O que Lia vê na cena e que uma pergunta pode listar.
const saidas = (a, e) => acoes.caminhos(a, e).map(s => s.nome + (s.bloqueio ? ' (bloqueada)' : ''))
const vendas = r => r.ofertas.filter(o => o.disponivel).map(o => o.nome + ' por ' + moedas(o.preco))
const dePe = r => r.inimigos.filter(i => i.vivo).map(i => i.nome)

function termosVencidos({ cobrancas, etapas, depois, total }) {
  const soma = cobrancas.length > 1 ? ', total de ' + moedas(total) : ''
  return 'A proposta era: ' + etapas.slice(0, cobrancas.length).join(' e ') + soma + '.' +
    (depois ? ' Depois: ' + minuscula(etapas.at(-1)) + '.' : '') +
    ' Ela não vale mais. Nada foi cobrado. Para ter esses termos, peça de novo.'
}

// Sem candidato reconhecido, completa a pergunta com o estado visível. `inicio` só existe na primeira etapa do
// pedido e traz a proposta que ele acabou de encerrar. Depois de outra etapa, os termos e os avisos não valeriam.
function esclarecer(a, e, { opcoes }, inicio) {
  const r = ref.conhecidas(a, e)
  const pergunta = intencoes.perguntar(a, e, opcoes, r)
  if (e.pendencia || ref.todas(r).some(x => opcoes.includes(x.id))) {
    return { ...simples('esclarecimento', pergunta), ...alvoUnico(r, opcoes) }
  }
  // A proposta que este pedido encerrou pede um novo pedido; não deixa outra etapa à espera de um "Sim".
  if (inicio?.aberta) return { ...simples('esclarecimento', termosVencidos(inicio.aberta)), aberta: true }
  const visivel = { 'De pé': dePe(r), 'À venda aqui': vendas(r), 'Saídas': saidas(a, e) }
  const linhas = Object.entries(visivel).filter(([, nomes]) => nomes.length)
    .map(([rotulo, nomes]) => rotulo + ': ' + nomes.join(', ') + '.')
  if (inicio && e.combate) linhas.push('Nenhuma ação foi gasta.')
  if (inicio && visivel['À venda aqui'].length) linhas.push('Nada foi cobrado.')
  return { ...simples('esclarecimento', [pergunta, ...linhas].join(' ')), aberta: true }
}

// ALPHA.A2. "Você quer ir para X?" e "Você quer X por N moedas?" perguntam sim ou não sobre uma única etapa.
// Qualquer outra pergunta tem várias respostas possíveis e não deixa pendência.
function alvoUnico(r, opcoes) {
  const [id] = opcoes
  if (opcoes.length === 1 && r.lugares.some(l => l.id === id)) return { sim: { tipo: 'mover', destino: id } }
  if (opcoes.length === 1 && r.ofertas.some(o => o.id === id)) {
    return { sim: { tipo: 'comprar', oferta: id, referencia: null, quantidade: 1 } }
  }
  return { aberta: true }
}

function consultar(a, e, passo, pedido, inicio = null) {
  if (passo.tipo === 'esclarecer') return esclarecer(a, e, passo, inicio)
  if (passo.desconhecido) {
    const colecao = { caminho: 'lugares', ofertas: 'ofertas' }[passo.assunto]
    if (colecao) return simples('informacao', naoReconhecido(a, e, ref.conhecidas(a, e), colecao).texto)
    if (['identidade', 'outro'].includes(passo.assunto)) {
      return simples('informacao', 'Não há informação disponível sobre isso.')
    }
  }
  const trabalho = ['missao', 'trabalho'].includes(passo.assunto) && trabalhos(a, e, passo.sobre)
  if (trabalho) return simples('informacao', trabalho)
  const { interacao } = intencoes.resolver(a, e, null, { passos: [passo], excedente: false }, pedido)
  return simples(interacao.resultado, interacao.texto)
}

const posse = r => r.itens.filter(i => i.quantidade).map(i => i.nome)

// Diz o que não foi reconhecido e o que está visível. Um lugar oculto recebe a mesma resposta de um inexistente.
function naoReconhecido(a, e, r, colecao) {
  const [inicio, opcoes, vazio, fim = ''] = {
    lugares: ['Não reconheci esse lugar. Saídas visíveis: ', saidas(a, e), 'Sem saída disponível agora.'],
    npcs: ['Não reconheci essa pessoa. Aqui está: ', r.npcs.filter(n => n.presente).map(n => n.nome),
      'Não há ninguém aqui.'],
    inimigos: ['Não reconheci esse adversário. De pé: ', dePe(r), 'Não há combate em andamento.',
      ' Nenhuma ação foi gasta.'],
    itens: ['Não reconheci esse item. Você tem: ', posse(r), 'Você não tem itens.', ' Nada foi usado.'],
    ofertas: ['Não reconheci essa oferta. Aqui há: ', vendas(r), 'Não há ofertas aqui.', ' Nada foi cobrado.'],
    missoes: ['Não reconheci esse trabalho. Você conhece: ', r.missoes.map(m => m.nome),
      'Você precisa conversar com quem oferece o trabalho.']
  }[colecao]
  return opcoes.length ? simples('esclarecimento', inicio + opcoes.join(', ') + '.' + fim)
    : simples('falha', vazio + fim)
}

// Proteção parcial contra alvo escolhido pelo intérprete: a frase precisa ter uma palavra inteira que distinga o
// alvo dos demais. Não entende sinônimo, plural, negação nem intenção, e não deve crescer para tentar.
function citado(pedido, id, lista) {
  const comuns = new Set(lista.filter(x => x.id !== id).flatMap(x => x.palavras))
  const frase = new Set(ref.palavras(pedido))
  return lista.find(x => x.id === id).palavras.some(p => !comuns.has(p) && frase.has(p))
}

// ALPHA.A1: pessoa citada não é lugar. Se o pedido é só o deslocamento e a frase cita alguém sem citar o destino,
// a saída escolhida pelo intérprete ou completada pela referência implícita não vale. Com a pessoa ali, Lia fica.
// Longe, só vale ir até onde Lia a viu. Com outra etapa no pedido ("Saio e falo com Bram") a citação pode ser dela,
// e nada muda. Compara palavras inteiras, como citado(), e tem as mesmas limitações.
// ALPHA.A6: a frase não distingue "Vou até Bram" de "Me despeço de Bram e saio". Com a pessoa ali, quem joga decide:
// se o intérprete deu um lugar que é saída visível, vale o deslocamento com aviso, mas só quando quem chama mostra
// o cartão antes (`cartao`); sem alvo e com uma única saída, Lia fica e a resposta traz a etapa para a pergunta.
function procurar(a, e, passo, pedido, cartao = false) {
  if (passo.tipo !== 'mover' || !pedido || passo.ressalva || e.pendencia || e.combate) return null
  const frase = new Set(ref.palavras(pedido))
  const lugares = new Set(a.locais.flatMap(l => ref.palavras(l.id + ' ' + l.nome)))
  const pessoa = a.npcs.find(n => ref.palavras([n.id, n.nome, n.papel].join(' '))
    .some(p => !lugares.has(p) && frase.has(p)))
  if (!pessoa) return null
  const r = ref.conhecidas(a, e)
  const { id } = ref.resolverReferencia(a, e, passo, r)
  if (r.lugares.some(l => l.id === id) && citado(pedido, id, r.lugares)) return null
  const conhecida = r.npcs.find(n => n.id === pessoa.id)
  const visiveis = saidas(a, e)
  // `pessoa` é o nome que Lia conhece, para a linha de leitura da ALPHA.A3. O texto da resposta não muda.
  const ficar = texto => ({ pessoa: conhecida.nome, resposta: simples('esclarecimento', texto +
    ' Diga para onde quer ir. ' +
    (visiveis.length ? 'Saídas visíveis: ' + visiveis.join(', ') + '.' : 'Sem saída disponível agora.')) })
  if (!conhecida) return { resposta: naoReconhecido(a, e, r, 'lugares') }
  if (conhecida.presente) {
    // Vale o alvo que o intérprete mandou, como ID ou como texto, antes de a referência implícita completar o destino.
    const semAlvo = !passo.destino && !passo.referencia
    const saidasVisiveis = r.lugares.filter(l => l.saida)
    if (cartao && !semAlvo && saidasVisiveis.some(l => l.id === id)) {
      const aviso = 'Você citou ' + conhecida.nome + ', que está aqui. Se confirmar, Lia sai daqui.'
      return { comando: { tipo: 'mover', destino: id }, aviso }
    }
    const fica = ficar(conhecida.nome + ' está aqui. Você não saiu do lugar.')
    if (semAlvo && saidasVisiveis.length === 1) {
      Object.assign(fica.resposta, { sim: { tipo: 'mover', destino: saidasVisiveis[0].id }, perguntar: true })
    }
    return fica
  }
  const local = e.npcs.find(n => n.id === pessoa.id).local
  const ali = r.lugares.find(l => l.id === local && l.saida)
  // O intérprete pode ter dado a própria pessoa como alvo. Outro lugar, conhecido ou não, pede esclarecimento.
  const pessoaComoAlvo = !passo.referencia || ref.corresponder([conhecida], passo.referencia).length
  if (ali && (id ? id === local : pessoaComoAlvo)) return { comando: { tipo: 'mover', destino: local } }
  return ficar(conhecida.nome + ' não está aqui.')
}

// Comando com a entidade resolvida ou a resposta que o substitui. Com `pedido`, gastar item ou turno exige citação.
function preparar(a, e, passo, pedido) {
  const { tipo } = passo
  const colecao = ref.campos[tipo]?.[1]
  // Com teste pendente ou em combate, o motor recusa a exploração sem olhar a entidade.
  if (!colecao || e.pendencia || (e.combate && colecao !== 'inimigos')) return { comando: { tipo } }
  const r = ref.conhecidas(a, e)
  const { campo, id, ambiguos } = ref.resolverReferencia(a, e, passo, r)
  const perguntar = ids => ({
    resposta: { ...simples('esclarecimento', intencoes.perguntar(a, e, ids, r)), aberta: true }
  })
  if (ambiguos) return perguntar(ambiguos)
  if (!id) return { resposta: naoReconhecido(a, e, r, colecao) }
  // O ID valia na cena em que o intérprete respondeu. Uma etapa anterior pode ter gasto o item ou saído da loja.
  if (tipo === 'usar' && !r.itens.some(i => i.id === id)) {
    return { resposta: simples('falha', 'Você não tem esse item. Nada foi usado.') }
  }
  const vivos = r.inimigos.filter(i => i.vivo)
  if (pedido && vivos.length > 1 && vivos.some(i => i.id === id) && !citado(pedido, id, vivos)) {
    return perguntar(vivos.map(i => i.id))
  }
  if (pedido && tipo === 'usar' && !citado(pedido, id, r.itens)) {
    const texto = 'Qual item você quer usar? Você tem: ' + posse(r).join(', ') + '. Nada foi usado.'
    return { resposta: { ...simples('esclarecimento', texto), aberta: true } }
  }
  return { comando: { tipo, [campo]: id } }
}

function nomear(a, e, passo) {
  if (passo.desconhecido) return 'uma etapa do pedido'
  const campo = ref.campos[passo.tipo]?.[0]
  return campo && !passo[campo] && !passo.referencia ? 'a etapa seguinte' : intencoes.rotulo(a, e, passo)
}

// Cobra todos os comandos ou nenhum. Proposta e aceite fazem esta mesma conta; a proposta só descarta os eventos.
function cobrar(a, e, cobrancas) {
  const eventos = []
  const textos = []
  for (const comando of cobrancas) {
    const r = acoes.resolver(a, e, null, comando)
    if (r.interacao.resultado !== 'sucesso') return { recusa: r.interacao.texto }
    eventos.push(...r.eventos)
    textos.push(r.interacao.texto)
    e = aplicarConjunto(a, e, r.eventos)
  }
  const total = eventos.reduce((n, x) => x.tipo === 'moedas' ? n - x.delta : n, 0)
  return { eventos, total, estado: e, texto: textos.join(' ') }
}

// Um termo da proposta: comando do motor, preço e texto exibido. Ou a recusa, se já não puder ser oferecido.
function orcar(a, e, passo) {
  if (passo.tipo === 'subornar') {
    const total = acoes.opcoes(a, e).suborno
    if (total === null) return { recusa: recusar(motor(a, e, null, { tipo: 'subornar' }).texto) }
    const { nome } = a.npcs.find(n => n.id === a.entrada.npc)
    const texto = 'oferecer ' + moedas(total) + ' a ' + nome + ' pela passagem'
    return { comando: { tipo: 'subornar' }, total, texto }
  }
  const { resposta, comando } = preparar(a, e, passo)
  if (resposta) return { recusa: resposta }
  const { quantidade } = passo
  Object.assign(comando, { quantidade })
  const o = acoes.ofertas(a, e).find(x => x.id === comando.oferta)
  if (!o || !Number.isSafeInteger(quantidade) || quantidade > (o.limite ?? Infinity)) {
    return { recusa: recusar(motor(a, e, null, comando).texto) }
  }
  const total = o.preco * quantidade
  return { comando, total, texto: ref.nomeOferta(a, o) + ' × ' + quantidade + ' por ' + moedas(total) }
}

class PedeDado extends Error {}

// Etapa posterior, resolvida no estado que o pagamento deixará. Fica de fora se não puder ser exibida ou se o motor
// já a recusa. Se ela pede dado, é possível: o resultado só existe depois do aceite.
function guardar(a, e, passo, pedido) {
  if (passo.ressalva) return { motivo: 'Ela veio com uma condição. Peça depois de confirmar.' }
  const { comando, resposta } = preparar(a, e, passo, pedido)
  // Aqui a posse já conta a compra que ainda não foi paga, então o motivo não pode listá-la.
  if (resposta) return { motivo: passo.tipo === 'usar' ? 'O pedido não deixa claro qual item usar.' : resposta.texto }
  try {
    const { interacao } = acoes.resolver(a, e, () => { throw new PedeDado() }, comando)
    if (interacao.resultado === 'falha') return { motivo: interacao.texto }
  } catch (erro) {
    if (!(erro instanceof PedeDado)) throw erro
  }
  return { comando, texto: intencoes.rotulo(a, e, comando) }
}

const iguais = (x, y) => JSON.stringify(x) === JSON.stringify(y)

// Reúne as compras ou o suborno do pedido e, no máximo, uma etapa posterior. `confirmar` vindo do intérprete só traz
// de volta a proposta em aberto: repetir uma oferta que já está nela é reafirmar, não comprar mais uma.
function propor(a, e, passos, pedido, aberta) {
  const base = passos.some(p => p.tipo === 'confirmar') ? aberta : null
  const pedidos = passos.filter(p => p.tipo === 'subornar' ||
    (p.tipo === 'comprar' && (!base || p.oferta || p.referencia)))
  if (!base && !pedidos.length) {
    return simples('esclarecimento', 'Não há proposta em aberto. Nada foi cobrado. Peça de novo o que deseja.')
  }
  const novos = pedidos.map(p => orcar(a, e, p))
  const i = novos.findIndex(t => t.recusa)
  if (i >= 0) {
    const { recusa } = novos[i]
    return novos.length > 1 ? { ...recusa, texto: maiuscula(nomear(a, e, pedidos[i])) + ': ' + recusa.texto } : recusa
  }
  const repetida = c => novos.some(t => t.comando.tipo === c.tipo && t.comando.oferta === c.oferta)
  const termos = [...(base?.cobrancas ?? []).filter(c => !repetida(c)).map(c => orcar(a, e, c)), ...novos]
  if (termos.some(t => t.recusa)) return simples('esclarecimento', vencida)
  const total = termos.reduce((n, t) => n + t.total, 0)
  const saldo = e.personagem.dinheiro.moedas
  if (total > saldo) return recusar('Saldo insuficiente: custa ' + moedas(total) + ' e você tem ' + moedas(saldo) + '.')
  const cobrancas = termos.map(t => t.comando)
  const conta = cobrar(a, e, cobrancas)
  // Cada termo vale sozinho; juntos, não. Exemplo: duas diárias ou dois subornos no mesmo pedido.
  if (conta.recusa) return recusar('Esses pagamentos não podem ser feitos juntos.')
  exigir(conta.total === total, 'A proposta diverge da cobrança')

  const linhas = []
  let depois = null
  const incluir = (passo, frase) => {
    // Reafirmar a etapa que a proposta já exibe não exige citá-la outra vez.
    if (!passo) return
    const exibida = depois && !passo.ressalva && preparar(a, conta.estado, passo).comando
    if (exibida && iguais(exibida, depois.comando)) return
    const nova = guardar(a, conta.estado, passo, frase)
    if (nova.comando && !depois) depois = nova
    else {
      const motivo = nova.motivo ?? 'Peça depois de confirmar.'
      linhas.push('Não incluído: ' + nomear(a, conta.estado, passo) + '. ' + motivo)
    }
  }
  incluir(base?.depois)
  incluir(passos.find(p => !comercial(p) && !semEfeito(p)), pedido)
  if (passos.some(p => comercial(p) && p.ressalva)) linhas.push('A proposta vale só pelos termos escritos aqui.')
  const devido = novos.reduce((n, t) => n + t.total, 0)
  const declarado = pedidos.reduce((n, p) => n + (p.total ?? NaN), 0)
  if (declarado >= 0 && declarado !== devido) linhas.push('O preço é ' + moedas(devido) + ', não ' + declarado + '.')
  const resumo = maiuscula(termos.map(t => t.texto).join(' e ')) +
    (termos.length > 1 ? ', total de ' + moedas(total) : '') + '.' + (depois ? ' Depois: ' + depois.texto + '.' : '')
  linhas.push(resumo + ' Confirma? Nada foi cobrado.')
  return {
    ...simples('confirmacao', linhas.join('\n')),
    termos: cobrancas.flatMap(({ oferta, quantidade }, n) =>
      oferta ? { oferta, quantidade, total: termos[n].total } : []),
    // Um texto exibido para cada comando guardado, na mesma ordem. O aceite executa esta lista e nada mais.
    proposta: {
      cobrancas, depois: depois?.comando ?? null, total,
      etapas: [...termos, ...(depois ? [depois] : [])].map(t => maiuscula(t.texto))
    }
  }
}

function continuar(tipo, resultado, e) {
  return ['sucesso', 'interacao', 'informacao'].includes(resultado) && !e.pendencia &&
    !['atacar', 'passar', 'rolar', 'cancelar'].includes(tipo)
}

// Uma condição não autoriza a ação. Como o servidor não sabe conferi-la, devolve a decisão a quem joga. A frase final
// depende de haver pergunta registrada e entra em resolver, depois de perguntaPendente (ALPHA.A6).
function condicionada(a, e, passo) {
  const { ressalva, ...sim } = passo
  return { ...simples('esclarecimento', maiuscula(nomear(a, e, passo)) +
    ': o pedido depende de uma condição que não posso conferir. Essa etapa não foi executada.'),
  sim, condicao: true }
}

// ALPHA.A2. A etapa que um "Sim" executaria, já com a entidade resolvida, ou null se ela não puder acontecer agora.
// Uma etapa comercial só pode virar a proposta comercial, que pede o próprio aceite (R3A-001).
function possivel(a, e, passo, pedido) {
  if (['confirmar', 'rolar', 'cancelar'].includes(passo.tipo) || semEfeito(passo)) return null
  if (comercial(passo)) {
    const t = orcar(a, e, passo)
    return t.recusa || t.total > e.personagem.dinheiro.moedas ? null : { ...t.comando }
  }
  return guardar(a, e, passo, pedido).comando ?? null
}

// Só há pendência quando a resposta termina numa pergunta de sim ou não que cita uma única etapa possível.
// "Não executado: X." sozinho não pergunta nada; por isso o motor acrescenta "Quer X?" quando sobra uma etapa.
function perguntaPendente(a, e, { candidatas, aberta }, interacao, pedido, linhas) {
  if (aberta || candidatas.length !== 1 || interacao.resultado !== 'esclarecimento' || interacao.proposta) return
  if (e.pendencia || e.combate) return
  const [{ passo, perguntar }] = candidatas
  const etapa = possivel(a, e, passo, pedido)
  if (!etapa) return
  if (perguntar) linhas.push('Quer ' + intencoes.rotulo(a, e, etapa) + '?')
  interacao.pergunta = { etapa }
}

// Proposta validada do intérprete, nos contratos R2 ou R3. `aberta` é a proposta comercial exibida na revisão atual.
// `sozinha` diz se o pedido tinha só esta etapa; a revisão do Alpha entrega uma etapa de cada vez.
// `cartao` diz que quem chama mostra esta etapa num cartão antes de executá-la; a rota de texto do núcleo não mostra.
// `seguinte` é a etapa que a revisão do Alpha só apresentará depois desta; se esta parar, ela também não acontece.
function resolver(a, e, rolar, proposta, pedido, aberta = null) {
  const pedidas = listar(proposta)
  const sozinha = proposta.sozinha ?? (pedidas.length === 1 && !proposta.excedente)
  const eventos = []
  const etapas = []
  const linhas = []
  const interacao = { pedido, etapas }
  const pendencia = { candidatas: [], aberta: Boolean(proposta.excedente) }
  let condicao = null
  const naoExecutado = (lista, depois = proposta.seguinte ? [traduzir(a, e, proposta.seguinte)] : []) => {
    lista = [...lista, ...depois]
    if (lista.length) linhas.push('Não executado: ' + lista.map(p => nomear(a, e, p)).join('; ') + '.')
    if (lista.length === 1) pendencia.candidatas.push({ passo: lista[0], perguntar: true })
    if (lista.length > 1) pendencia.aberta = true
  }
  for (const i of pedidas.keys()) {
    const passos = pedidas.slice(i).map(p => traduzir(a, e, p))
    const [passo] = passos
    if (comercial(passo)) {
      // Encerra o pedido: perguntas são respondidas agora e a etapa posterior entra na proposta ou fica de fora.
      pendencia.aberta = true
      const r = propor(a, e, passos, pedido, aberta)
      for (const p of passos.filter(p => comercial(p) || semEfeito(p))) {
        const resposta = comercial(p) ? r : consultar(a, e, p, pedido)
        if (resposta !== r) linhas.push(resposta.texto)
        etapas.push(etapa(p.tipo, resposta))
      }
      linhas.push(r.texto)
      if (!r.proposta) naoExecutado(passos.filter(p => !comercial(p) && !semEfeito(p)))
      if (r.proposta) interacao.proposta = r.proposta
      if (r.termos?.length) interacao.termos = r.termos
      interacao.resultado = r.resultado
      break
    }
    const { comando, resposta } = semEfeito(passo) ? { resposta: consultar(a, e, passo, pedido, i ? null : { aberta }) }
      : passo.ressalva ? { resposta: condicionada(a, e, passo) }
        : (sozinha && procurar(a, e, passo, pedido, proposta.cartao)) || preparar(a, e, passo, pedido)
    const r = resposta ?? motor(a, e, rolar, comando)
    if (r.aberta) pendencia.aberta = true
    if (r.sim) pendencia.candidatas.push({ passo: r.sim, perguntar: r.perguntar })
    if (r.condicao) condicao = linhas.length
    etapas.push(etapa(passo.tipo, r))
    linhas.push(r.texto)
    eventos.push(...r.eventos)
    interacao.resultado = r.resultado
    if (r.teste) interacao.teste = r.teste
    if (r.eventos.length) e = aplicarConjunto(a, e, r.eventos)
    if (continuar(passo.tipo, r.resultado, e)) continue
    naoExecutado(passos.slice(1))
    break
  }
  if (proposta.excedente) {
    linhas.push('O pedido tinha mais de duas etapas. As demais não foram executadas; peça-as ' +
      (interacao.proposta ? 'depois de confirmar.' : 'em seguida.'))
  }
  perguntaPendente(a, e, pendencia, interacao, pedido, linhas)
  // ALPHA.A6: a resposta de condição só pergunta sim ou não se houver etapa registrada para o "Sim".
  if (condicao !== null) {
    linhas[condicao] += interacao.pergunta ? ' Quer fazer assim mesmo?' : ' Se quiser, peça sem a condição.'
  }
  interacao.texto = linhas.join('\n')
  exigir(!eventos.some(x => x.tipo === 'moedas' && x.delta < 0), 'Cobrança sem aceite')
  return { eventos, interacao }
}

// Só o servidor chega aqui, pelo botão com o ID da proposta ou pela lista fechada, com a proposta da revisão atual.
// A conta é refeita e conferida. Se a etapa posterior falhar, o pagamento permanece e nada além dela é tentado.
function aceitar(a, e, rolar, aberta, pedido = 'Confirmar · ' + aberta.etapas.join(' · ')) {
  const conta = cobrar(a, e, aberta.cobrancas)
  const valida = !conta.recusa && conta.total === aberta.total
  const pago = valida ? { ...simples('sucesso', conta.texto), eventos: conta.eventos }
    : simples('esclarecimento', vencida)
  const eventos = [...pago.eventos]
  const interacao = { pedido, texto: pago.texto, resultado: pago.resultado, etapas: [etapa('confirmar', pago)] }
  if (valida && aberta.depois) {
    const r = motor(a, conta.estado, rolar, aberta.depois)
    eventos.push(...r.eventos)
    interacao.etapas.push(etapa(aberta.depois.tipo, r))
    interacao.resultado = r.resultado
    interacao.texto += '\n' + r.texto
    if (r.resultado === 'falha' && !r.eventos.length) interacao.texto += ' O pagamento foi mantido.'
    if (r.teste) interacao.teste = r.teste
  }
  return { eventos, interacao }
}

// ALPHA.A2. Um aceite da lista fechada responde à pergunta da revisão atual e executa só a etapa citada nela, como
// um pedido de uma etapa. A frase do aceite não cita nada; a citação exigida para gastar item já foi conferida na
// frase que levou à pergunta. Uma etapa comercial volta como proposta e não cobra.
function responder(a, e, rolar, pergunta, pedido) {
  const { eventos, interacao } = resolver(a, e, rolar, { passos: [pergunta.etapa], sozinha: true }, null)
  return { eventos, interacao: { ...interacao, pedido } }
}

module.exports = { resolver, aceitar, aceiteTextual, aceites, procurar, responder }
