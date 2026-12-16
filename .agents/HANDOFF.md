# Passagem de contexto

## NÚCLEO.05.R3.D — preflight da confirmação

Tarefa: [NÚCLEO.05.R3.D](tasks/NUCLEO.05.R3.D.md) | autor: Claude Code | preflight no commit `c2553bd` | instrumento `r3b.2` | branch: `claude/project-thread-rztdcr`.

- Estado: pronto para enviar, à espera do teto autorizado pelo mantenedor. Zero inferências pagas nesta etapa.
- Versões: árvore limpa, 30 módulos e manifestos iguais ao commit. Nenhum código, caso ou manifesto mudou desde a execução da triagem, em `3e88704`. O manifesto reservado é o homologado em `9a7b7f3`.
- Compromisso: o comando de cotação aceitou os bytes do arquivo reservado com o hash `967ac9e4…04892`. Nos metadados, R01 a R16, semente própria, instrumento e instruções iguais aos do manifesto público. O conteúdo não foi aberto nem exibido. O ensaio do arquivo não foi repetido, porque a execução o refaz antes do primeiro envio.
- Testes: núcleo 191/191, legado 200/200.
- Cotação de 2026-12-16: `openai/gpt-5.1` em `openai/flex`, endpoint ativo, com saída estruturada, raciocínio e limite de saída. Tarifas iguais às da triagem: US$ 0,625 por milhão de tokens de entrada, US$ 0,0625 em cache e US$ 5 de saída. Os dois contratos e o raciocínio baixo já rodaram nessa rota na triagem, sem recusa de schema.
- Plano: 64 chamadas, 16 casos, duas repetições de `r3-raciocinio` e `r2-instrucao`. Reservas de US$ 0,17512 e US$ 0,17128 por chamada. Soma sem liberações de US$ 11,08480.

| Cenário, pelo consumo da triagem | Gasto | Pico com a maior reserva |
|---|---|---|
| Esperado | US$ 0,0765 | US$ 0,2517 |
| Nenhuma entrada em cache | US$ 0,0952 | US$ 0,2703 |
| Sem cache e toda resposta no limite de saída | US$ 0,2760 | US$ 0,4511 |

- Teto: US$ 0,35 é suficiente para o esperado e deixa até US$ 0,1749 de gasto antes de bloquear, mais que o dobro da projeção.
- Riscos de interrupção: erro do provedor ou demora acima de 45 segundos encerra a bateria, com qualquer teto. Uma resposta sem recibo mantém retida a reserva inteira, e com US$ 0,35 isso também encerra a bateria. Nada disso ocorreu nas 64 chamadas da triagem. Bateria incompleta não qualifica, e repetir exigiria outra autorização.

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
