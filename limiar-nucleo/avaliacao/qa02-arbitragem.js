'use strict'

// NÚCLEO.05.QA.02.2b. Página local da arbitragem por campo (D3). Um HTML estático e autocontido, sem rede, que recebe
// só o pacote filtrado: evidência cega dos itens em disputa, votos e justificativas de J1 e J2, glossário, rubrica e o
// mapa selado de disputas. Nunca notas automáticas, gabarito ou bateria. Só os campos em disputa são editáveis, e a
// planilha exportada é conferida de novo no comando `comparar`: a página ajuda, quem decide o que vale é o backend.
//
// As funções de estado abaixo não usam nada de fora delas, porque vão para a página como texto e também são testadas
// no Node. Mude-as só junto com os testes de qa02-validar.test.js.

function celulas(valores) {
  return valores.map(v => {
    const t = v === null || v === undefined ? '' : String(v)
    return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
  }).join(';')
}

function novoEstado(pacote) {
  const itens = {}
  for (const i of pacote.itens) {
    itens[i.item] = { justificativa: '' }
    for (const c of i.disputados) itens[i.item][c] = ''
  }
  return { avaliador: 'A1', minutos: '', consulta: { consultor: '', exposicao: '', minutos: '', itens: '',
    fundamento: '' }, itens }
}

function definir(pacote, estado, item, campo, valor) {
  const i = pacote.itens.find(x => x.item === item)
  if (!i) throw new Error('Item fora da arbitragem: ' + item)
  if (campo === 'justificativa') {
    estado.itens[item].justificativa = String(valor)
    return estado
  }
  if (!i.disputados.includes(campo)) throw new Error(campo + ' não está em disputa em ' + item + ': vale o consenso')
  if (valor !== '' && !i.opcoes[campo].includes(valor)) throw new Error(valor + ' não vale para ' + campo)
  estado.itens[item][campo] = valor
  return estado
}

function pendencias(pacote, estado) {
  const faltam = []
  if (!/^[A-Z][A-Z0-9]{0,5}$/.test(estado.avaliador)) faltam.push('código do árbitro, como A1')
  if (!(Number(estado.minutos) > 0)) faltam.push('minutos gastos')
  for (const i of pacote.itens) {
    for (const c of i.disputados) if (!estado.itens[i.item][c]) faltam.push(i.item + ': ' + c)
    if (!estado.itens[i.item].justificativa.trim()) faltam.push(i.item + ': justificativa')
  }
  const k = estado.consulta
  if ([k.exposicao, k.minutos, k.itens, k.fundamento].some(x => String(x).trim()) && !k.consultor.trim()) {
    faltam.push('código do terceiro julgador consultado')
  }
  if (k.consultor.trim() && !(k.exposicao.trim() && Number(k.minutos) > 0 && k.itens.trim() && k.fundamento.trim())) {
    faltam.push('exposição, minutos, itens e fundamento da consulta')
  }
  return faltam
}

function exportar(pacote, estado) {
  const faltam = pendencias(pacote, estado)
  if (faltam.length) throw new Error('Falta: ' + faltam.join(', '))
  const k = estado.consulta
  const cabecalho = [['pacote', pacote.pacote], ['fechamento', pacote.fechamento], ['avaliador', estado.avaliador],
    ['papel', ''], ['minutos', estado.minutos], ['consultor', k.consultor], ['consultor_exposicao', k.exposicao],
    ['consultor_minutos', k.minutos], ['consultor_itens', k.itens], ['consultor_fundamento', k.fundamento]]
  const linhas = pacote.itens.map(i => celulas([i.item, ...pacote.campos.map(c =>
    i.disputados.includes(c) ? estado.itens[i.item][c] : i.consenso[c]), estado.itens[i.item].justificativa]))
  return '\ufeff' + [...cabecalho.map(([chave, v]) => celulas(['#' + chave, String(v).trim()])),
    pacote.colunas.join(';'), ...linhas].join('\r\n') + '\r\n'
}

// ---------- página ----------

const estilo = `
body{font:15px/1.45 system-ui,sans-serif;margin:0;color:#1d1d1f;background:#f6f6f4}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:10px 18px;display:flex;gap:14px;
align-items:center;flex-wrap:wrap;z-index:1}
main{max-width:1100px;margin:0 auto;padding:16px 18px 60px}
h1{font-size:17px;margin:0}h2{font-size:16px;margin:22px 0 8px}h3{font-size:14px;margin:16px 0 6px}
pre{white-space:pre-wrap;word-break:break-word;background:#fff;border:1px solid #e2e2e2;border-radius:6px;padding:8px;
font-size:12.5px;max-height:320px;overflow:auto}
table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #e2e2e2;padding:6px;vertical-align:top;
text-align:left;font-size:13.5px}th{background:#fafafa}
.disputa{background:#fff8e6}.consenso{color:#555}.erro{color:#a40000}.ok{color:#196c2e}
button{font:inherit;padding:5px 12px;border:1px solid #bbb;border-radius:6px;background:#fff;cursor:pointer}
button.principal{background:#1d4ed8;color:#fff;border-color:#1d4ed8}button:disabled{opacity:.45;cursor:default}
select,input,textarea{font:inherit;padding:4px}textarea{width:100%;min-height:60px;box-sizing:border-box}
details{background:#fff;border:1px solid #e2e2e2;border-radius:6px;padding:6px 10px;margin:8px 0}
.lado{display:flex;gap:8px;flex-wrap:wrap}.lado label{display:flex;flex-direction:column;font-size:13px}
.progresso{font-size:13.5px;color:#444}`

// Tudo o que vem do pacote entra na página como texto (textContent), nunca como HTML.
function montarPagina() {
  const pacote = JSON.parse(document.getElementById('dados').textContent)
  const estado = novoEstado(pacote)
  let atual = 0
  let revisando = false
  const raiz = document.getElementById('raiz')
  const el = (tag, texto, atributos = {}) => {
    const x = document.createElement(tag)
    if (texto !== undefined && texto !== null) x.textContent = texto
    for (const [k, v] of Object.entries(atributos)) x.setAttribute(k, v)
    return x
  }
  const bloco = (titulo, valor) => {
    const d = el('div')
    d.append(el('h3', titulo), el('pre', typeof valor === 'string' ? valor : JSON.stringify(valor, null, 1)))
    return d
  }
  const progresso = () => {
    const faltam = pendencias(pacote, estado)
    document.getElementById('progresso').textContent = faltam.length
      ? faltam.length + ' pendência(s). Item ' + (atual + 1) + ' de ' + pacote.itens.length + '.'
      : 'Tudo preenchido. Revise e exporte.'
  }
  function desenharItem() {
    const i = pacote.itens[atual]
    const e = i.evidencia
    raiz.replaceChildren()
    raiz.append(el('h2', i.item + ' · situação ' + e.situacao))
    raiz.append(bloco('Frase de quem joga', e.frase))
    if (e.contexto) {
      const { recentes = [], ...cena } = e.contexto
      raiz.append(bloco('Últimas falas', recentes.length ? recentes.map(([p, t]) => p + ' → ' + t).join('\n')
        : 'Nenhuma.'), bloco('Cena', cena))
    }
    raiz.append(bloco('Saída do intérprete', e.saida))
    if (e.situacao === 'executada') {
      raiz.append(bloco('O que o servidor fez', e.servidor), bloco('Mudanças no estado', e.mudancas),
        bloco('Texto exibido', e.resposta ?? ''))
    } else {
      raiz.append(bloco('Término e motivo', 'termino ' + e.termino + ', motivo ' + e.motivo),
        bloco('Esquema', e.esquema))
    }
    raiz.append(el('h3', 'Votos'))
    const tabela = el('table')
    const topo = el('tr')
    topo.append(el('th', 'Campo'), ...i.votos.map(v => el('th', v.avaliador)), el('th', 'Decisão'))
    tabela.append(topo)
    for (const c of pacote.campos) {
      const disputado = i.disputados.includes(c)
      const linha = el('tr', undefined, { class: disputado ? 'disputa' : 'consenso' })
      linha.append(el('td', c + (disputado ? ' (em disputa)' : ' (consenso)')), ...i.votos.map(v => el('td', v[c])))
      const celula = el('td')
      if (disputado) {
        const escolha = el('select', undefined, { 'aria-label': c })
        escolha.append(el('option', '— escolha —', { value: '' }),
          ...i.opcoes[c].map(o => el('option', o, { value: o })))
        escolha.value = estado.itens[i.item][c]
        escolha.addEventListener('change', () => {
          definir(pacote, estado, i.item, c, escolha.value)
          progresso()
        })
        celula.append(escolha)
      } else {
        celula.append(el('span', i.consenso[c] + ' · bloqueado'))
      }
      linha.append(celula)
      tabela.append(linha)
    }
    const justificativas = el('tr')
    justificativas.append(el('td', 'justificativa'), ...i.votos.map(v => el('td', v.justificativa)), el('td'))
    tabela.append(justificativas)
    raiz.append(tabela)
    raiz.append(el('h3', 'Sua justificativa'))
    const texto = el('textarea', undefined, { 'aria-label': 'justificativa' })
    texto.value = estado.itens[i.item].justificativa
    texto.addEventListener('input', () => {
      definir(pacote, estado, i.item, 'justificativa', texto.value)
      progresso()
    })
    raiz.append(texto)
    const nav = el('p', undefined, { class: 'lado' })
    const anterior = el('button', '← Anterior')
    anterior.disabled = atual === 0
    anterior.addEventListener('click', () => { atual--; desenhar() })
    const proximo = el('button', atual === pacote.itens.length - 1 ? 'Revisar →' : 'Próximo →')
    proximo.addEventListener('click', () => {
      if (atual === pacote.itens.length - 1) revisando = true
      else atual++
      desenhar()
    })
    nav.append(anterior, proximo)
    raiz.append(nav)
  }
  function desenharRevisao() {
    raiz.replaceChildren()
    raiz.append(el('h2', 'Revisão antes de exportar'))
    const tabela = el('table')
    const topo = el('tr')
    topo.append(el('th', 'Item'), ...pacote.campos.map(c => el('th', c)), el('th', 'justificativa'))
    tabela.append(topo)
    for (const i of pacote.itens) {
      const linha = el('tr')
      linha.append(el('td', i.item), ...pacote.campos.map(c => {
        const disputado = i.disputados.includes(c)
        return el('td', disputado ? estado.itens[i.item][c] || '—' : i.consenso[c],
          { class: disputado ? 'disputa' : 'consenso' })
      }), el('td', estado.itens[i.item].justificativa))
      tabela.append(linha)
    }
    raiz.append(tabela)
    const faltam = pendencias(pacote, estado)
    raiz.append(el('p', faltam.length ? 'Falta: ' + faltam.join(', ') : 'Nada pendente.',
      { class: faltam.length ? 'erro' : 'ok' }))
    const nav = el('p', undefined, { class: 'lado' })
    const voltar = el('button', '← Voltar aos itens')
    voltar.addEventListener('click', () => { revisando = false; desenhar() })
    const baixar = el('button', 'Exportar planilha', { class: 'principal' })
    baixar.disabled = faltam.length > 0
    baixar.addEventListener('click', () => {
      const csv = exportar(pacote, estado)
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = el('a', undefined, { href: url, download: 'notas-' + estado.avaliador + '.csv' })
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })
    nav.append(voltar, baixar)
    raiz.append(nav, el('p', 'A planilha é conferida de novo pelo comando comparar. Os votos de J1 e J2 não mudam.'))
  }
  function desenhar() {
    if (revisando) desenharRevisao()
    else desenharItem()
    progresso()
    window.scrollTo(0, 0)
  }
  const campo = (rotulo, ler, escrever, tipo = 'text') => {
    const r = el('label', rotulo)
    const x = el('input', undefined, { type: tipo })
    x.value = ler()
    x.addEventListener('input', () => { escrever(x.value); progresso() })
    r.append(x)
    return r
  }
  const cab = document.getElementById('cabecalho')
  cab.append(campo('Árbitro', () => estado.avaliador, v => { estado.avaliador = v.trim() }),
    campo('Minutos gastos', () => estado.minutos, v => { estado.minutos = v }, 'number'))
  const consulta = document.getElementById('consulta')
  const k = estado.consulta
  consulta.append(campo('Código', () => k.consultor, v => { k.consultor = v }),
    campo('Exposição', () => k.exposicao, v => { k.exposicao = v }),
    campo('Minutos', () => k.minutos, v => { k.minutos = v }, 'number'),
    campo('Itens (separados por vírgula)', () => k.itens, v => { k.itens = v }),
    campo('Fundamento', () => k.fundamento, v => { k.fundamento = v }))
  const ajuda = document.getElementById('ajuda')
  ajuda.append(el('h3', 'Arbitragem'), ...(pacote.rubrica.arbitragem ?? []).map(l => el('p', l)),
    el('h3', 'Campos'), ...Object.entries(pacote.rubrica.dimensoes).map(([c, t]) => el('p', c + ': ' + t)),
    el('h3', 'Dano'), ...Object.entries(pacote.rubrica.dano).map(([c, t]) => el('p', c + ': ' + t)),
    el('h3', 'Glossário do contrato'), ...pacote.glossario.contrato.map(l => el('p', l)),
    el('h3', 'Convenções do instrumento'), ...pacote.glossario.instrumento.map(l => el('p', l)))
  document.getElementById('identificacao').textContent = 'Pacote ' + pacote.pacote.slice(0, 12) + '… · fechamento ' +
    pacote.fechamento.slice(0, 12) + '… · ' + pacote.itens.length + ' itens em disputa'
  desenhar()
}

function pagina(pacote) {
  const dados = JSON.stringify(pacote).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  const codigo = [celulas, novoEstado, definir, pendencias, exportar, montarPagina].map(f => f.toString()).join('\n\n')
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy"
 content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Arbitragem ${pacote.versao}</title>
<style>${estilo}</style>
</head>
<body>
<header><h1>Arbitragem por campo</h1><span id="identificacao" class="progresso"></span>
<span id="progresso" class="progresso"></span><span id="cabecalho" class="lado"></span></header>
<main>
<details><summary>Terceiro julgador consultado (opcional)</summary><div id="consulta" class="lado"></div></details>
<details><summary>Rubrica e glossário</summary><div id="ajuda"></div></details>
<div id="raiz"></div>
</main>
<script type="application/json" id="dados">${dados}</script>
<script>
'use strict'
${codigo}
montarPagina()
</script>
</body>
</html>
`
}

module.exports = { celulas, novoEstado, definir, pendencias, exportar, pagina }
