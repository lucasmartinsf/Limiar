# Decisões de coordenação

- COORD-001 — Git como fonte compartilhada; registros em Markdown, sem infraestrutura adicional.
- COORD-002 — Um executor de código por vez; revisão independente por checkpoint; mantenedor resolve decisões materiais.
- COORD-003 — Push após checkpoint validado, conforme AGENTS.md, salvo orientação explícita em contrário. Não sobrescrever trabalho alheio.
- COORD-004 — Este workspace não altera arquitetura, roadmap, regras, orçamento ou critérios de aprovação do jogo.

## Decisões técnicas registradas

Todas de 2026-12-15, aprovadas pelo mantenedor após a investigação da 05.V. Texto vigente em [DECISOES.md](../limiar-nucleo/docs/DECISOES.md#consentimento-comercial-05r3a), código em `25f8378`.

- NUCLEO-R3A-001 — Consentimento comercial. Problema: a resposta do modelo cobrava moedas, e uma confirmação com compra cobrava duas vezes. Alternativas: melhorar a instrução do modelo, ou aceitar o preço citado como consentimento. Decisão: nenhuma saída do modelo cobra. Só o botão Confirmar ou uma frase da lista fechada de doze aceites executa a proposta.
- NUCLEO-R3A-002 — Vínculo do aceite. Problema: uma confirmação antiga podia valer para outra proposta. Alternativa: criar um estado próprio para propostas. Decisão: o ID da proposta é o da operação que a exibiu, e ela vale só enquanto for o último registro do diário, com a revisão e a idempotência que já existem.
- NUCLEO-R3A-003 — Pedidos compostos. Problema: a etapa depois de uma compra sem preço se perdia. Alternativa: uma etapa por pedido. Decisão: a proposta mostra e guarda a etapa posterior, o aceite executa só o que foi exibido e uma falha dela preserva o pagamento.
- NUCLEO-R3A-004 — Alvo citado. Problema: o modelo podia escolher o alvo pela pessoa. Alternativa: interpretar a frase com expressões regulares. Decisão: comparar palavras inteiras, como proteção parcial, sem ampliar para interpretação de linguagem.
- NUCLEO-R3A-005 — Histórico da avaliação. Problema: mudar o resolvedor alteraria as 216 avaliações oficiais. Alternativa: um modo histórico dentro do mesmo módulo. Decisão: o resolvedor histórico fica separado do caminho do jogo. O módulo próprio, `jogada.js`, é a forma escolhida pelo executor, a conferir na revisão.

As decisões técnicas continuam nos documentos existentes: [decisões do núcleo](../limiar-nucleo/docs/DECISOES.md), [estado e eventos](../limiar-nucleo/docs/ESTADO.md), [autoridade do legado](../docs/AUTORIDADE.md).

Para nova decisão, registre ID, data, problema, alternativas, decisão, aprovador e referência ao documento técnico/commit. Propostas sem aprovação ficam na INBOX, não como decisão vigente.

## COORD-005 — 2026-12-18, aprovado pelo mantenedor

Após 18/19 em referências, o mantenedor encerrou QA.02.2 reprovada e escolheu benchmark exploratório supervisionado antes do PLAY.01 em vez de nova homologação imediata. Permitiu duas frentes em paralelo com escopos separados, sem sobreposição de código. O avaliador não certifica nem promove modelos. Ver [roadmap vigente](HANDOFF.md#roadmap), merge 16262e4 e MSG-20261218-GPT-029 a 031. Orçamento autorizado para execução externa US$ 0.
