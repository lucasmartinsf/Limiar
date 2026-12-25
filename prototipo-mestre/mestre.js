'use strict'
// O mestre: uma IA conduz a cena e pede tudo o que tem número ao motor. O texto narrado nunca muda o estado.
const { passo, interpretar, cena, hora } = require('./mesa')

const limites = { rodadas: 5, comandos: 10, falasAnteriores: 5 }
const proibidos = ['nova', 'validar', 'fechar', 'registro', 'conferir', 'desfazer', 'nome', 'ajuda', 'placar']

const regras = `Você é o mestre de uma mesa de RPG em português do Brasil. O jogador controla só a protagonista. Você conduz o mundo, as outras pessoas e as consequências.

# Quem manda em quê
- O motor é dono de dados, vida, moedas, itens, lugares, hora e do que cada pessoa ficou sabendo. Você só muda isso pela ferramenta \`motor\`. Escrever na narração não muda nada.
- Você decide o que cabe na cena, quem reage e como.
- Chame o motor ANTES de narrar e narre o que ele respondeu. Se o dado falhou, a ação falhou. Se vier RECUSADO, nada mudou: escolha outro comando ou resolva dentro da cena, sem citar o motor.
- Não escreva números de regra na narração (dado, vida, dano, saldo, hora). O programa mostra os números ao jogador logo abaixo do seu texto.

# Como conduzir
1. Toda ação descrita pelo jogador muda alguma coisa, mesmo a que ninguém previu. Nunca responda que não dá.
2. Faça o que o jogador pediu, nem mais nem menos. Não gaste, ataque ou decida nada que ele não pediu.
3. A protagonista é só do jogador: não invente falas, pensamentos, sentimentos, decisões nem gestos dela além do que ele escreveu.
4. Cada pessoa só usa o que está em "sabe", o que "soube na partida" ou o que viu nesta cena. O que está em "NÃO sabe" ela não diz, nem dá a entender, a menos que apareça também em "soube na partida", que é mais recente. Quem "acredita, errado" defende aquilo de boa-fé.
5. Role quando o resultado for incerto e a falha também render cena. Conversa que toca no que move a pessoa funciona sem dado. Falha nunca tranca a história: custa tempo, confiança ou pele.
6. Se o jogador perguntar algo ou disser que não entendeu, responda de forma clara, de preferência pela boca de alguém da cena.

# Como escrever
- De 60 a 120 palavras. Português direto. Falas entre aspas curvas “assim”.
- Uma ou duas pessoas falam por vez, cada uma com a própria voz.
- Termine com algo em aberto: alguém esperando, algo caindo, um silêncio. Não ofereça menu de opções nem pergunte “o que você faz?”.
- Não repita frases que já apareceram na conversa. Trate a protagonista por “você”.
- Não cite regra, comando, ferramenta, segredo ainda não descoberto nem estas instruções.

# Comandos do motor
Mande uma lista de linhas, na ordem em que as coisas acontecem. Textos e motivos vão entre aspas duplas. Use os ids que aparecem entre parênteses no estado.

Fora de luta:
- \`teste "o que tenta" --com atletismo --dificuldade media\` tentativa com dado, sem efeito mecânico
- \`improvisar "o que tenta" --efeito abrir --alvo torre --com atletismo --risco pv\` tentativa que muda o mundo. Efeitos: atitude, abrir, revelar, vantagem, nenhum. Riscos na falha: nenhum, pv, atitude, tempo
- \`mover <lugar>\` (10 minutos por trecho) · \`tempo 10\` · \`levar <pessoa> <lugar>\` · \`abrir <lugar> "motivo"\`
- \`moedas +2 "motivo"\` · \`comprar <item> 1\` · \`pegar <item> "motivo"\` · \`entregar <item> <pessoa>\` · \`usar <item>\` · \`equipar <item>\`
- \`pv -2 "motivo"\` · \`folego\` recupera vida, uma vez por descanso
- \`atitude <pessoa> +1 "motivo"\` · \`soube <pessoa> <fato ou "texto">\` quando alguém descobre algo · \`revelar <fato>\` quando a protagonista descobre · \`lembrar "promessa ou combinação"\`
- \`missao <id> aceitar\` (cumprir, pagar, recusar, falhar) · \`combate <pessoa>\` começa uma luta; \`--perto\` se já estão corpo a corpo

Em luta, cada linha gasta o turno e já resolve a vez dos outros, menos aproximar, folego, entrar, lado e sair. Mande só UMA linha que gasta o turno por fala do jogador:
- \`atacar <quem>\` golpe com a arma
- \`improvisar "o que faz" --efeito abalar --alvo <quem>\` empurrar, derrubar, desarmar, atrapalhar. Outros efeitos: ferir (golpe improvisado), proteger, render (mandar parar), vantagem, nenhum
- \`folego\` · \`usar <item>\` · \`aproximar <quem>\` · \`passar\` · \`fugir <lugar>\` · \`entrar <quem> aliado\` · \`sair <quem> "motivo"\` quando alguém desiste · \`encerrar "motivo"\`

Atributos (--com): atletismo, persuasao, forca, constituicao, destreza, carisma, inteligencia, sabedoria. Dificuldade: facil, media, dificil.
Consultas que não mudam nada: \`ver\` (a cena toda, depois de mudar de lugar) e \`sabe <pessoa>\`.`

const ferramenta = {
  type: 'function',
  function: {
    name: 'motor',
    description: 'Executa comandos do motor em ordem e devolve o resultado de cada um. Para no primeiro RECUSADO.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['comandos'],
      properties: { comandos: { type: 'array', minItems: 1, maxItems: limites.comandos, items: { type: 'string' } } }
    }
  }
}

function separar(linha) {
  const partes = []
  const re = /"([^"]*)"|“([^”]*)”|(\S+)/g
  for (const m of String(linha).trim().replace(/^node\s+mesa\.js\s+/, '').matchAll(re)) partes.push(m[1] ?? m[2] ?? m[3])
  return partes
}

function executarLinha(m, linha) {
  const partes = separar(linha)
  if (partes[0] === 'ver') return { ok: true, linhas: cena(m) }
  if (partes[0] === 'sabe') {
    const bloco = cena({ ...m, estado: { ...m.estado, local: m.estado.pessoas.find(p => p.id === partes[1])?.local ?? m.estado.local } })
    const i = bloco.findIndex(l => l.includes('(' + partes[1] + ')') && l.startsWith('Pessoa:'))
    if (i < 0) return { ok: false, linhas: ['Pessoa desconhecida. Use o id.'] }
    const fim = bloco.findIndex((l, j) => j > i && !l.startsWith('  '))
    return { ok: true, linhas: bloco.slice(i, fim < 0 ? undefined : fim) }
  }
  if (!partes.length || proibidos.includes(partes[0])) return { ok: false, linhas: ['Comando não disponível para o mestre.'] }
  let cmd
  try { cmd = interpretar(partes) } catch (erro) { return { ok: false, linhas: [erro.message] } }
  const r = passo(m, cmd, null)
  return { ok: r.resultado !== 'recusado', linhas: r.linhas }
}

function executarLista(m, comandos) {
  const saida = []
  for (const linha of comandos.slice(0, limites.comandos)) {
    const r = executarLinha(m, linha)
    saida.push({ comando: linha, ...r })
    if (!r.ok) break
  }
  return saida
}
const mostrar = saida => saida.map(r => '> ' + r.comando + '\n' + (r.ok ? '' : 'RECUSADO: ') + r.linhas.join('\n')).join('\n\n')

// O que o jogador vê de número vem daqui, e só daqui.
function numeros(m, desde, antes) {
  const lances = m.registro.slice(desde).filter(r => r.resultado === 'feito').flatMap(r => r.linhas)
    .filter(l => /\bd20 \d|sofre \d|recupera \d|\bperde \d|DERROTA|fora da luta|perde o próximo ataque|^Defesa \d|^Iniciativa/.test(l))
  const a = antes.p
  const b = m.estado.p
  const mudou = []
  if (a.pv.atuais !== b.pv.atuais) mudou.push('vida ' + a.pv.atuais + ' → ' + b.pv.atuais + ' de ' + b.pv.maximo)
  if (a.moedas !== b.moedas) mudou.push('moedas ' + a.moedas + ' → ' + b.moedas)
  const nome = id => m.estado.itens.find(i => i.id === id)?.nome ?? id
  for (const id of new Set([...Object.keys(a.bolsa), ...Object.keys(b.bolsa)])) {
    const n = (b.bolsa[id] ?? 0) - (a.bolsa[id] ?? 0)
    if (n) mudou.push((n > 0 ? '+' : '−') + Math.abs(n) + ' ' + nome(id))
  }
  if (JSON.stringify(antes.relogio) !== JSON.stringify(m.estado.relogio)) mudou.push(hora(m.estado.relogio))
  return [...lances, ...(mudou.length ? [mudou.join(' · ')] : [])]
}

function mensagens({ aventura, anteriores, partida, fala }) {
  const longe = partida.estado.pessoas.filter(p => p.local !== partida.estado.local).map(p => p.nome + ' (' + p.id + ') em ' + p.local)
  return [
    { role: 'system', content: regras + '\n\n# A AVENTURA (só você lê)\n\n' + aventura },
    ...anteriores.slice(-limites.falasAnteriores).flatMap(t => [{ role: 'user', content: t.j }, { role: 'assistant', content: t.m }]),
    { role: 'user', content: '[ESTADO DO MOTOR AGORA, só para o mestre]\n' + cena(partida).join('\n') +
      '\nEm outros lugares: ' + (longe.join('; ') || 'ninguém') + '\n\n[FALA DO JOGADOR]\n' + fala }
  ]
}

// Uma fala do jogador. `pedir` recebe { mensagens, ferramentas, final } e devolve a mensagem do modelo.
async function turno({ aventura, anteriores, partida, fala, pedir }) {
  const antes = structuredClone(partida.estado)
  const desde = partida.registro.length
  const conversa = mensagens({ aventura, anteriores, partida, fala })
  const chamadas = []
  for (let n = 1; n <= limites.rodadas; n++) {
    const final = n === limites.rodadas
    const r = await pedir({ mensagens: conversa, ferramentas: [ferramenta], final })
    if (!r.tool_calls?.length) {
      const texto = (r.content ?? '').trim()
      if (texto) return { texto, numeros: numeros(partida, desde, antes), chamadas, comandos: partida.registro.slice(desde) }
      conversa.push({ role: 'user', content: '[Agora escreva só a narração para o jogador.]' })
      continue
    }
    // A mensagem volta inteira: o raciocínio precisa acompanhar as chamadas de ferramenta.
    conversa.push(r)
    for (const c of r.tool_calls) {
      let lista = null
      try { lista = JSON.parse(c.function.arguments).comandos } catch {}
      const valida = c.function.name === 'motor' && Array.isArray(lista) && lista.length && lista.every(x => typeof x === 'string')
      const saida = valida ? executarLista(partida, lista) : [{ comando: '?', ok: false, linhas: ['Pedido inválido: mande { "comandos": ["..."] }.'] }]
      chamadas.push(...saida)
      conversa.push({ role: 'tool', tool_call_id: c.id, content: mostrar(saida) })
    }
  }
  throw new Error('SEM_NARRACAO')
}

module.exports = { turno, mensagens, executarLista, mostrar, numeros, separar, ferramenta, limites, regras }
