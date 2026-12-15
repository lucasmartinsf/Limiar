# Passagem de contexto

## NÚCLEO.06.E — corpus e avaliação narrativa offline

Tarefa: [NÚCLEO.06.E](tasks/NUCLEO.06.E.md) | autor: Claude Code | base: `1b3869b` (UI.01 em `c30f6c7`, 06.P em `f1270e0`) | checkpoints de código: `e31b515`, `8a48175`, `ed77166` | branch: `claude/project-thread-l4yr0x`.

- Alterações: só arquivos novos de avaliação, testes e documentação; uma linha em MODELO.md. Narrador, projeção, prompt, engine, API, persistência, interface, orçamento, benchmark e R2 intocados.
  - `avaliacao/narrativa-corpus.js`: 30 casos (N01–N27 representáveis, X01–X03 fallback) gerados de estados do acervo F pelo resolvedor real, com faces fixas, e projetados por `narrador-06p`. Proveniência com hashes da aventura, projeção, instrução e acervo, base Git e hash por caso.
  - `dados/avaliacao/narrativa/`: `corpus.json` (snapshot reproduzível), `expectativas.json` (rubrica por caso, fixada antes de qualquer saída) e `exemplos.json` (candidatos sintéticos e notas de demonstração).
  - `avaliacao/narrativa-avaliacao.js`: pacote cego (`cego.json`/`cego.md`) com mapa separado, modelo de notas, validação com evidência literal, consolidação por fonte e categoria, divergências e adjudicação à parte. Comandos `validar`, `exportar`, `pacote` e `consolidar`.
  - [AVALIACAO-06E.md](../limiar-nucleo/docs/AVALIACAO-06E.md): rubrica, âncoras 1–5, exemplos, comandos, procedimento GPT/Claude e critério futuro proposto.
- Decisões:
  - Denominadores: 22 representáveis de desenvolvimento, 5 reservados (N02, N05, N11, N16, N23; um por categoria com ao menos três casos, comércio inteiro) e 3 de fallback.
  - Fallback técnico usa registros reais com uma alteração declarada; fallback do gateway num caso representável é contado à parte, nunca como nota.
  - Fidelidade = achado mais grave (integral < omissão < menor < material). Experiência é registrada mesmo com erro material e também resumida sem esses itens. Nota ausente é não avaliado.
  - Divergência de fidelidade ou de 2+ pontos de experiência fica pendente até adjudicação do mantenedor; diferença de 1 ponto usa a nota menor.
- Verificação em `e31b515`: 128/128 no núcleo (120 + 8 novos), 200/200 no legado, demonstração e ciclo concluídos. `validar` reproduz o corpus byte a byte; alterar `nucleo/narrativa.js` faz o teste de reprodução falhar. Pacote e consolidação também exercitados pela linha de comando. Zero inferências pagas; só MockProvider e textos escritos à mão.
- Limitações: exemplos não medem modelos; avaliação semântica é humana. A resposta determinística é reconhecível no pacote cego. O repositório é público, então a reserva é só separação de uso. Limites do contexto encontrados (N05 referência sem a descoberta, N14 pedido “Comprar” sem oferta, iniciativas só na referência, valor do suborno ausente em N09) foram documentados, não corrigidos.
- Correções da revisão GPT (PR 4, sobre `e31b515`), no código `8a48175`. Corpus, 30 casos e 5 reservados inalterados (mesmo hash):
  - 06.E-01: fontes declaradas no pacote; denominador fixo de 22/5 por fonte e categoria; recebidos, fallback, inválidos, ausentes e pendentes reconciliados, com `completo`.
  - 06.E-02: hash de conteúdo em pacote e mapa, vínculo mapa→pacote, itens e associações únicos e hash do texto de cada item. Adjudicação `{ pacote, decisoes }` só sobre divergência efetiva, validada pela rubrica, com decisor e justificativa; decisão inválida recusa a consolidação.
  - 06.E-03: X01–X03 por fonte como previstos, executados, faltantes, corretos e incorretos (origem, motivo, texto, chamadas).
  - 06.E-04: `cego.md` inclui o contexto público completo em JSON; `cego.json` segue como referência.
  - 06.E-05: `expectativas-06e.2` (gesto neutro legítimo, números obrigatórios explícitos, regra de fala inventada, omissão separada de contradição); versão e hash vão no pacote.
  - Verificação: 132/132 no núcleo (5 regressões novas), 200/200 no legado, demonstração, ciclo e `validar`. Sonda com o instrumento de `e31b515` reproduziu 01 a 04; os testes novos usam a API corrigida e não rodam sobre `e31b515`. Zero inferências pagas.
- Revalidação GPT sobre `8a48175`: 01, 03 e 04 encerrados. Os resíduos foram corrigidos em `ed77166`:
  - 06.E-02: o pacote cego guarda o compromisso do conteúdo do mapa (`pacote-06e.3`). Lotes com o mesmo conteúdo visível e fontes diferentes não trocam de mapa.
  - 06.E-05: `expectativas-06e.3`; em N20, “o tempo avança durante o descanso”, e noite, amanhecer ou outro dia contradizem o relógio confirmado (8h às 16h do dia 1).
  - `completo` documentado como fechamento de lote, não qualidade; a seleção futura exige também cobertura narrativa.
  - Verificação: 134/134 no núcleo (2 regressões novas, que falham em `8a48175`), 200/200 no legado, demonstração, ciclo e `validar`. Corpus com o mesmo hash. Zero inferências pagas.
- Integração: GPT revalidou os cinco achados estaticamente em `ed77166` ([registro](reviews/ed77166-gpt.md)) e conferiu novamente o diff completo, HEAD aprovado, corpus idêntico ao checkpoint original e cobertura de IDs pelas expectativas. Com autorização do mantenedor, integrou o PR #4 no merge `a5d18a9`, confirmado pelo GitHub. Não reexecutou testes.
- Próximo passo autorizado: [QA.01 — exportação de diagnóstico de sessões](tasks/NUCLEO.QA.01.md), Claude Code, revisor GPT. Exportação local somente leitura, privacidade por allowlist, métricas existentes com cobertura explícita. 05.V e integração 06 seguem bloqueadas. Medição real e critérios definitivos de aceitação exigem decisão separada.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
