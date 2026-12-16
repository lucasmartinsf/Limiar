'use strict'

const { quote, estimate } = require('../../ai/router-budget')
const { exigir } = require('../nucleo/integridade')

// Picodólares inteiros. Arredondar reservas e consumo para cima, o teto para baixo.
const escala = 1e12
const unidades = usd => Math.ceil(usd * escala)

function cotar(endpoints, saida, tag, raciocinio = 'default') {
  const p = quote(endpoints, saida, raciocinio, tag)
  exigir(p, 'Nenhum endpoint com tarifas e saída estruturada compatíveis')
  const e = endpoints.find(x => x.tag === p.tag)
  exigir(e.supported_parameters.includes('max_tokens'), 'Endpoint sem limite de saída verificável')
  // O limite do provedor abrange mensagens, schema e formatação interna.
  const maximo = e.max_prompt_tokens ?? p.context
  exigir(Number.isSafeInteger(maximo) && maximo > 0, 'Limite de entrada inválido')
  const entrada = Math.min(p.context, maximo)
  const reserva = Object.values(p.breakdown).reduce((s, v) => s + unidades(v), 0)
  exigir(Number.isSafeInteger(reserva), 'Reserva fora do intervalo')
  return Object.freeze({ ...p, entrada, saida, reserva, reserve: reserva / escala })
}

function reciboValido(info, model, p) {
  if (!info || info.actualModel !== model || !['stop', 'length'].includes(info.finish)) return false
  const { cost, usage: u } = info
  if (!u || !Number.isFinite(cost) || cost < 0) return false
  const dentro = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max
  return dentro(u.input_tokens, p.entrada) && u.input_tokens > 0 && dentro(u.output_tokens, p.saida) &&
    u.total_tokens === u.input_tokens + u.output_tokens
}

// Uma instância por experimento, compartilhada entre baterias, endpoints e limites de saída.
class Orcamento {
  #teto
  #confirmado = 0
  #retido = 0
  #ativa = false
  #pico = 0
  #bloqueado = false

  constructor(usd) {
    const maximo = Number(process.env.LIMIAR_LAB_MAX_USD ?? 1)
    this.#teto = Math.floor(Math.min(usd, maximo) * escala)
    exigir(Number.isFinite(usd) && Number.isFinite(maximo) && Number.isSafeInteger(this.#teto) &&
      this.#teto > 0, 'Orçamento ausente ou inválido')
  }

  resumo() {
    const total = this.#confirmado + this.#retido
    return { teto: this.#teto / escala, confirmado: this.#confirmado / escala, retido: this.#retido / escala,
      comprometido: total / escala, pico: this.#pico / escala, restante: (this.#teto - total) / escala,
      bloqueado: this.#bloqueado }
  }

  bateria(model, pricing, casos) {
    const pendentes = new Set(casos.map(c => c.id))
    const { reserva } = pricing
    exigir(reserva <= this.#teto, 'Orçamento insuficiente para uma requisição')
    return pedido => {
      exigir(!this.#bloqueado && !this.#ativa, 'Orçamento bloqueado ou requisição pendente')
      exigir(pedido?.model === model && pedido.pricing === pricing && pedido.saida === pricing.saida &&
        pendentes.has(pedido.operacao), 'Orçamento não autorizado para esta requisição')
      exigir(reserva <= this.#teto - this.#confirmado - this.#retido, 'Orçamento esgotado')
      pendentes.delete(pedido.operacao)
      this.#ativa = true
      this.#retido += reserva
      this.#pico = Math.max(this.#pico, this.#confirmado + this.#retido)
      let finalizada = false
      return (status, info) => {
        exigir(!finalizada, 'Reserva já encerrada')
        finalizada = true
        this.#ativa = false
        const valor = unidades(info?.cost)
        const excedeu = valor > reserva
        if (excedeu) {
          this.#retido += valor - reserva
          this.#pico = Math.max(this.#pico, this.#confirmado + this.#retido)
        }
        const resposta = ['OK', 'INVALID'].includes(status)
        const valido = reciboValido(info, model, pricing)
        // Detalhamento ausente ou incoerente mantém a reserva, mesmo com total de tokens plausível.
        const calculado = valido ? estimate(pricing, info.usage) : null
        const confiavel = resposta && !excedeu && calculado != null && Math.abs(calculado - info.cost) < 1 / escala
        if (confiavel) {
          this.#retido -= reserva
          this.#confirmado += valor
        }
        if (excedeu || !resposta || (!valido && info?.cost != null)) {
          this.#bloqueado = true
        }
        return { reserva: pricing.reserve, informado: info?.cost ?? null,
          liberado: confiavel ? (reserva - valor) / escala : 0,
          custo: confiavel ? info.cost : null, ...this.resumo() }
      }
    }
  }
}

module.exports = { Orcamento, cotar }
