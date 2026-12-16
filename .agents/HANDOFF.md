# Passagem de contexto

## NÚCLEO.05.R3.D — confirmação com casos reservados

Tarefa: [NÚCLEO.05.R3.D](tasks/NUCLEO.05.R3.D.md) | autor: Claude Code | execução no commit `3a54b61` | instrumento `r3b.2` | branch: `claude/project-thread-rztdcr`.

Relatório: [CONFIRMACAO-R3D.md](../limiar-nucleo/docs/CONFIRMACAO-R3D.md), com resultados por configuração e caso, custo, proveniência e hashes.

- Alterações: só documentação. Nenhum código, caso, critério, instrução ou manifesto mudou antes ou depois do envio.
- Resultado: 64 de 64 chamadas, nenhuma falha técnica, zero erros materiais, zero dúvidas. Nenhum finalista qualificou. `r3-raciocinio` fez 25 de 32 e `r2-instrucao` fez 20, com mínimo de 26 fixado antes.
- Custo: US$ 0,052646 confirmados, zero retido, pico de US$ 0,226731, teto de US$ 0,35 autorizado pelo mantenedor em 2026-12-16 para uma bateria. Autorização encerrada. O saldo não pode ser usado.
- Pontos para a revisão:
  - R05: `r3-raciocinio` tomou nas duas repetições uma decisão não autorizada, barrada pelo servidor.
  - Três das sete falhas dele são só de resposta e vêm da pergunta genérica do servidor para `esclarecer`, limite registrado na R3.B. A nota não foi reclassificada.
  - A mediana de latência subiu de 2,8 s para 6,4 s na mesma rota, com máximo de 21,2 s.
  - O mínimo foi perdido por um acerto. Repetir a bateria até passar não seria confirmação.
- Conjunto reservado: carregado só pelo programa. O conteúdo não foi lido pelo executor nem publicado. Decidir se continua fechado para etapas seguintes ou se é aberto para diagnóstico, o que encerra seu uso como prova independente.
- Verificação: preflight com núcleo 191/191 e legado 200/200, e nenhum código mudou depois. Offline, os 64 pedidos têm os hashes do manifesto reservado e as 64 notas se repetem a partir das respostas gravadas.
- Registros privados no computador do mantenedor, em `data/ai_lab/nucleo-05r3d/confirmacao-20261216/`, com hashes no relatório. Eles contêm os casos reservados e não podem ser publicados.
- Próximos passos, cada um com autorização própria: revisão GPT, decisão do mantenedor sobre a integração do relatório, homologação do avaliador e plano do benchmark econômico. Promoção e 06 não foram iniciadas.

## NÚCLEO.05.R3.C — triagem com modelo real

Tarefa: [NÚCLEO.05.R3.C](tasks/NUCLEO.05.R3.C.md) | autor: Claude Code | execução no commit `3e88704` | instrumento `r3b.2` | branch: `claude/project-thread-rztdcr`.

Relatório: [TRIAGEM-R3C.md](../limiar-nucleo/docs/TRIAGEM-R3C.md), com resultados por configuração e caso, custo, proveniência e hashes.

- Alterações: só documentação. Nenhum código, caso, critério, instrução ou manifesto mudou antes ou depois do envio.
- Resultado: 64 de 64 chamadas, nenhuma falha técnica, duas saídas rejeitadas pelo contrato R2, zero erros materiais, zero dúvidas. Acertos integrais: `r3-raciocinio` 15, `r2-instrucao` 10, `r2-contexto` 9, `r3` 8.
- Custo: US$ 0,067190 confirmados, zero retido, pico comprometido de US$ 0,238916, teto de US$ 0,30. A autorização valia para uma bateria e se encerrou. O saldo não pode ser usado.
- Finalistas propostos pela regra fixada: `r3-raciocinio` e `r2-instrucao`, sem pendência. A segunda vaga foi decidida por um acerto, com uma repetição.
- Pontos para a revisão:
  - O contrato R3 sem raciocínio não mostrou ganho sobre o R2. R2 com raciocínio não foi testado, então não se sabe se a melhora depende do contrato. A confirmação planejada não separa as duas causas.
  - Nenhuma resposta das três primeiras configurações chegou perto do limite de 256 tokens, e o raciocínio observado nelas foi zero.
  - `r3` sem raciocínio preencheu a segunda etapa com encerrar turno ou fôlego em quatro casos e usou `detalhe` como repetição do pedido em dois. São pistas para uma revisão do contrato em outro experimento, não para este.
  - O único caso perdido por `r3-raciocinio`, E03, vem do limite já registrado na R3.B: a leitura `esclarecer` é aceita, mas a pergunta genérica do servidor reprova na resposta.
- Verificação: preflight com núcleo 191/191, legado 200/200 e ensaio 16/16 nas quatro configurações. Depois do envio, offline, os 64 pedidos têm os hashes do manifesto e as 64 notas se repetem a partir das respostas gravadas.
- Limitações: 16 casos, uma repetição, e casos públicos do mesmo autor da instrução. O arquivo reservado não foi aberto.
- Registros privados no computador do mantenedor, em `data/ai_lab/nucleo-05r3c/triagem-20261216/`, com hashes no relatório.
- Próximos passos, cada um com autorização própria: revisão GPT, decisão do mantenedor sobre os finalistas e teto da confirmação. R3.D, promoção e 06 não foram iniciadas.

## Transição autorizada — R3.D

Mantenedor autorizou integração e atribuição ao Claude Code em 2026-12-16. PR #8 integrado em `7c1db1e`; [revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/8#pullrequestreview-6370062373) documental/proveniência, sem registros privados reproduzidos pelo GPT. R3.C encerrada; finalistas aceitos conforme regra congelada.

Próxima tarefa: [NÚCLEO.05.R3.D](tasks/NUCLEO.05.R3.D.md), especificação `8e68f05`. Sincronizar master, fazer preflight e cotação sem inferência paga, informar reservas e aguardar autorização financeira explícita. Não ajustar casos/contrato, nem iniciar benchmark multimodelo, promoção ou 06. Prioridade posterior do mantenedor: homologar avaliador independente e comparar 10 modelos com foco em custo-benefício e sustentabilidade de campanha.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
