# Passagem de contexto

## NÚCLEO.06.P — preparação isolada do narrador generativo

Tarefa: [NÚCLEO.06.P](tasks/NUCLEO.06.P.md) | autor: Claude Code | base: `2a08e27` (R2 integrada em `46f9e68`) | checkpoint de código: `8bee6a3` | branch: `claude/project-thread-tcq6uk`.

- Alterações: `nucleo/narrativa.js` (projeção pura `narrador-06p` de uma confirmação aplicada: estado anterior e registro com interação, eventos e rolagens), `servidor/narrador.js` (rota `narrador` no AI Gateway, só MockProvider, uma tentativa, reserva determinística), `testes/narrador.test.js` (11 testes) e [NARRADOR-06P.md](../limiar-nucleo/docs/NARRADOR-06P.md), com contrato, exemplo, limites e plano de integração. MODELO e DECISOES citam o componente.
- Decisões: a entrada são fatos confirmados, não a proposta do intérprete. O contexto passa por allowlist: cenas com presentes e adversários (nome, derrotado, distância) e fatos em ordem. O ator vem do turno ativo antes de cada evento; o golpe casa a rolagem `ataque.<ator>` com o gasto da ação. O alvo de um erro de Lia fica nulo com dois lobos vivos. A descrição só acompanha a cena de origem e a final, para não expor o texto autoral da toca. Uma descoberta revela só o nome. Evento fora da allowlist, flag privada ou contagem inconsistente gera reserva sem chamar o modelo. A prosa é só texto, sem validador semântico.
- Testes executados em `8bee6a3`: 117/117 no núcleo (11 novos). 200/200 no legado. Demonstração e ciclo concluídos. Benchmark mock 05.R2: 72/72, 0 críticos. O despejo do instrumento R1 e o material cego mantêm o SHA-256.
- Cobertura: conversa e consulta sem efeito; cotação sem débito, confirmação, recusa e esclarecimento; passagem bloqueada; persuasão pendente, resolvida e cancelada; rota com três cenas e presentes por trecho; sequência interrompida; descoberta sem conteúdo oculto; entrada em combate, golpes e aproximações por ator, vitória, derrota com resgate e recompensa; allowlist no contexto e no prompt enviado; prosa sem efeito; Mock válido, vazio, inválido, longo, com erro e com timeout (uma chamada); limites e registro não representável; campanha persistida intacta, repetição e Desfazer.
- Limitações: só MockProvider, sem medida de fidelidade ou qualidade linguística. O prompt não garante ausência de contradições. Não há modelo de conhecimento individual de NPCs; só a presença limita quem fala. Falas existem apenas na resposta determinística.
- Pendências para a 06: chamar após a gravação, fora da exclusão; persistir a narração por operação e repeti-la sem regenerar; ocultá-la no Desfazer; orçamento para rotas reais; reserva para registros antigos; nome da protagonista pela ficha.
- Próximo passo: revisão independente do GPT sobre `8bee6a3`. 05.V e integração 06 seguem dependentes de autorização.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
