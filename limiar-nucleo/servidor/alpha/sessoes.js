'use strict'

const { hash, idValido } = require('../arquivos')
const { ErroOperacao } = require('../campanhas')
const { projetar } = require('../http')
const { campos, inteiro, exigir } = require('../../nucleo/integridade')
const { listar } = require('../../nucleo/etapas')
const { aceiteTextual } = require('../../nucleo/jogada')
const acoes = require('../../nucleo/acoes')
const { motor } = require('./disco')
const { extrato, reservar, consultar, telemetria } = require('./orcamento')
const { propor, confirmar } = require('./revisao')

const extras = {
  criar: ['perfil', 'autorizar'], texto: ['texto'], acao: ['acao'], pendencia: ['acao'],
  aprovar: ['proposta'], cancelar: ['proposta'], parar: [], desfazer: []
}

// A campanha não muda em nenhuma falha: nenhuma prévia é criada e o rascunho fica com quem joga.
const intacta = 'Nada mudou na campanha.'
const falhas = {
  TIMEOUT: 'O intérprete não respondeu a tempo. ' + intacta + ' A reserva fica retida. Reenvie quando quiser.',
  RATE_LIMIT: 'Limite de taxa do provedor (HTTP 429). ' + intacta + ' A reserva fica retida. Aguarde e reenvie.',
  PROVIDER_5XX: 'Provedor indisponível (HTTP 5xx). ' + intacta + ' A reserva fica retida. Aguarde e reenvie.',
  INVALID: 'O intérprete devolveu uma resposta inválida. ' + intacta + ' Reformule ou use os botões.',
  TRUNCADO: 'A resposta do intérprete foi truncada pelo limite de saída. ' + intacta + ' Reformule ou use os botões.'
}
const semRecibo = 'Falha do provedor sem recibo nem classificação segura. ' + intacta +
  ' A reserva fica retida e a sessão, bloqueada, até reconciliar com o provedor.'

function validar(rota, p) {
  try {
    exigir(Object.hasOwn(extras, rota))
    campos(p, ['operacao', 'revisao', 'versao', ...extras[rota]])
    exigir(typeof p.operacao === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(p.operacao))
    inteiro(p.revisao)
    inteiro(p.versao)
    if (rota === 'criar') exigir(!p.versao && !p.revisao && p.autorizar === true)
    if (rota === 'texto') exigir(typeof p.texto === 'string' && p.texto.trim() && p.texto.length <= 500)
    if (['acao', 'pendencia'].includes(rota)) acoes.validar(p.acao, rota === 'pendencia')
  } catch {
    throw new ErroOperacao(400, 'pedido_invalido')
  }
}

function verificar(condicao, motivo = 'revisao_divergente') {
  if (!condicao) throw new ErroOperacao(409, motivo)
}

function contexto(a, c) {
  const percurso = c.percurso
  const id = percurso.length > 1 ? percurso[0] : a.inicio.local
  const origem = percurso.length ? { id, nome: a.locais.find(l => l.id === id).nome } : null
  return { ...projetar(a, { ...c, chat: c.chat.slice(-3) }), origem }
}

function servico(disco, politica, mock) {
  function menu() {
    const perfis = politica.opcoes.map(perfil => extrato({
      perfil, assinatura: politica.assinatura, tentativas: []
    }, politica))
    return { campanhas: disco.listar(), perfis }
  }

  async function mostrar(s) {
    const jogo = motor(s)
    const c = await jogo.carregar(s.id)
    const pendente = s.pendente && { id: s.pendente.id, ...s.pendente.resumo }
    const ultima = s.tentativas.at(-1)
    const visao = projetar(jogo.aventura, c)
    // Só a tela Alpha recebe o número permanente de cada interação. Desfazer pode ocultar várias.
    const { diario } = JSON.parse(s.save)
    const ocultas = new Set(diario.filter(r => r.tipo === 'desfazer').flatMap(r => [r.alvo, ...(r.ocultas ?? [])]))
    const revisoes = diario.flatMap((r, i) => r.interacao && !ocultas.has(r.operacao) ? [i + 1] : [])
    if (revisoes.length === visao.chat.length) {
      visao.chat.forEach((entrada, i) => { entrada.revisaoAlpha = revisoes[i] })
    }
    return {
      ...visao, versao: s.versao, parada: s.parada, pendente,
      ...(s.parada && { resumo: {
        duracaoMs: s.playtest?.duracaoMs ?? null,
        recusadas: s.playtest?.recusadas ?? null,
        bloqueios: s.playtest?.bloqueios ?? null
      } }),
      orcamento: extrato(s, politica), erroAlpha: s.erro, telemetria: telemetria(s),
      ultima: ultima && { status: ultima.falha ?? ultima.status, http: ultima.http ?? null, ms: ultima.ms, tokens: ultima.tokens,
        custo: ultima.custo === null ? null : ultima.custo / 1e9, modeloReal: ultima.modeloReal ?? null }
    }
  }

  async function criar(p) {
    validar('criar', p)
    const perfil = politica.opcoes.find(x => x.contrato === p.perfil)
    verificar(perfil && politica.vigente(), 'configuracao_invalida')
    const s = {
      autorizacao: politica.autorizacao, assinatura: politica.assinatura, perfil, tentativas: [],
      playtest: { inicio: Date.now(), recusadas: 0, bloqueios: 0 },
      operacoes: [], pendente: null, depois: null, parada: false, erro: null
    }
    const operacao = hash(JSON.stringify(['alpha', politica.assinatura, p.operacao]))
    const c = await motor(s).criar({ operacao, revisao: 0 })
    s.id = c.id
    try {
      disco.gravar(s)
    } catch (erro) {
      if (!(erro instanceof ErroOperacao) || !disco.listar().includes(s.id)) throw erro
      const anterior = disco.ler(s.id)
      verificar(anterior.perfil.contrato === p.perfil, 'identificador_incompativel')
      return mostrar(anterior)
    }
    return mostrar(s)
  }

  async function preparar(s, jogo, c, p) {
    const { acao, texto, operacao } = p
    const a = jogo.aventura
    let plano = { operacao, ordem: 1 }
    if (acao?.tipo === 'confirmar' || (c.proposta && texto && aceiteTextual(texto))) {
      verificar(c.proposta && (!acao || c.proposta.id === acao.proposta), 'proposta_vencida')
      const depois = s.depois?.oferta === c.proposta.id ? s.depois.proxima : null
      plano.aceite = c.proposta.id
      plano.texto = depois?.texto ?? texto ?? 'Confirmar pagamento'
      plano.passos = [{ tipo: 'confirmar' }, ...(depois?.passos ?? [])]
    } else if (c.pergunta && texto && aceiteTextual(texto)) {
      // ALPHA.A2. Responde à pergunta da revisão atual sem consultar o intérprete. A etapa passa pela revisão.
      plano = { ...plano, texto, passos: [c.pergunta.etapa], resposta: c.pergunta.id }
    } else if (acao) {
      plano = { ...plano, manual: true, texto: acao.tipo, passos: [acao] }
    } else {
      if (!reservar(s, politica, operacao)) {
        if (s.playtest) s.playtest.bloqueios++
        s.erro = s.ultimoBloqueio.motivo
        return
      }
      disco.gravar(s)
      const resposta = await consultar(s, contexto(a, c), texto, mock)
      // Parar durante a espera preserva o recibo, mas nunca oferece a resposta tardia.
      const atual = disco.ler(c.id)
      if (atual.parada) {
        Object.assign(s, atual, { tentativas: s.tentativas })
        return
      }
      if (!resposta) {
        const t = s.tentativas.at(-1)
        s.erro = t.custo === null && !t.operacional ? semRecibo : falhas[t.falha ?? t.status] ??
          'Falha do intérprete. ' + intacta + ' Confira o orçamento antes de um novo pedido.'
        return
      }
      plano = { ...plano, texto, passos: listar(resposta), excedente: resposta.excedente }
    }
    s.pendente = propor(a, c, plano)
  }

  async function executar(id, rota, p) {
    if (!idValido(id) || rota === 'criar') throw new ErroOperacao(400, 'pedido_invalido')
    validar(rota, p)
    // A trava cobre a leitura, a nova validação e o commit. O CAS cobre outros processos.
    const aplicar = () => decidir(id, rota, p)
    return rota === 'aprovar' ? disco.exclusivo(id, aplicar) : aplicar()
  }

  async function decidir(id, rota, p) {
    const s = disco.ler(id)
    const digest = hash(JSON.stringify([rota, p]))
    const anterior = s.operacoes.find(o => o.id === p.operacao)
    if (anterior) {
      verificar(digest === anterior.digest, 'identificador_incompativel')
      return mostrar(s)
    }
    verificar(!s.parada, 'sessao_encerrada')
    const jogo = motor(s)
    const c = await jogo.carregar(id)
    verificar(c.revisao === p.revisao && (rota === 'parar' || s.versao === p.versao))
    s.operacoes.push({ id: p.operacao, digest })
    s.erro = null
    if (rota === 'parar') {
      s.parada = true
      if (s.playtest) {
        const duracao = Date.now() - s.playtest.inicio
        s.playtest.duracaoMs = duracao >= 0 ? duracao : null
      }
      s.pendente = s.depois = null
    } else if (rota === 'aprovar' || rota === 'cancelar') {
      verificar(s.pendente && s.pendente.id === p.proposta, 'proposta_vencida')
      if (rota === 'cancelar') {
        if (s.playtest) s.playtest.recusadas++
        s.pendente = null
      } else await confirmar(jogo, c, s, p)
    } else {
      verificar(!s.pendente, 'proposta_vencida')
      verificar(s.tentativas.at(-1)?.status !== 'RESERVADA', 'reserva_pendente')
      if (rota === 'desfazer') {
        await jogo.desfazer(id, { operacao: p.operacao, revisao: c.revisao })
        s.depois = null
      } else await preparar(s, jogo, c, p)
    }
    disco.gravar(s)
    return mostrar(s)
  }

  return { criar, executar, menu, carregar: async id => mostrar(disco.ler(id)) }
}

module.exports = { servico }
