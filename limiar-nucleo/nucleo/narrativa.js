'use strict'

const acoes = require('./acoes')
const { aplicar } = require('./eventos')
const { presentes } = require('./estado')
const { nomeOferta } = require('./referencias')
const { congelar } = require('./integridade')

// Contrato narrador-06p. Projeção pura de uma confirmação já aplicada: aventura, estado anterior e registro
// confirmado (interação, eventos e rolagens). Cada campo é montado por allowlist; nada do estado é copiado inteiro.
const versao = 'narrador-06p'
const historico = { interacoes: 3, pedido: 160, texto: 240 }
const pericias = { persuasao: 'persuasão' }
const recursos = { folego: 'fôlego' }

class NaoRepresentavel extends Error {}

function exigirFato(condicao, motivo) {
  if (!condicao) throw new NaoRepresentavel(motivo)
}

function cortar(texto, limite) {
  const s = String(texto ?? '')
  return s.length > limite ? s.slice(0, limite - 1) + '…' : s
}

function adversarios(a, e) {
  if (!e.combate) return []
  return a.encontros[e.combate.encontro].inimigos.map(({ id, nome }) => {
    const { pv, distancia } = e.combate.inimigos[id]
    return { nome, derrotado: !pv, distancia }
  })
}

const nomeLugar = (a, id) => a.locais.find(l => l.id === id).nome
const nomeInimigo = (a, id) => Object.values(a.encontros).flatMap(m => m.inimigos).find(i => i.id === id).nome

// A descrição só acompanha cenas que a interface mostra: a de origem, antes da ação, e a final, depois dela.
// Cenas intermediárias ficam sem descrição, para não revelar texto autoral que ninguém viu (ex.: a toca).
function cena(a, e, visivel) {
  const local = a.locais.find(l => l.id === e.personagem.local)
  return {
    lugar: local.nome, descricao: visivel ? acoes.descricao(a, e) : null,
    presentes: presentes(e).map(n => {
      const { nome, papel } = a.npcs.find(p => p.id === n.id)
      return { nome, papel }
    }),
    adversarios: adversarios(a, e), fatos: []
  }
}

function etapasDe(registro) {
  const { interacao, eventos, rolagens } = registro
  const etapas = interacao.etapas ?? [{
    tipo: registro.acao?.tipo ?? 'acao', resultado: interacao.resultado, eventos: eventos.length,
    rolagens: rolagens.length
  }]
  const soma = campo => etapas.reduce((n, x) => n + x[campo], 0)
  exigirFato(soma('eventos') === eventos.length && soma('rolagens') === rolagens.length, 'etapas_inconsistentes')
  return etapas
}

// Fatos públicos de uma etapa, na ordem dos eventos. O ator vem do turno ativo no estado anterior a cada evento;
// golpes casam a rolagem `ataque.<ator>` com o gasto da ação. O que não é derivável fica nulo.
function relatar(a, inicial, { registro, protagonista, n, eventos, dados, cenas }) {
  const lia = inicial.personagem.id
  const nome = id => id === lia ? protagonista : nomeInimigo(a, id)
  let estado = inicial
  const ataques = dados.filter(r => r.chave.startsWith('ataque.'))
  exigirFato(dados.every(r => r.chave.startsWith('ataque.') || r.chave.startsWith('iniciativa.') ||
    r.chave === a.entrada.persuasao.pericia), 'rolagem_desconhecida')
  let golpe = null
  const registrar = fato => {
    const registrado = { etapa: n, ...fato }
    cenas.at(-1).fatos.push(registrado)
    return registrado
  }
  for (const evento of eventos) {
    const depois = aplicar(a, estado, evento)
    const anterior = golpe
    golpe = null
    const c = estado.combate
    const ativo = c && c.ordem[c.turno].id
    switch (evento.tipo) {
      case 'mover':
        registrar({ tipo: 'deslocamento', de: nomeLugar(a, estado.personagem.local), para: nomeLugar(a, evento.local) })
        estado = depois
        cenas.push(cena(a, estado, false))
        continue
      case 'descobrir':
        registrar({ tipo: 'descoberta', lugar: nomeLugar(a, evento.local) })
        break
      case 'iniciarCombate':
        registrar({ tipo: 'combate', ordem: depois.combate.ordem.map(o => nome(o.id)) })
        cenas.at(-1).adversarios = adversarios(a, depois)
        break
      case 'aproximar':
        exigirFato(ativo === lia || ativo === evento.inimigo, 'ator_indefinido')
        registrar(ativo === lia
          ? { tipo: 'aproximacao', ator: protagonista, alvo: nome(evento.inimigo), pes: evento.pes }
          : { tipo: 'aproximacao', ator: nome(ativo), alvo: protagonista, pes: evento.pes })
        break
      case 'gastar':
        if (evento.parte !== 'acao') break
        if (ataques[0]?.chave === 'ataque.' + ativo) {
          const [rolagem] = ataques.splice(0, 1)
          // Lia só ataca adversários vivos: com um único vivo, o alvo é derivável mesmo sem acerto.
          const vivos = adversarios(a, estado).filter(x => !x.derrotado)
          const alvo = ativo !== lia ? protagonista : vivos.length === 1 ? vivos[0].nome : null
          golpe = registrar({ tipo: 'ataque', ator: nome(ativo), alvo, face: rolagem.faces[0], resultado: 'erro' })
        } else if (ativo === lia) {
          registrar({ tipo: 'turnoEncerrado', ator: protagonista })
        }
        break
      case 'danoInimigo':
        exigirFato(anterior?.ator === protagonista, 'golpe_sem_ataque')
        Object.assign(anterior, { alvo: nome(evento.id), resultado: 'acerto', dano: evento.dano,
          derrotado: !depois.combate.inimigos[evento.id].pv })
        break
      case 'pv':
        if (c && evento.delta < 0) {
          exigirFato(anterior && anterior.ator !== protagonista, 'golpe_sem_ataque')
          Object.assign(anterior, { resultado: 'acerto', dano: -evento.delta })
        } else {
          const { atuais, maximo } = depois.personagem.pv
          registrar({ tipo: 'pv', delta: evento.delta, atuais, maximo })
        }
        break
      case 'recurso':
        exigirFato(Object.hasOwn(recursos, evento.recurso), 'recurso_desconhecido')
        registrar({ tipo: 'recurso', recurso: recursos[evento.recurso], delta: evento.delta })
        break
      case 'proximoTurno':
      case 'encontro':
        break
      case 'encerrarCombate': {
        const { resgate } = a.encontros[c.encontro].derrota
        registrar(estado.personagem.pv.atuais ? { tipo: 'vitoria' }
          : { tipo: 'derrota', resgate: a.npcs.find(p => p.id === resgate).nome })
        break
      }
      case 'missao': {
        const m = a.missoes[evento.id]
        if (evento.estado !== m.oferta.de) registrar({ tipo: 'missao', nome: m.nome, fase: evento.estado })
        break
      }
      case 'moedas':
        registrar({ tipo: 'moedas', delta: evento.delta, saldo: depois.personagem.dinheiro.moedas })
        break
      case 'inventario': {
        const quantidade = depois.personagem.inventario.find(i => i.id === evento.item)?.quantidade ?? 0
        const { nome: item } = a.itens.find(i => i.id === evento.item)
        registrar({ tipo: 'item', nome: item, delta: evento.delta, quantidade })
        break
      }
      case 'direito':
        exigirFato(evento.id === a.descanso.consumirDireito, 'direito_desconhecido')
        registrar({ tipo: 'hospedagem', paga: evento.valor })
        break
      case 'avancarRelogio':
        registrar({ tipo: 'tempo', minutos: evento.minutos })
        break
      case 'flag': {
        const { persuasao, suborno } = a.entrada
        if (evento.id === persuasao.tentativa.flag) break
        exigirFato([persuasao.sucesso.flag, suborno.concede.flag].includes(evento.id), 'flag_privada')
        registrar({ tipo: 'entrada', autorizada: evento.valor })
        break
      }
      case 'pendencia': {
        if (evento.valor) {
          exigirFato(Object.hasOwn(pericias, evento.valor.tipo), 'teste_desconhecido')
          registrar({ tipo: 'teste', estado: 'pendente', pericia: pericias[evento.valor.tipo] })
          break
        }
        const teste = registro.interacao.teste
        registrar(teste ? { tipo: 'teste', estado: 'resolvido', face: teste.face, bonus: teste.bonus,
          total: teste.total, sucesso: teste.sucesso } : { tipo: 'teste', estado: 'cancelado' })
        break
      }
      default:
        throw new NaoRepresentavel('evento_desconhecido')
    }
    estado = depois
  }
  exigirFato(!ataques.length, 'rolagem_sem_ataque')
  return estado
}

function projetar(a, { antes, registro, chat, protagonista }) {
  const { interacao } = registro
  exigirFato(typeof interacao?.texto === 'string' && interacao.texto.trim(), 'sem_interacao')
  const etapas = etapasDe(registro)
  const cenas = [cena(a, antes, true)]
  let e = antes
  let ev = 0
  let ro = 0
  for (const [i, etapa] of etapas.entries()) {
    const eventos = registro.eventos.slice(ev, ev += etapa.eventos)
    const dados = registro.rolagens.slice(ro, ro += etapa.rolagens)
    e = relatar(a, e, { registro, protagonista, n: i + 1, eventos, dados, cenas })
  }
  cenas.at(-1).descricao = acoes.descricao(a, e)
  const p = e.personagem
  return {
    versao, origem: typeof registro.acao?.texto === 'string' ? 'texto' : 'botao',
    pedido: interacao.pedido, resultado: interacao.resultado, referencia: interacao.texto,
    etapas: etapas.map((x, i) => ({ etapa: i + 1, acao: x.tipo, resultado: x.resultado })),
    cenas,
    proposta: interacao.termos?.map(t => ({
      oferta: nomeOferta(a, a.comercio.ofertas.find(o => o.id === t.oferta)), quantidade: t.quantidade, total: t.total
    })) ?? null,
    pendente: e.pendencia ? pericias[e.pendencia.tipo] ?? 'teste' : null,
    lia: { pv: { atuais: p.pv.atuais, maximo: p.pv.maximo }, moedas: p.dinheiro.moedas },
    historico: chat.slice(-historico.interacoes).map(x => ({
      pedido: cortar(x.pedido, historico.pedido), texto: cortar(x.texto, historico.texto)
    }))
  }
}

// Devolve { contexto } ou { contexto: null, motivo }. Nunca altera as entradas. O motor nomeia a protagonista
// como Lia nos textos; a borda pode informar o nome da ficha.
function projetarNarrativa(a, confirmacao) {
  try {
    const { antes, registro, chat = [], protagonista = 'Lia' } = confirmacao ?? {}
    exigirFato(antes && registro, 'sem_registro')
    return { contexto: congelar(structuredClone(projetar(a, { antes, registro, chat, protagonista }))), motivo: null }
  } catch (erro) {
    return { contexto: null, motivo: erro instanceof NaoRepresentavel ? erro.message : 'inconsistente' }
  }
}

module.exports = { projetarNarrativa, versao, historico }
