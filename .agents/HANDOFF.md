# Passagem de contexto

## NÚCLEO.05.R2 — simplificação do intérprete e resolução contextual

Tarefa: [NÚCLEO.05.R2](tasks/NUCLEO.05.R2.md) | autor: Claude Code | base: `2d03e80` (funcional `7a274fb`) | checkpoint de código: `2afbb18` | branch: `claude/project-thread-tcq6uk`.

- Alterações: contrato `nucleo-05r2` em `servidor/interprete.js` (até dois passos e `excedente`, enums dinâmicos dos IDs conhecidos, `referencia` textual, `informar` com 8 temas e `sobre`, `esclarecer` com `opcoes`, `comprar` com `total`, `confirmar`). Novo `nucleo/referencias.js` (entidades conhecidas e resolução). `nucleo/intencoes.js` resolve referências por etapa e trata termos comerciais, compras conjuntas atômicas e passos não executados. A projeção ganhou `referencias` e `termos`. Instrumento `avaliacao/r2.js`, benchmark em 05.R2. O contrato 05 e as camadas R1 continuam para replay.
- Mudanças mecânicas, só pelo texto: compra sem total aceito apresenta termos sem debitar. Divergência de preço é explícita. Duas compras nunca são parciais. `confirmar` só retoma termos da última interação visível, revalidados. Botões, eventos, estado, aventura e combate sem mudança. Saves compatíveis.
- Medidas: os tipos de passo foram de 20 para 21 e os assuntos de 15 para 8 temas. A instrução foi de 901 para 1.575 caracteres. Contexto mais frase, em média: 1.012 → 1.311. Schema: 1.842 fixo → 3.104 em média, dinâmico. Detalhes em [INTERPRETE-R2.md](../limiar-nucleo/docs/INTERPRETE-R2.md).
- Representabilidade: os 72 casos têm leitura no contrato R2. Com propostas de referência via MockProvider, 72/72 integrais e 0 críticos. Mede representação e execução, não compreensão. Critério, corpus e denominador inalterados. Os oito reservados não estão no repositório e não foram usados.
- Testes executados: 100/100 no núcleo (11 novos em `testes/r2.test.js`). 200/200 no legado. Demonstração e ciclo concluídos. O despejo do instrumento R1 e o material cego têm o mesmo SHA-256 antes e depois. Jornada no Chromium com MockProvider, sem erro de console: 23 entradas de texto e botões de persuasão e conversa, da conversa à recompensa, com reabertura e Desfazer.
- Limitações: nenhum modelo real foi avaliado, sem Ollama no ambiente e com zero inferências pagas. O `reavaliar.js` dos 526 registros não rodou, porque os arquivos não estão aqui. A correspondência textual é lexical e depende de o modelo normalizar sinônimos. A instrução e o schema cresceram. O schema com `anyOf`/`null` não foi testado em provedor real.
- Pendências: revisão independente (GPT) sobre `2afbb18`. Integração da branch na master pelo mantenedor. Benchmark real só com autorização. NÚCLEO.06 não iniciada.
- Próximo passo: revisão por checkpoint em `reviews/2afbb18-gpt.md` e decisão do mantenedor sobre integração e benchmark.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
