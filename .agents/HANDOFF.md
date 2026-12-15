# Passagem de contexto

## NÚCLEO.06.E — corpus e avaliação narrativa offline

Tarefa: [NÚCLEO.06.E](tasks/NUCLEO.06.E.md) | autor: Claude Code | base: `1b3869b` (UI.01 em `c30f6c7`, 06.P em `f1270e0`) | checkpoint de código: `e31b515` | branch: `claude/project-thread-l4yr0x`.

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
- Próximo passo: GPT revisar `e31b515`. Mantenedor decidir integração do PR e, depois, se e quando autorizar uma medição real (05.V e integração 06 seguem bloqueadas).

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
