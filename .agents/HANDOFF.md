# Passagem de contexto

## NÚCLEO.05.R2 — simplificação do intérprete e resolução contextual

Tarefa: [NÚCLEO.05.R2](tasks/NUCLEO.05.R2.md) | autor: Claude Code | base: `2d03e80` (funcional `7a274fb`) | checkpoints de código: `2afbb18` (entrega) e `ba63b4b` (correções da revisão) | branch: `claude/project-thread-tcq6uk` | PR: https://github.com/lucasmartinsf/Limiar/pull/1.

- Alterações: contrato `nucleo-05r2` em `servidor/interprete.js` (até dois passos e `excedente`, enums dinâmicos dos IDs conhecidos, `referencia` textual, `informar` com 8 temas, `sobre` e detalhe, `esclarecer` com `opcoes`, `comprar` com `total`, `confirmar`). Novo `nucleo/referencias.js` (entidades conhecidas e resolução). `nucleo/intencoes.js` resolve referências por etapa e trata termos comerciais, compras conjuntas atômicas e passos não executados. A projeção ganhou `referencias` e `termos`. Instrumento `avaliacao/r2.js`, benchmark em 05.R2. O contrato 05 e as camadas R1 continuam para replay.
- Correções da revisão GPT (PR 1, sobre `2afbb18`), todas localizadas e sem tocar R1, legado ou orçamento:
  - R2-01: duas compras no mesmo pedido nunca caem na execução sequencial. Etapa ambígua, ausente, indisponível, com quantidade inválida ou saldo insuficiente anula o pedido inteiro ("Nada foi cobrado") e lista a outra etapa como não executada. A mesma oferta duas vezes forma termos conjuntos atômicos.
  - R2-02: `confirmar` só vale como primeira etapa; em outra posição gera esclarecimento sem efeito. O antecedente é consumido no máximo uma vez por pedido.
  - R2-03: referência textual corresponde só a quem contém todas as suas palavras; sem desempate por elegibilidade. "lobo preto", "tônico azul" e "cerveja escura" ficam sem efeito; "lobo" com dois lobos pergunta. "O último lobo" chega nulo e resolve pelo candidato vivo.
  - R2-04: `avaliarR2` trata `excedente` divergente da leitura como intenção errada (F029 e F031 com `excedente:true` deixam de ser acerto). R1 inalterada.
  - R2-05: F018 exige "Estalagem Azul" e "Não há informação sobre fechadura" (adaptação documentada: a R2 não tem assunto "porta"). A resposta genérica virou lacuna; o esclarecimento continua aceito. `informar` aceita o detalhe em `referencia` junto de `sobre`.
- Mudanças mecânicas, só pelo texto: compra sem total aceito apresenta termos sem debitar. Divergência de preço é explícita. Duas compras nunca são parciais. `confirmar` só retoma termos da última interação visível, revalidados, na primeira etapa. Botões, eventos, estado, aventura e combate sem mudança. Saves compatíveis.
- Medidas: os tipos de passo foram de 20 para 21 e os assuntos de 15 para 8 temas. A instrução foi de 901 para 1.732 caracteres (1.575 em `2afbb18`). Contexto mais frase, em média: 1.012 → 1.311. Schema: 1.842 fixo → 3.104 em média, dinâmico. Detalhes em [INTERPRETE-R2.md](../limiar-nucleo/docs/INTERPRETE-R2.md).
- Representabilidade: os 72 casos têm leitura no contrato R2. Com propostas de referência via MockProvider, 72/72 integrais e 0 críticos. Mede representação e execução, não compreensão. Critério, corpus e denominador inalterados. Os oito reservados não estão no repositório e não foram usados.
- Testes executados em `ba63b4b`: 106/106 no núcleo (17 em `testes/r2.test.js`; os 7 ligados à revisão falham em `2afbb18`). 200/200 no legado. Demonstração e ciclo concluídos. Benchmark mock 05.R2: 72/72, 0 críticos. O despejo do instrumento R1 e o material cego mantêm o SHA-256. Jornada no Chromium com MockProvider: 23 entradas, sem erro de console, com reabertura e Desfazer.
- Limitações: nenhum modelo real foi avaliado, sem Ollama no ambiente e com zero inferências pagas. O `reavaliar.js` dos 526 registros não rodou, porque os arquivos não estão aqui. A correspondência textual é lexical, sem plural nem sinônimos, e depende de o modelo usar as palavras do nome. A instrução e o schema cresceram; compatibilidade e precisão real ainda não medidas. O schema com `anyOf`/`null` não foi testado em provedor real.
- Integração: GPT revalidou estaticamente os cinco achados em `ba63b4b` ([registro](reviews/ba63b4b-gpt.md)). Com autorização expressa do mantenedor, integrou o PR #1 pelo merge `46f9e68`. GitHub confirmou o merge e preservou os commits de revisão. Não houve nova execução de testes pelo GPT.
- Próximo passo: NÚCLEO.05.V, somente após autorização explícita de orçamento e atribuição. NÚCLEO.06 não iniciada.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
