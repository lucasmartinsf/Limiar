'use strict'

// Só o servidor experimental inclui este script. A tela comum continua a renderizar a cena e o diário.
globalThis.alpha = (() => {
  const faixa = document.createElement('section')
  faixa.id = 'alpha'
  faixa.setAttribute('aria-label', 'Sessão experimental')
  document.querySelector('main').prepend(faixa)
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

  function menu(perfis) {
    document.title = 'Alpha · Sessões descartáveis'
    faixa.replaceChildren(criar('strong', 'Alpha · Sessão descartável'))
    escolha.replaceChildren(new Option('Escolha o intérprete', ''))
    for (const o of perfis) {
      const opcao = new Option(perfil(o), o.contrato)
      opcao.disabled = Boolean(o.bloqueio)
      escolha.add(opcao)
    }
    const label = criar('label', '')
    const nota = criar('span', '')
    label.append(consentimento, nota)
    faixa.append(escolha, label)
    el('criar').textContent = 'Iniciar sessão'
    el('texto').placeholder = perfis[0].provider === 'mock' ? 'Exemplo do mock · Oi, Nara!' : 'O que Lia faz?'
    escolha.onchange = () => {
      tentativa = null
      consentimento.checked = false
      const o = perfis.find(x => x.contrato === escolha.value)
      label.hidden = !o
      if (o) {
        const modo = o.provider === 'mock' ? 'Simular offline' : 'Autorizar OpenRouter'
        nota.textContent = modo + ' · até ' + o.limite + ' chamadas e ' + usd(o.teto) + ' nesta sessão'
      }
      el('criar').disabled = true
    }
    consentimento.onchange = () => { el('criar').disabled = !consentimento.checked }
    escolha.onchange()
  }

  function enviar(rota, p, c) {
    if (!c) return requisitar(rota, { ...p, versao: 0, perfil: escolha.value, autorizar: consentimento.checked })
    const pedido = { ...p, versao: c.versao }
    if (!p.texto) return requisitar(rota, pedido)

    // Só a parada fica fora de main. A espera termina quando a mesa confirma o encerramento.
    const atividade = el('atividade')
    const aviso = 'Parar não anula a cobrança de uma chamada já enviada.'
    atividade.append(criar('span', aviso))
    const fim = Promise.withResolvers()
    let parando = false
    let recibo
    const parar = botao(atividade, 'Parar sessão', 'voltar', async () => {
      if (parando) return
      parando = true
      parar.disabled = true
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
        painel(dados)
      }
    }, erro => {
      if (!parando) fim.reject(erro)
    })
    return fim.promise
  }

  function decidir(c, rota) {
    if (ocupado) return
    const proposta = c.pendente?.id
    const p = { revisao: c.revisao, versao: c.versao, operacao: crypto.randomUUID() }
    if (rota !== 'parar') p.proposta = proposta
    const botoes = caixa.querySelectorAll('button')
    carregar(async () => {
      for (const b of botoes) b.disabled = true
      try {
        const dados = await requisitar(api + '/' + c.id + '/' + rota, p)
        if (rota === 'cancelar' && c.pendente.texto) el('texto').value = c.pendente.texto
        tentativa = null
        mostrar(dados, true)
      } catch (erro) {
        caixa.close()
        throw erro
      } finally {
        for (const b of botoes) b.disabled = false
      }
    }, { repetir: recarregar })
  }

  function revisar(c) {
    const p = c.pendente
    const titulo = criar('h2', etapas[p.tipo] ?? p.tipo)
    titulo.id = 'etapa'
    const linha = x => (x.alvo || '') + x.quantidade
    const ordem = 'Etapa ' + p.ordem + (p.seguinte || p.ordem === 2 ? ' de 2' : '')
    caixa.replaceChildren(criar('small', ordem + ' · revisão ' + c.revisao), titulo)
    const nota = (texto, classe) => { if (texto) caixa.append(criar('p', texto, classe)) }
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

  function painel(c) {
    caixa.close()
    const o = c.orcamento
    const modo = o.provider === 'mock' ? 'Alpha · Simulação offline' : 'Alpha · OpenRouter'
    faixa.replaceChildren(criar('strong', modo), criar('span', perfil(o)),
      criar('span', o.usadas + '/' + o.limite + ' chamadas · Saldo ' + usd(o.saldo) + ' de ' + usd(o.teto)))
    if (c.ultima) {
      const t = c.ultima
      const custo = t.custo === null ? 'reserva de ' + usd(o.reserva) + ' retida' : usd(t.custo)
      faixa.append(criar('span', 'Última · ' + t.status + ' · ' + custo + (t.ms === null ? '' : ' · ' + ms(t.ms))))
      // Agregados da sessão, sem conteúdo: latência, tokens, custo e falhas.
      const m = c.telemetria
      const falhas = Object.entries(m.falhas).map(([k, n]) => k + ' ' + n).join(', ')
      const linha = criar('span', 'Mediana ' + ms(m.msMediana) + ' · ' + (m.tokens.entrada + m.tokens.saida) +
        ' tokens · ' + usd(m.custo) + ' confirmados' + (falhas ? ' · falhas: ' + falhas : ''))
      linha.title = 'Entrada ' + m.tokens.entrada + ', saída ' + m.tokens.saida + ' (raciocínio ' +
        m.tokens.raciocinio + '), máximo ' + ms(m.msMaximo) + ', reservas retidas ' + usd(m.retido) +
        (m.modelos.length ? ', modelo informado ' + m.modelos.join(', ') : '')
      faixa.append(linha)
    }
    for (const aviso of new Set([o.bloqueio, c.erroAlpha].filter(Boolean))) {
      faixa.append(criar('strong', aviso, 'ressalva'))
    }
    el('mensagem').inert = Boolean(o.bloqueio)
    el('texto').placeholder = o.bloqueio || (o.provider === 'mock' ? 'Exemplo do mock · Oi, Nara!' : 'O que Lia faz?')
    el('comandos').inert = c.parada
    el('diario').inert = c.parada
    if (!c.parada) botao(faixa, 'Parar sessão', 'voltar', () => decidir(c, 'parar'))
    if (c.pendente) revisar(c)
  }

  return { menu, enviar, mostrar: painel }
})()
