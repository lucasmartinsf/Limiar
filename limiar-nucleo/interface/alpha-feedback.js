'use strict'

// As notas nunca integram o objeto da campanha, pedidos ou diagnóstico.
globalThis.alphaFeedback = (() => {
  const categorias = {
    interpretacao: 'Interpretação', autonomia: 'Autonomia', narrativa: 'Coerência narrativa',
    interface: 'Interface', lentidao: 'Lentidão', outro: 'Outro'
  }
  const limite = 300
  const memoria = new Map()
  const chave = id => 'limiar.alpha.feedback.1.' + id

  function ler(id) {
    if (memoria.has(id)) return memoria.get(id)
    try {
      const notas = JSON.parse(localStorage.getItem(chave(id)) ?? '{}')
      for (const [rev, nota] of Object.entries(notas)) {
        if (!/^[1-9]\d*$/.test(rev) || !Object.hasOwn(categorias, nota.categoria) ||
          typeof nota.comentario !== 'string' || nota.comentario.length > limite) throw Error('Nota inválida')
      }
      if (!notas || Array.isArray(notas) || typeof notas !== 'object') throw Error('Formato inválido')
      return notas
    } catch {
      memoria.set(id, {})
      return memoria.get(id)
    }
  }

  function gravar(id, notas) {
    try {
      if (!Object.keys(notas).length) localStorage.removeItem(chave(id))
      else localStorage.setItem(chave(id), JSON.stringify(notas))
      memoria.delete(id)
    } catch {
      memoria.set(id, notas)
    }
  }

  function contar(id) {
    const notas = ler(id)
    const totais = Object.fromEntries(Object.keys(categorias).map(k => [k, 0]))
    for (const nota of Object.values(notas)) totais[nota.categoria]++
    return { totais, temporario: memoria.has(id) }
  }

  function montar(c, faixa) {
    const chat = el('chat')
    const fim = distanciaDoFim(chat) < 60
    const aviso = criar('span', '', 'ressalva')
    aviso.setAttribute('role', 'status')
    const cabecalho = criar('div', '', 'notas-alpha')
    const limpar = botao(cabecalho, 'Apagar marcações', 'voltar', () => {
      if (confirm('Apagar todas as marcações e comentários locais desta sessão?')) alterar()
    })
    cabecalho.append(aviso)
    faixa.append(cabecalho)
    const editores = []

    function atualizar() {
      const notas = ler(c.id)
      const total = Object.keys(notas).length
      const falha = memoria.has(c.id)
      cabecalho.hidden = !total && !falha
      aviso.textContent = falha ? 'Armazenamento indisponível. Mudanças só nesta aba. ' +
        'Ao recarregar, podem se perder ou reaparecer notas antigas.' : ''
      limpar.textContent = 'Apagar marcações desta sessão (' + total + ')'
      for (const editor of editores) editor(notas)
    }

    function alterar(rev, nota) {
      const notas = rev ? ler(c.id) : {}
      if (nota) notas[rev] = nota
      else delete notas[rev]
      gravar(c.id, notas)
      atualizar()
      el('anuncio').textContent = aviso.textContent || (nota ? 'Marcação salva.' : 'Marcação removida.')
      faixa.dispatchEvent(new Event('marcacoes'))
    }

    chat.querySelectorAll('article').forEach((artigo, i) => {
      const rev = c.chat[i].revisaoAlpha
      if (!Number.isSafeInteger(rev)) return
      // Um recibo tardio pode atualizar apenas o painel, sem redesenhar o diário.
      artigo.querySelector('.nota-alpha')?.remove()
      const bloco = criar('details', '', 'nota-alpha')
      const titulo = criar('summary', '')
      const form = criar('form', '')
      const categoria = criar('select', '')
      for (const [valor, texto] of Object.entries(categorias)) categoria.add(new Option(texto, valor))
      const escolha = criar('label', 'Categoria')
      escolha.append(categoria)
      const campo = criar('label', 'Comentário opcional · até ' + limite + ' caracteres')
      const comentario = criar('textarea', '')
      comentario.rows = 2
      comentario.maxLength = limite
      comentario.autocomplete = 'off'
      campo.append(comentario)
      const acoes = criar('div', '')
      const salvar = criar('button', 'Salvar marcação', 'ouro')
      acoes.append(salvar)
      const fechar = () => {
        bloco.open = false
        titulo.focus()
      }
      const remover = botao(acoes, 'Remover', 'voltar', () => {
        alterar(rev)
        fechar()
      })
      const privado = criar('p', 'Somente neste navegador e endereço. Quem usa este perfil pode ler as notas.')
      form.append(escolha, campo, privado, acoes)
      form.onsubmit = evento => {
        evento.preventDefault()
        if (!bloco.open) return
        alterar(rev, { categoria: categoria.value, comentario: comentario.value.trim().slice(0, limite) })
        fechar()
      }
      bloco.onkeydown = evento => {
        if (evento.key === 'Escape') fechar()
      }
      bloco.append(titulo, form)
      artigo.querySelector('.resposta').append(bloco)
      editores.push(notas => {
        const nota = notas[rev]
        titulo.textContent = nota ? 'Marcada · ' + categorias[nota.categoria] : 'Marcar interação'
        titulo.setAttribute('aria-label', titulo.textContent + ' · revisão ' + rev)
        remover.hidden = !nota
        if (!nota && !bloco.open) comentario.value = ''
        bloco.ontoggle = () => {
          if (!bloco.open) return
          categoria.value = nota?.categoria ?? 'interpretacao'
          comentario.value = nota?.comentario ?? ''
        }
      })
    })
    atualizar()
    if (fim) acompanhar(chat, false)
  }

  return { montar, contar, categorias }
})()
