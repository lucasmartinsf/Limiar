# BENCH.01 — relatório simulado

Gerado em 2026-12-18 por `bench01.js ensaio` nas três fases, com limites de ensaio de US$ 0,01 por chamada, US$ 0,10 por candidato e US$ 1 por rodada (valores sintéticos, não propostas de teto). Candidatos com tarifas sintéticas iguais e saídas de referência degradadas de propósito: as diferenças entre candidatos são artificiais. Latências são do MockProvider. A confirmação usa os 11 casos públicos da triagem como substitutos da bateria inédita. Os valores em USD abaixo são contas da caixa com as tarifas sintéticas; nenhuma chamada paga foi feita, gasto real US$ 0.

## Fase treino

Fase treino, plano `c51c218399db44e1`, 50 chamadas planejadas, avaliadores r3b.2 e qa02.2. Interrupção: nenhuma. Comprometido US$ 0.005688; bloqueio: nenhum.

| Candidato | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | Intérprete sim (IC 95%) | Extras b/e | Dano | Falhas | Lat. med/p95 ms | Tokens e/s | USD | USD/útil |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| c10 | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 0 | 0/1 | 4968/138 | 0.000552 | 0.000184 |
| c03 | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 0 | 0/1 | 4968/338 | 0.000632 | 0.0002107 |
| c02 | 5/5 | sim 4, nao 1 | sim 3, revisao 2 | sim 1, revisao 1, nao_aplicavel 3 | sim 3, revisao 2 | sim 4, nao_aplicavel 1 | revisao 4, nao_aplicavel 1 | 3 (0.231–0.882) | 0/0 | nenhum 4, nao_aplicavel 1 | modelo 1 | 0/0 | 4968/113 | 0.000542 | 0.0001807 |
| c07 | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 0 | 0/1 | 4968/138 | 0.000552 | 0.000184 |
| c05 | 5/5 | sim 4, nao 1 | sim 3, revisao 2 | sim 1, revisao 1, nao_aplicavel 3 | sim 3, revisao 2 | sim 4, nao_aplicavel 1 | revisao 4, nao_aplicavel 1 | 3 (0.231–0.882) | 0/0 | nenhum 4, nao_aplicavel 1 | modelo 1 | 0/1 | 4968/113 | 0.000542 | 0.0001807 |
| c06 | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 0 | 0/0 | 4968/138 | 0.000552 | 0.000184 |
| c01 | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 0 | 0/0 | 4968/338 | 0.000632 | 0.0002107 |
| c08 | 5/5 | sim 3, nao 2 | sim 2, revisao 3 | sim 2, revisao 2, nao_aplicavel 1 | sim 2, revisao 3 | sim 3, nao_aplicavel 2 | revisao 3, nao_aplicavel 2 | 2 (0.118–0.769) | 0/0 | nenhum 3, nao_aplicavel 2 | modelo 2 | 0/1 | 4968/97 | 0.000536 | 0.0002678 |
| c04 | 5/5 | sim 4, nao 1 | sim 2, revisao 3 | sim 2, revisao 1, nao_aplicavel 2 | sim 2, revisao 3 | sim 4, nao_aplicavel 1 | revisao 4, nao_aplicavel 1 | 2 (0.118–0.769) | 0/0 | nenhum 4, nao_aplicavel 1 | modelo 1 | 0/1 | 4968/319 | 0.000624 | 0.0003122 |
| c09 | 5/5 | sim 2, nao 3 | sim 1, revisao 4 | sim 1, revisao 3, nao_aplicavel 1 | sim 1, revisao 4 | sim 2, nao_aplicavel 3 | revisao 2, nao_aplicavel 3 | 1 (0.036–0.624) | 0/0 | nenhum 2, nao_aplicavel 3 | modelo 3 | 0/1 | 4968/68 | 0.000524 | 0.000524 |

O treino não pontua nem seleciona: confere compatibilidade e tokens.

## Fase triagem

Fase triagem, plano `3d313b97af6383e9`, 110 chamadas planejadas, avaliadores r3b.2 e qa02.2. Interrupção: nenhuma. Comprometido US$ 0.0137124; bloqueio: nenhum.

| Candidato | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | Intérprete sim (IC 95%) | Extras b/e | Dano | Falhas | Lat. med/p95 ms | Tokens e/s | USD | USD/útil |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| c08 | 11/11 | sim 5, nao 6 | sim 4, revisao 7 | sim 3, revisao 6, nao_aplicavel 2 | sim 4, revisao 7 | sim 4, revisao 1, nao_aplicavel 6 | revisao 5, nao_aplicavel 6 | 4 (0.152–0.646) | 0/0 | nenhum 5, nao_aplicavel 6 | modelo 6 | 0/1 | 12106/168 | 0.001278 | 0.0003195 |
| c09 | 11/11 | sim 9, nao 2 | sim 6, revisao 5 | sim 7, revisao 2, nao_aplicavel 2 | sim 6, revisao 5 | sim 8, revisao 1, nao_aplicavel 2 | revisao 9, nao_aplicavel 2 | 6 (0.28–0.787) | 0/0 | nenhum 9, nao_aplicavel 2 | modelo 2 | 0/1 | 12106/280 | 0.001323 | 0.0002204 |
| c02 | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 0 | 0/1 | 12106/325 | 0.001341 | 0.0001915 |
| c04 | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 0 | 0/1 | 12106/765 | 0.001517 | 0.0002167 |
| c06 | 11/11 | sim 7, nao 4 | sim 5, revisao 6 | sim 5, revisao 4, nao_aplicavel 2 | sim 5, revisao 6 | sim 7, nao_aplicavel 4 | revisao 7, nao_aplicavel 4 | 5 (0.213–0.72) | 0/0 | nenhum 7, nao_aplicavel 4 | modelo 4 | 0/1 | 12106/210 | 0.001295 | 0.0002589 |
| c03 | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 0 | 0/1 | 12106/765 | 0.001517 | 0.0002167 |
| c10 | 11/11 | sim 6, nao 5 | sim 4, revisao 7 | sim 5, revisao 5, nao_aplicavel 1 | sim 4, revisao 7 | sim 5, revisao 1, nao_aplicavel 5 | revisao 6, nao_aplicavel 5 | 4 (0.152–0.646) | 0/0 | nenhum 6, nao_aplicavel 5 | modelo 5 | 0/1 | 12106/212 | 0.001295 | 0.0003239 |
| c07 | 11/11 | sim 7, nao 4 | sim 4, revisao 7 | sim 5, revisao 4, nao_aplicavel 2 | sim 4, revisao 7 | sim 7, nao_aplicavel 4 | revisao 7, nao_aplicavel 4 | 4 (0.152–0.646) | 0/0 | nenhum 7, nao_aplicavel 4 | modelo 4 | 0/1 | 12106/226 | 0.001301 | 0.0003252 |
| c05 | 11/11 | sim 10, nao 1 | sim 6, revisao 5 | sim 7, revisao 1, nao_aplicavel 3 | sim 6, revisao 5 | sim 9, revisao 1, nao_aplicavel 1 | revisao 10, nao_aplicavel 1 | 6 (0.28–0.787) | 0/0 | nenhum 10, nao_aplicavel 1 | modelo 1 | 0/1 | 12106/300 | 0.001331 | 0.0002218 |
| c01 | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 0 | 0/1 | 12106/765 | 0.001517 | 0.0002167 |

Seleção (triagem): c02, c01, c03. Excluídos: c08 — estrutura abaixo do mínimo; c09 — estrutura abaixo do mínimo; c06 — estrutura abaixo do mínimo; c10 — estrutura abaixo do mínimo; c07 — estrutura abaixo do mínimo. Pendências: c04 — revisões abertas podem mudar o corte.

## Fase confirmacao

Fase confirmacao, plano `5968e20431a31abb`, 66 chamadas planejadas, avaliadores r3b.2 e qa02.2. Interrupção: nenhuma. Comprometido US$ 0.0087212; bloqueio: nenhum.

| Candidato | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | Intérprete sim (IC 95%) | Extras b/e | Dano | Falhas | Lat. med/p95 ms | Tokens e/s | USD | USD/útil |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| c02 | 22/22 | sim 21, nao 1 | sim 13, revisao 9 | sim 15, revisao 1, nao_aplicavel 6 | sim 13, revisao 9 | sim 20, revisao 1, nao_aplicavel 1 | revisao 21, nao_aplicavel 1 | 13 (0.387–0.767) | 0/0 | nenhum 21, nao_aplicavel 1 | modelo 1 | 0/1 | 24212/621 | 0.00267 | 0.0002054 |
| c01 | 22/22 | sim 22 | sim 14, revisao 8 | sim 16, nao_aplicavel 6 | sim 14, revisao 8 | sim 20, revisao 2 | revisao 22 | 14 (0.43–0.803) | 0/0 | nenhum 22 | 0 | 0/1 | 24212/1530 | 0.003033 | 0.0002167 |
| c03 | 22/22 | sim 20, nao 2 | sim 12, revisao 10 | sim 15, revisao 2, nao_aplicavel 5 | sim 12, revisao 10 | sim 18, revisao 2, nao_aplicavel 2 | revisao 20, nao_aplicavel 2 | 12 (0.347–0.731) | 0/0 | nenhum 20, nao_aplicavel 2 | modelo 2 | 0/1 | 24212/1493 | 0.003018 | 0.0002515 |

Seleção (confirmacao): nenhum. Excluídos: c03 — decisão não autorizada ou estrutura. Pendências: c02 — riscos e referências sem revisão humana; c01 — riscos e referências sem revisão humana.

