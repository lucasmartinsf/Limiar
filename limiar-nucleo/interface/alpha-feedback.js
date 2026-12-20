'use strict'

// As notas nunca integram o objeto da campanha, pedidos ou diagnóstico.
globalThis.alphaFeedback = (() => {
  const categorias = {
    interpretacao: 'Interpretação', autonomia: 'Autonomia', narrativa: 'Coerência narrativa',
    interface: 'Interface', lentidao: 'Lentidão', outro: 'Outro'
  }
  const limite = 300
  const chave = id => 'limiar.alpha.feedback.1.' + id
  // Por sessão: `base` é o último conjunto lido ou gravado com sucesso; `pendentes` guarda, por revisão, cada
  // mudança ainda não persistida (nota ou null para exclusão); `limpar` registra a exclusão total não persistida.
  // `falha`: null, 'leitura' (o armazenamento lançou), 'invalido' (conteúdo ilegível) ou 'escrita'.
  const estados = new Map()
  const estado = id => {
    if (!estados.has(id)) estados.set(id, { base: {}, pendentes: new Map(), limpar: false, falha: null })
    return estados.get(id)
  }

  function validar(notas) {
    if (!notas || Array.isArray(notas) || typeof notas !== 'object') throw Error('Formato inválido')
    for (const [rev, nota] of Object.entries(notas)) {
      if (!/^[1-9]\d*$/.test(rev) || !Object.hasOwn(categorias, nota?.categoria) ||
        typeof nota.comentario !== 'string' || nota.comentario.length > limite) throw Error('Nota inválida')
    }
    return notas
  }

  // Só a chave ausente vale como conjunto vazio. Exceção do armazenamento ou conteúdo ilegível nunca viram `{}`.
  function lerDisco(id) {
    let bruto
    try {
      bruto = localStorage.getItem(chave(id))
    } catch {
      return { falha: 'leitura' }
    }
    if (bruto === null) return { notas: {} }
    try {
      return { notas: validar(JSON.parse(bruto)) }
    } catch {
      return { falha: 'invalido' }
    }
  }

  function aplicar(s, base) {
    const notas = s.limpar ? {} : { ...base }
    for (const [rev, nota] of s.pendentes) {
      if (nota) notas[rev] = nota
      else delete notas[rev]
    }
    return notas
  }

  // Reconciliação: grava apenas sobre uma leitura bem-sucedida feita agora, reaplicando as mudanças pendentes
  // revisão a revisão. Sem leitura válida, nada é gravado e o disco fica como está.
  function ler(id) {
    const s = estado(id)
    const lido = lerDisco(id)
    if (lido.falha) {
      s.falha = lido.falha
      return aplicar(s, s.base)
    }
    const notas = aplicar(s, lido.notas)
    s.base = lido.notas
    if (s.pendentes.size || s.limpar) {
      try {
        if (Object.keys(notas).length) localStorage.setItem(chave(id), JSON.stringify(notas))
        else localStorage.removeItem(chave(id))
      } catch {
        s.falha = 'escrita'
        return notas
      }
      s.pendentes.clear()
      s.limpar = false
      s.base = notas
    }
    s.falha = null
    return notas
  }

  // `nota` null exclui a marcação da revisão; sem revisão, exclui todas as marcações da sessão.
  function marcar(id, rev, nota) {
    const s = estado(id)
    if (rev === undefined) {
      s.pendentes.clear()
      s.limpar = true
    } else s.pendentes.set(String(rev), nota ?? null)
    return ler(id)
  }

  function contar(id) {
    const notas = ler(id)
    const totais = Object.fromEntries(Object.keys(categorias).map(k => [k, 0]))
    for (const nota of Object.values(notas)) totais[nota.categoria]++
    return { totais, temporario: estado(id).falha !== null }
  }

  const avisos = {
    leitura: 'Armazenamento indisponível para leitura. As marcações salvas ficam preservadas e as mudanças, ' +
      'nesta aba, até a leitura voltar. Recarregar descarta o que não foi salvo.',
    invalido: 'Marcações salvas ilegíveis neste navegador. Nada será sobrescrito; as mudanças ficam só ' +
      'nesta aba.',
    escrita: 'Armazenamento indisponível para gravação. Mudanças só nesta aba até a gravação voltar. ' +
      'Recarregar descarta o que não foi salvo.'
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
      const falha = estado(c.id).falha
      cabecalho.hidden = !total && !falha
      aviso.textContent = falha ? avisos[falha] : ''
      limpar.textContent = 'Apagar marcações desta sessão (' + total + ')'
      for (const editor of editores) editor(notas)
    }

    function alterar(rev, nota) {
      marcar(c.id, rev, nota)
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

  return { montar, contar, marcar, categorias }
})()
