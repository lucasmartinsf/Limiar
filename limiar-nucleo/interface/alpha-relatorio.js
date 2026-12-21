'use strict'

globalThis.alphaRelatorio = (() => {
  const numero = n => Number.isFinite(n) && n >= 0 ? n : null
  const categorias = ['interpretacao', 'autonomia', 'narrativa', 'interface', 'lentidao', 'outro']

  // Reconstruir só os agregados permitidos, mesmo se a telemetria ou o feedback ganharem outros campos.
  function resumo(c) {
    const m = c.telemetria
    const notas = globalThis.alphaFeedback?.contar(c.id)
    const parciais = notas?.temporario === true
    const pendentes = m?.falhas ? numero(m.falhas.RESERVADA ?? 0) : null
    const falhas = m?.falhas && Object.entries(m.falhas).filter(([k]) => k !== 'RESERVADA')
    return {
      formato: 'limiar-alpha-resumo/1',
      simulado: c.orcamento.provider === 'mock',
      duracaoMs: numero(c.resumo?.duracaoMs),
      chamadas: numero(m?.chamadas),
      custoConfirmadoUSD: numero(m?.custo),
      reservasRetidasUSD: numero(m?.retido),
      recibosPendentes: pendentes,
      latenciaMedianaMs: numero(m?.msMediana),
      latenciaMaximaMs: numero(m?.msMaximo),
      falhas: falhas ? numero(falhas.reduce((soma, [, n]) => soma + n, 0)) : null,
      propostasRecusadas: numero(c.resumo?.recusadas),
      bloqueiosAntesDoEnvio: numero(c.resumo?.bloqueios),
      respostasSemCartao: numero(c.resumo?.diretas),
      marcacoesTemporarias: parciais,
      marcacoes: Object.fromEntries(categorias.map(k => {
        const n = numero(notas?.totais[k])
        return [k, parciais && n === 0 ? null : n]
      }))
    }
  }

  function salvar(dados, aviso) {
    try {
      const arquivo = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(arquivo)
      link.download = 'resumo-alpha.json'
      try {
        link.click()
        aviso.textContent = 'Download solicitado.'
      } finally {
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      }
    } catch {
      aviso.textContent = 'Não foi possível salvar o resumo. Tente de novo.'
    }
  }

  function mostrar(c, faixa) {
    const r = resumo(c)
    const painel = criar('div', '')
    painel.id = 'relatorio-alpha'
    painel.setAttribute('role', 'region')
    painel.setAttribute('aria-label', 'Resumo da sessão')
    painel.append(criar('h2', 'Resumo da sessão'))
    painel.append(criar('p', 'Da criação à parada, incluindo pausas. Latências das chamadas com tempo registrado.' +
      (r.simulado ? ' Valores simulados.' : '')))
    const fmt = (n, formato = String) => n === null ? 'Sem dados' : formato(n)
    const usd = n => 'US$ ' + n.toLocaleString('pt-BR', { maximumFractionDigits: 9 })
    const ms = n => n + ' ms'
    const tempo = n => Math.floor(n / 60000) + ' min ' + Math.floor(n / 1000) % 60 + ' s'
    const lista = criar('dl', '')
    function item(nome, valor) {
      const par = criar('div', '')
      par.append(criar('dt', nome), criar('dd', valor))
      lista.append(par)
    }
    item('Duração', fmt(r.duracaoMs, tempo))
    item('Chamadas', fmt(r.chamadas))
    item('Custo confirmado', fmt(r.custoConfirmadoUSD, usd))
    item('Reservas retidas', fmt(r.reservasRetidasUSD, usd))
    item('Latência mediana', fmt(r.latenciaMedianaMs, ms))
    item('Latência máxima', fmt(r.latenciaMaximaMs, ms))
    item('Falhas de interpretação ou provedor', fmt(r.falhas))
    item('Propostas recusadas por você', fmt(r.propostasRecusadas))
    item('Bloqueios antes do envio', fmt(r.bloqueiosAntesDoEnvio))
    item('Respostas sem cartão', fmt(r.respostasSemCartao))
    painel.append(lista)
    if (r.recibosPendentes) {
      painel.append(criar('p', 'Recibo pendente. Resumo provisório. Após um minuto, recarregue para conferir.',
        'ressalva'))
    } else if (r.reservasRetidasUSD) {
      painel.append(criar('p', 'Há reservas sem recibo confirmado.', 'ressalva'))
    }
    const nomes = globalThis.alphaFeedback?.categorias
    const marcas = categorias.map(k => (nomes?.[k] ?? k) + ' ' + fmt(r.marcacoes[k]))
    painel.append(criar('p', 'Marcações neste navegador · ' + marcas.join(' · '), 'marcas'))
    if (r.marcacoesTemporarias) painel.append(criar('p', 'Contagem temporária, possivelmente incompleta.', 'ressalva'))
    const rodape = criar('div', '', 'baixar')
    const aviso = criar('span', 'Somente métricas, sem comentários ou identificadores.')
    aviso.setAttribute('role', 'status')
    botao(rodape, 'Salvar resumo JSON', 'livro', () => salvar(r, aviso))
    rodape.append(aviso)
    painel.append(rodape)
    const anterior = el('relatorio-alpha')
    if (anterior) anterior.replaceWith(painel)
    else faixa.append(painel)
  }

  return { mostrar }
})()
