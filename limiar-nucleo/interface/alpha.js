'use strict'

// Só o servidor experimental inclui este script. A tela comum continua a renderizar a cena e o diário.
globalThis.alpha = (() => {
  const faixa = document.createElement('section')
  faixa.id = 'alpha'
  faixa.setAttribute('aria-label', 'Sessão experimental')
  document.querySelector('main').prepend(faixa)
  const fimDiario = document.getElementById('fim')
  fimDiario.setAttribute('aria-label', fimDiario.textContent)
  fimDiario.textContent = 'Fim ↓'
  document.getElementById('desfazer').before(fimDiario)
  const caixa = document.createElement('dialog')
  caixa.id = 'revisar'
  caixa.setAttribute('aria-labelledby', 'etapa')
  caixa.oncancel = evento => evento.preventDefault()
  document.body.append(caixa)
  const escolha = document.createElement('select')
  escolha.setAttribute('aria-label', 'Configuração do intérprete')
  const consentimento = document.createElement('input')
  consentimento.type = 'checkbox'
  const usd = n => 'US$ ' + n.toLocaleString('pt-BR', { maximumFractionDigits: 6 })
  const perfil = o => [o.nome ? o.nome + ' (' + o.papel + ')' : o.model, o.contrato, o.raciocinio,
    o.saida + ' tokens'].filter(Boolean).join(' · ')
  const ms = n => n === null ? '—' : (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s'
  let detalhes = false
  let sessao = null

  // Pede confirmação no lugar do botão. O foco vai a Continuar; Esc também desiste.
  function confirmarParada(botaoParar, parar) {
    const grupo = criar('div', '', 'parada')
    grupo.setAttribute('role', 'group')
    grupo.setAttribute('aria-label', 'Confirmar parada da sessão')
    grupo.append(criar('span', 'Encerrar a sessão? Novos pedidos ficam bloqueados.'))
    const voltar = () => {
      grupo.replaceWith(botaoParar)
      botaoParar.focus()
    }
    const sim = botao(grupo, 'Confirmar parada', 'voltar', evento => {
      // Um duplo clique em Parar sessão não confirma sozinho.
      if (evento.detail > 1) return
      parar()
    })
    sim.className = 'perigo'
    const nao = botao(grupo, 'Continuar sessão', 'seta', voltar)
    grupo.onkeydown = evento => {
      if (evento.key !== 'Escape') return
      evento.stopPropagation()
      voltar()
    }
    botaoParar.replaceWith(grupo)
    nao.focus()
    return grupo
  }

  function botaoParada(pai, parar) {
    const b = botao(pai, 'Parar sessão', 'voltar', () => confirmarParada(b, parar))
    return b
  }

  // Diagnóstico copiável: lista fechada de métricas e códigos. Nada de chave, prompt, texto do jogador, resposta,
  // estado da campanha, IDs de sessão, operação ou proposta.
  const bloqueios = {
    'Sessão encerrada': 'SESSAO_ENCERRADA', 'Autorização ou tarifa inválida': 'AUTORIZACAO_INVALIDA',
    'Reserva sem recibo': 'RESERVA_SEM_RECIBO', 'Custo acima da reserva': 'CUSTO_ACIMA_DA_RESERVA',
    'Falhas operacionais seguidas': 'FALHAS_SEGUIDAS', 'Saldo insuficiente': 'SALDO_INSUFICIENTE',
    'Limite de chamadas': 'LIMITE_DE_CHAMADAS'
  }
  const codigo = v => typeof v === 'string' && /^[A-Z][A-Z0-9_]{0,31}$/.test(v) ? v : v == null ? null : 'OUTRO'
  const numero = v => Number.isFinite(v) ? v : null
  const rotulo = v => typeof v === 'string' && /^[\w.:/-]{1,80}$/.test(v) ? v : null
  const contagem = t => t ? { entrada: numero(t.input_tokens ?? t.entrada), saida: numero(t.output_tokens ?? t.saida),
    raciocinio: numero(t.reasoning_output_tokens ?? t.raciocinio) } : null

  function diagnostico(c) {
    const o = c.orcamento
    const m = c.telemetria
    const u = c.ultima
    const falhas = {}
    for (const [k, n] of Object.entries(m?.falhas ?? {})) falhas[codigo(k)] = (falhas[codigo(k)] ?? 0) + numero(n)
    return {
      formato: 'limiar-alpha-diagnostico/1',
      modo: ['mock', 'openrouter'].includes(o.provider) ? o.provider : 'OUTRO',
      perfil: { contrato: rotulo(o.contrato), modelo: rotulo(o.model), papel: rotulo(o.papel),
        raciocinio: rotulo(o.raciocinio), saida: numero(o.saida) },
      orcamento: { usadas: numero(o.usadas), limite: numero(o.limite), saldoUSD: numero(o.saldo),
        tetoUSD: numero(o.teto), reservaUSD: numero(o.reserva),
        bloqueio: o.bloqueio ? bloqueios[o.bloqueio] ?? 'OUTRO' : null },
      sessao: { parada: c.parada === true, revisaoPendente: Boolean(c.pendente),
        erro: c.erroAlpha ? bloqueios[c.erroAlpha] ?? 'FALHA_DO_INTERPRETE' : null },
      ultima: u ? { status: codigo(u.status), http: numero(u.http), ms: numero(u.ms), custoUSD: numero(u.custo),
        tokens: contagem(u.tokens) } : null,
      telemetria: m ? { chamadas: numero(m.chamadas), ok: numero(m.ok), falhas, msMediana: numero(m.msMediana),
        msMaximo: numero(m.msMaximo), tokens: contagem(m.tokens), custoUSD: numero(m.custo),
        retidoUSD: numero(m.retido), modelos: (m.modelos ?? []).map(rotulo).filter(Boolean) } : null
    }
  }

  async function copiar(c, pai) {
    const texto = JSON.stringify(diagnostico(c), null, 2)
    pai.querySelector('.copia')?.remove()
    try {
      await navigator.clipboard.writeText(texto)
      el('anuncio').textContent = 'Diagnóstico copiado.'
      pai.append(criar('span', 'Diagnóstico copiado.', 'copia'))
    } catch {
      // Sem permissão de área de transferência: o mesmo texto fica selecionado para cópia manual.
      const area = criar('textarea', '', 'copia')
      area.value = texto
      area.readOnly = true
      area.rows = 8
      area.setAttribute('aria-label', 'Diagnóstico para copiar')
      pai.append(area)
      area.focus()
      area.select()
    }
  }

  // ALPHA.PRE.01. Próximo passo para cada bloqueio que o servidor informa antes de abrir uma sessão. Nunca uma causa
  // mais específica que a do servidor, nem detalhe da ordem, da chave ou do ambiente.
  const passos = {
    'Autorização ou tarifa inválida':
      'O operador confere a ordem (ordem.js) e o ambiente do servidor e reinicia a Alpha.',
    'Saldo insuficiente': 'O teto não cobre a reserva de uma chamada. O operador emite uma ordem com teto maior.',
    'Limite de chamadas': 'A ordem não permite chamadas. O operador emite uma ordem com mais chamadas.'
  }
  // O servidor só confere a ordem, a validade e o ambiente locais. Não sonda o provedor antes da primeira chamada.
  const liberado = 'Liberado pelo servidor local · disponibilidade do OpenRouter não verificada até a primeira ' +
    'chamada.'

  // Prontidão antes do consentimento: modo, perfis, limites, teto, reserva e bloqueios, todos vindos do servidor.
  function menu(perfis) {
    document.title = 'Alpha · Sessões descartáveis'
    const mock = perfis[0].provider === 'mock'
    // Valores em dólar não quebram entre o símbolo e o número.
    const valor = n => usd(n).replace(' ', '\u00a0')
    faixa.replaceChildren(criar('strong', 'Alpha · Sessão descartável'))
    const prontidao = criar('div', '', 'prontidao')
    prontidao.id = 'prontidao'
    const modo = mock ? 'Simulação offline: nenhuma chamada sai deste computador nem é cobrada.'
      : 'OpenRouter, com chamadas reais e cobradas.'
    prontidao.append(criar('p', 'Modo · ' + modo, 'modo'))
    // Uma única ordem do operador vale para todos os perfis: as chamadas e o teto são os mesmos.
    const { limite, teto } = perfis[0]
    prontidao.append(criar('p', 'Cada sessão · até ' + limite + ' chamadas · teto de ' + valor(teto)))
    const lista = criar('ul', '', 'perfis')
    const itens = new Map()
    escolha.replaceChildren(new Option('Escolha o intérprete', ''))
    for (const o of perfis) {
      const item = criar('li', '')
      item.append(criar('strong', perfil(o)), criar('span', 'Reserva de ' + valor(o.reserva) + ' por chamada'))
      if (o.bloqueio) {
        item.className = 'bloqueado'
        item.append(criar('span', 'Bloqueado pelo servidor · ' + o.bloqueio + '. ' +
          (passos[o.bloqueio] ?? 'Consulte o operador da Alpha.'), 'ressalva'))
      } else if (!mock) item.append(criar('span', liberado, 'disponivel'))
      lista.append(item)
      itens.set(o.contrato, item)
      const opcao = new Option(perfil(o) + (o.bloqueio ? ' · bloqueado' : ''), o.contrato)
      opcao.disabled = Boolean(o.bloqueio)
      escolha.add(opcao)
    }
    prontidao.append(lista)
    const livres = perfis.some(o => !o.bloqueio)
    if (!livres) {
      const aviso = 'Nenhum intérprete liberado para novas sessões. Sessões já salvas podem ser retomadas.'
      prontidao.append(criar('p', aviso, 'ressalva'))
    }
    escolha.disabled = !livres
    escolha.setAttribute('aria-describedby', 'prontidao')
    const label = criar('label', '')
    const nota = criar('span', '')
    label.append(consentimento, nota)
    faixa.append(escolha, prontidao, label)
    el('criar').textContent = 'Iniciar sessão'
    el('texto').placeholder = mock ? 'Exemplo do mock · Oi, Nara!' : 'O que Lia faz?'
    escolha.onchange = () => {
      tentativa = null
      // Trocar de perfil sempre exige novo consentimento.
      consentimento.checked = false
      const o = perfis.find(x => x.contrato === escolha.value && !x.bloqueio)
      label.hidden = !o
      for (const [contrato, item] of itens) item.classList.toggle('escolhido', contrato === o?.contrato)
      if (o) {
        const acao = o.provider === 'mock' ? 'Simular offline' : 'Autorizar OpenRouter'
        nota.textContent = acao + ' · até ' + o.limite + ' chamadas, teto de ' + valor(o.teto) + ' e reserva de ' +
          valor(o.reserva) + ' por chamada nesta sessão'
      }
      el('criar').disabled = true
    }
    consentimento.onchange = () => { el('criar').disabled = !consentimento.checked || label.hidden }
    escolha.onchange()
  }

  function enviar(rota, p, c) {
    if (!c) return requisitar(rota, { ...p, versao: 0, perfil: escolha.value, autorizar: consentimento.checked })
    const pedido = { ...p, versao: c.versao }
    if (!p.texto) return requisitar(rota, pedido)

    // Só a parada fica fora de main. A espera termina quando a mesa confirma o encerramento.
    const atividade = el('atividade')
    const inicio = Date.now()
    const tempo = criar('b', ' · 0 s', 'tempo')
    // O status já anuncia a espera; o contador de segundos não é relido a cada tique.
    tempo.setAttribute('aria-hidden', 'true')
    atividade.replaceChildren(criar('span', 'Interpretando o pedido', 'espera'))
    atividade.firstChild.append(tempo)
    const relogio = setInterval(() => {
      tempo.textContent = ' · ' + Math.floor((Date.now() - inicio) / 1000) + ' s'
    }, 1000)
    const aviso = 'Parar não anula a cobrança de uma chamada já enviada.'
    atividade.append(criar('span', aviso))
    const fim = Promise.withResolvers()
    let parando = false
    let recibo
    botaoParada(atividade, async () => {
      if (parando) return
      parando = true
      clearInterval(relogio)
      atividade.textContent = 'Encerrando a sessão…'
      const url = api + '/' + c.id
      const comando = { operacao: crypto.randomUUID(), revisao: c.revisao, versao: c.versao }
      // Se a confirmação se perder, consultar a sessão sem repetir nenhum POST.
      const estado = await requisitar(url + '/parar', comando).catch(() => requisitar(url)).catch(() => null)
      if (recibo && (!estado || recibo.versao > estado.versao)) return fim.resolve(recibo)
      if (estado?.parada) return fim.resolve(estado)
      desatualizar(true)
      fim.reject(new Error('parada_incerta'))
    })
    requisitar(rota, pedido).then(dados => {
      if (!parando) return fim.resolve(dados)
      // Um texto já resolvido no servidor pode chegar depois do clique com uma proposta obsoleta.
      if (!dados.parada) return
      recibo = dados
      if (atual?.id === c.id && atual.parada && dados.versao > atual.versao) {
        atual = dados
        painel(dados, true)
      }
    }, erro => {
      if (!parando) fim.reject(erro)
    })
    // Sucesso, falha ou parada: o cronômetro termina junto com a espera.
    return fim.promise.finally(() => clearInterval(relogio))
  }

  function decidir(c, rota) {
    if (ocupado) return
    const proposta = c.pendente?.id
    const voltarAoTexto = rota === 'cancelar' || c.pendente?.texto
    const p = { revisao: c.revisao, versao: c.versao, operacao: crypto.randomUUID() }
    if (rota !== 'parar') p.proposta = proposta
    const botoes = caixa.querySelectorAll('button')
    carregar(async () => {
      for (const b of botoes) b.disabled = true
      try {
        const dados = await requisitar(api + '/' + c.id + '/' + rota, p)
        if (rota === 'cancelar' && c.pendente.texto && !el('texto').value) el('texto').value = c.pendente.texto
        tentativa = null
        mostrar(dados, true)
      } catch (erro) {
        caixa.close()
        throw erro
      } finally {
        for (const b of botoes) b.disabled = false
      }
    }, { repetir: recarregar, foco: voltarAoTexto ? { id: 'texto' } : undefined })
  }

  function revisar(c) {
    const p = c.pendente
    const titulo = criar('h2', etapas[p.tipo] ?? p.tipo)
    titulo.id = 'etapa'
    const linha = x => (x.alvo || '') + x.quantidade
    const ordem = 'Etapa ' + p.ordem + (p.seguinte || p.ordem === 2 ? ' de 2' : '')
    caixa.replaceChildren(criar('small', 'Proposta do intérprete · ' + ordem + ' · revisão ' + c.revisao), titulo)
    const nota = (texto, classe) => { if (texto) caixa.append(criar('p', texto, classe)) }
    nota('Nada acontece no jogo até você confirmar esta etapa.', 'natureza')
    nota(linha(p), 'alvo')
    nota(p.texto && 'Seu pedido · ' + p.texto)
    nota(p.efeito)
    nota(p.detalhe && 'Detalhe do intérprete, sem validação · ' + p.detalhe, 'ressalva')
    if (p.limite !== null) nota('Valor mencionado · ' + moedas(p.limite))
    if (p.termos) nota(p.termos.etapas.join(' · ') + ' · Total de ' + moedas(p.termos.total), 'alvo')
    nota(p.aviso, 'ressalva')
    if (p.encerraOferta) nota('Esta etapa encerra a oferta anterior.', 'ressalva')
    if (p.seguinte) {
      const proxima = p.seguinte
      nota('Depois, sob nova revisão · ' + (etapas[proxima.tipo] ?? proxima.tipo) + ' ' + linha(proxima))
      nota(proxima.detalhe)
    }
    if (p.excedente) nota('Etapas além da segunda foram descartadas.')
    const acoes = criar('div', '', 'decisoes')
    caixa.append(acoes)
    const cancelar = botao(acoes, 'Cancelar e editar', 'voltar', () => decidir(c, 'cancelar'))
    const rotulo = p.pagamento ? 'Autorizar ' + moedas(p.termos.total) : 'Confirmar etapa'
    const confirmar = botao(acoes, rotulo, 'seta', evento => {
      if (evento.detail < 2) decidir(c, 'aprovar')
    })
    confirmar.className = 'ouro'
    caixa.showModal()
    cancelar.focus()
  }

  faixa.addEventListener('marcacoes', () => {
    if (atual?.parada) exibirResumo(atual)
  })

  function exibirResumo(c) {
    try {
      globalThis.alphaRelatorio.mostrar(c, faixa)
    } catch {
      el('relatorio-alpha')?.remove()
      faixa.append(criar('span', 'Sessão encerrada. Resumo indisponível.', 'ressalva'))
    }
  }

  // A aba pode ter sido recarregada antes da resposta ao POST original. Consultar sem repetir o envio.
  function aguardarRecibo(c) {
    let restantes = 30
    const estado = criar('div', '', 'recibo')
    const aviso = criar('span', 'Aguardando recibo. A reserva continua retida.')
    aviso.setAttribute('role', 'status')
    estado.append(aviso)
    const atualizar = botao(estado, 'Atualizar sessão', 'voltar', consultar)
    atualizar.className = 'atualizar'
    atualizar.hidden = true
    faixa.append(estado)

    // Uma única cadeia por projeção. Um GET antigo não pode substituir a próxima sessão ou a parada.
    const livre = () => !ocupado && !faixa.querySelector('.parada')
    async function consultar() {
      if (atual !== c || atualizar.disabled) return
      atualizar.disabled = true
      if (livre()) {
        const nova = await requisitar(api + '/' + c.id, null, AbortSignal.timeout(5000)).catch(() => null)
        if (atual !== c) return
        if (livre() && nova?.id === c.id && nova.versao > c.versao) {
          if (nova.revisao !== c.revisao) mostrar(nova, false)
          else {
            atual = nova
            painel(nova, true)
          }
          return
        }
      }
      atualizar.disabled = false
      if (--restantes > 0) setTimeout(consultar, 2000)
      else {
        aviso.textContent = 'Reserva sem recibo. Sem confirmação do servidor, a reserva não pode ser liberada aqui.'
        atualizar.hidden = false
      }
    }
    setTimeout(consultar, 2000)
  }

  function painel(c, reciboTardio = false) {
    caixa.close()
    if (sessao !== c.id) detalhes = false
    sessao = c.id
    const o = c.orcamento
    const modo = o.provider === 'mock' ? 'Alpha · Simulação offline' : 'Alpha · OpenRouter'
    // Sempre visíveis: modo, chamadas, saldo e bloqueios. O resto fica nos detalhes recolhidos.
    const resumo = criar('div', '', 'resumo')
    resumo.append(criar('strong', modo), criar('span', o.usadas + '/' + o.limite + ' chamadas', 'chamadas'),
      criar('span', 'Saldo ' + usd(o.saldo) + ' de ' + usd(o.teto), 'saldo'))
    for (const aviso of new Set([o.bloqueio, c.erroAlpha].filter(Boolean))) {
      resumo.append(criar('strong', aviso, 'ressalva'))
    }
    const acoes = criar('div', '', 'acoes')
    if (!c.parada) botaoParada(acoes, () => decidir(c, 'parar'))
    const gaveta = document.createElement('details')
    gaveta.open = detalhes
    gaveta.ontoggle = () => { detalhes = gaveta.open }
    gaveta.append(criar('summary', 'Detalhes da telemetria'))
    const lista = criar('dl', '')
    const item = (nome, valor) => lista.append(criar('dt', nome), criar('dd', valor))
    item('Intérprete', perfil(o))
    item('Reserva por chamada', usd(o.reserva))
    if (c.ultima) {
      const t = c.ultima
      const custo = t.custo === null ? 'reserva de ' + usd(o.reserva) + ' retida' : usd(t.custo)
      item('Última chamada', t.status + (t.http === null ? '' : ' · HTTP ' + t.http) + ' · ' + custo +
        (t.ms === null ? '' : ' · ' + ms(t.ms)))
      // Agregados da sessão, sem conteúdo: latência, tokens, custo e falhas.
      const m = c.telemetria
      const falhas = Object.entries(m.falhas).map(([k, n]) => k + ' ' + n).join(', ')
      item('Latência', 'mediana ' + ms(m.msMediana) + ' · máxima ' + ms(m.msMaximo))
      item('Tokens', 'entrada ' + m.tokens.entrada + ' · saída ' + m.tokens.saida + ' (raciocínio ' +
        m.tokens.raciocinio + ')')
      item('Custo', usd(m.custo) + ' confirmados · ' + usd(m.retido) + ' em reservas retidas')
      item('Falhas', falhas || 'nenhuma')
      if (m.modelos.length) item('Modelo informado', m.modelos.join(', '))
    } else item('Chamadas', 'nenhuma nesta sessão')
    gaveta.append(lista)
    const copia = criar('div', '', 'diagnostico')
    botao(copia, 'Copiar diagnóstico', 'livro', () => copiar(c, copia))
    copia.append(criar('p', 'Somente métricas e códigos: sem chave, textos, respostas, estado ou identificadores.'))
    gaveta.append(copia)
    // O recibo só muda as métricas. Preserve o editor de notas aberto no diário.
    const notas = reciboTardio && faixa.querySelector('.notas-alpha')
    faixa.replaceChildren(resumo, acoes, gaveta)
    el('mensagem').inert = Boolean(o.bloqueio)
    el('texto').placeholder = o.bloqueio || (o.provider === 'mock' ? 'Exemplo do mock · Oi, Nara!' : 'O que Lia faz?')
    const aguardando = c.ultima?.status === 'RESERVADA'
    const bloqueada = c.parada || aguardando
    el('comandos').inert = bloqueada
    el('desfazer').disabled = bloqueada || !c.podeDesfazer
    for (const b of el('chat').querySelectorAll('.proposta button')) b.disabled = bloqueada
    if (notas) faixa.append(notas)
    else globalThis.alphaFeedback?.montar(c, faixa)
    if (c.parada) exibirResumo(c)
    if (aguardando) aguardarRecibo(c)
    if (c.pendente) revisar(c)
  }

  const ultimo = () => atual && diagnostico(atual)

  return { menu, enviar, mostrar: painel, diagnostico: ultimo }
})()
