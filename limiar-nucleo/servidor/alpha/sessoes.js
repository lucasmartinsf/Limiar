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
const { propor, confirmar, semEfeito } = require('./revisao')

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

// ALPHA.A3. A parada pedida durante a espera do intérprete pode chegar depois de uma resposta direta, que não mudou
// nada no jogo. Ela vale se todo registro posterior à revisão vista por quem joga for uma resposta direta.
function soDiretas(s, revisao) {
  const diretas = new Set((s.diretas ?? []).map(([operacao]) => operacao))
  const depois = JSON.parse(s.save).diario.slice(revisao)
  return revisao > 0 && depois.length > 0 && depois.every(r => diretas.has(r.operacao))
}

// ALPHA.A7. Cada chamada ao intérprete deixa em `s.leituras` a frase, as etapas validadas pelo contrato (null se não
// houve resposta válida) e o desfecho de cada cartão. Fica só na sessão local: `mostrar`, o contexto do intérprete e o
// save não a leem. `s.tentativas` continua sem conteúdo. Nunca guardar aqui o erro ou a resposta bruta do provedor.
function guardar(s, operacao, texto, resposta) {
  const leitura = { operacao, texto, passos: resposta ? listar(resposta) : null,
    excedente: resposta ? resposta.excedente : null, desfechos: [] }
  s.leituras = [...(s.leituras ?? []), leitura]
  if (!resposta) anotar(s, { operacao, ordem: 1 }, 'falha')
}

// Botões, aceites de pagamento e o "Sim" local têm operação própria, sem leitura; sessões antigas não têm a lista.
function anotar(s, { operacao, ordem }, desfecho, resultado) {
  const leitura = s.leituras?.find(l => l.operacao === operacao)
  leitura?.desfechos.push({ ordem, desfecho, ...(resultado && { resultado }) })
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
    const visiveis = diario.flatMap((r, i) => r.interacao && !ocultas.has(r.operacao) ? [[i + 1, r.operacao]] : [])
    // ALPHA.A3. A linha de leitura da resposta direta fica fora do diário da campanha, só na tela Alpha.
    const diretas = new Map(s.diretas ?? [])
    if (visiveis.length === visao.chat.length) {
      visao.chat.forEach((entrada, i) => {
        const [revisao, operacao] = visiveis[i]
        entrada.revisaoAlpha = revisao
        if (diretas.has(operacao)) entrada.entendidoAlpha = diretas.get(operacao)
      })
    }
    return {
      ...visao, versao: s.versao, parada: s.parada, pendente,
      ...(s.parada && { resumo: {
        duracaoMs: s.playtest?.duracaoMs ?? null,
        recusadas: s.playtest?.recusadas ?? null,
        diretas: s.playtest ? s.playtest.diretas ?? 0 : null,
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
      playtest: { inicio: Date.now(), recusadas: 0, bloqueios: 0, diretas: 0 },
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
      guardar(s, operacao, texto, resposta)
      // Parar durante a espera preserva o recibo, mas nunca oferece a resposta tardia.
      const atual = disco.ler(c.id)
      if (atual.parada) {
        Object.assign(s, atual, { tentativas: s.tentativas, leituras: s.leituras })
        if (resposta) anotar(s, plano, 'parada')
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
    if (plano.ordem === 1 && !plano.manual && !plano.aceite && !plano.resposta && semEfeito(a, c, plano)) {
      return disco.exclusivo(c.id, () => direta(s, c, plano, operacao))
    }
  }

  // ALPHA.A3. Fora da trava ficou só o intérprete. Sob a trava, a sessão gravada precisa ser a da reserva e a
  // campanha, a mesma revisão da prévia; a prévia é refeita e a etapa, confirmada com o mesmo registro que o cartão
  // geraria. Se algo mudou, a mesa adota a sessão atual e mostra o cartão, sem nova inferência nem nova reserva.
  // Em todos os casos, o recibo da chamada é gravado aqui, sob a trava.
  async function direta(s, c, plano, operacao) {
    const atual = disco.ler(c.id)
    const a = motor(atual).aventura
    if (atual.versao !== s.versao || atual.parada) {
      const registro = s.operacoes.at(-1)
      Object.assign(s, atual, { tentativas: s.tentativas, leituras: s.leituras,
        operacoes: [...atual.operacoes, registro] })
      if (s.parada) anotar(s, plano, 'parada')
      if (!s.parada && !s.pendente) s.pendente = propor(a, await motor(s).carregar(c.id), plano)
    } else {
      const jogo = motor(s)
      const agora = await jogo.carregar(c.id)
      const leitura = agora.revisao === c.revisao && semEfeito(a, agora, plano)
      if (leitura) {
        const cartao = propor(a, agora, plano)
        s.pendente = cartao
        try {
          const resultado = await confirmar(jogo, agora, s, { operacao })
          anotar(s, plano, 'direta', resultado)
          s.diretas = [...(s.diretas ?? []), [operacao, leitura]]
          if (s.playtest) s.playtest.diretas = (s.playtest.diretas ?? 0) + 1
        } catch (erro) {
          // O motor só grava no fim; um conflito deixa a campanha intacta e devolve o cartão.
          if (!(erro instanceof ErroOperacao) || erro.status !== 409) throw erro
          s.pendente = cartao
        }
      }
    }
    disco.gravar(s)
    return true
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
    verificar(c.revisao === p.revisao || (rota === 'parar' && soDiretas(s, p.revisao)))
    verificar(rota === 'parar' || s.versao === p.versao)
    s.operacoes.push({ id: p.operacao, digest })
    s.erro = null
    if (rota === 'parar') {
      s.parada = true
      if (s.playtest) {
        const duracao = Date.now() - s.playtest.inicio
        s.playtest.duracaoMs = duracao >= 0 ? duracao : null
      }
      if (s.pendente) anotar(s, s.pendente.plano, 'parada')
      s.pendente = s.depois = null
    } else if (rota === 'aprovar' || rota === 'cancelar') {
      verificar(s.pendente && s.pendente.id === p.proposta, 'proposta_vencida')
      const { plano } = s.pendente
      if (rota === 'cancelar') {
        if (s.playtest) s.playtest.recusadas++
        s.pendente = null
        anotar(s, plano, 'cancelada')
      } else anotar(s, plano, 'confirmada', await confirmar(jogo, c, s, p))
    } else {
      verificar(!s.pendente, 'proposta_vencida')
      verificar(s.tentativas.at(-1)?.status !== 'RESERVADA', 'reserva_pendente')
      if (rota === 'desfazer') {
        await jogo.desfazer(id, { operacao: p.operacao, revisao: c.revisao })
        s.depois = null
      } else if (await preparar(s, jogo, c, p)) return mostrar(s)
    }
    disco.gravar(s)
    return mostrar(s)
  }

  return { criar, executar, menu, carregar: async id => mostrar(disco.ler(id)) }
}

module.exports = { servico }
