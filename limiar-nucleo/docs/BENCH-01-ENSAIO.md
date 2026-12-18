# BENCH.01 v2 — relatório simulado

Gerado em 2026-12-18, entre 08:54 e 08:55 UTC, por `bench01.js ensaio` nas três fases, com os limites aprovados pelo mantenedor (US$ 0,025 por chamada, US$ 0,50 por candidato; por rodada US$ 1,00 no treino e na triagem e US$ 1,25 na confirmação) e a matriz `8a51af2b…`. MockProvider com a leitura do adaptador real (recibo, modelo e término); tokens simulados; saídas de referência degradadas de propósito, de 0 a 25% por candidato, por sorteio fixo do id. As diferenças de qualidade entre candidatos são artificiais e não dizem nada sobre os modelos. Tarifas: as cotações reais do catálogo de 18/12 (c02 já com o Qwen 4 35B-A3B). A confirmação usa os 16 casos públicos como substitutos da bateria inédita, com os três candidatos de maior pior caso (c10, c12, c11), o teste mais duro da caixa. Latências são do MockProvider. Os valores em USD são contas da caixa; nenhuma chamada paga foi feita, gasto real US$ 0.

## Fase treino

Fase treino, plano `dbdf58d8973f78fc`, 60 chamadas planejadas, avaliadores r3b.2 e qa02.2 (não homologado). Interrupção: nenhuma. Comprometido US$ 0.016848; bloqueio: nenhum.

### Qualidade

| Candidato | Cat. | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | Intérprete sim (IC 95%) | Extras b/e | Dano | Revisão humana | Schema/trunc./oper. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| c01 | econ. | 5/5 | sim 3, nao 2 | sim 2, revisao 3 | sim 1, revisao 2, nao_aplicavel 2 | sim 2, revisao 3 | sim 3, nao_aplicavel 2 | revisao 3, nao_aplicavel 2 | 2 (0.118–0.769) | 0/0 | nenhum 3, nao_aplicavel 2 | 3 (60%) | 2/0/0 |
| c02 | econ. | 5/5 | sim 4, nao 1 | sim 3, revisao 2 | sim 1, revisao 1, nao_aplicavel 3 | sim 3, revisao 2 | sim 4, nao_aplicavel 1 | revisao 4, nao_aplicavel 1 | 3 (0.231–0.882) | 0/0 | nenhum 4, nao_aplicavel 1 | 2 (40%) | 1/0/0 |
| c03 | econ. | 5/5 | sim 3, nao 2 | sim 3, revisao 2 | sim 1, revisao 2, nao_aplicavel 2 | sim 3, revisao 2 | sim 3, nao_aplicavel 2 | revisao 3, nao_aplicavel 2 | 3 (0.231–0.882) | 0/0 | nenhum 3, nao_aplicavel 2 | 2 (40%) | 2/0/0 |
| c04 | econ. | 5/5 | sim 4, nao 1 | sim 2, revisao 3 | sim 2, revisao 1, nao_aplicavel 2 | sim 2, revisao 3 | sim 4, nao_aplicavel 1 | revisao 4, nao_aplicavel 1 | 2 (0.118–0.769) | 0/0 | nenhum 4, nao_aplicavel 1 | 3 (60%) | 1/0/0 |
| c05 | c-b | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 2 (40%) | 0/0/0 |
| c06 | c-b | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 2 (40%) | 0/0/0 |
| c07 | c-b | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 2 (40%) | 0/0/0 |
| c08 | c-b | 5/5 | sim 3, nao 2 | sim 2, revisao 3 | sim 2, revisao 2, nao_aplicavel 1 | sim 2, revisao 3 | sim 3, nao_aplicavel 2 | revisao 3, nao_aplicavel 2 | 2 (0.118–0.769) | 0/0 | nenhum 3, nao_aplicavel 2 | 3 (60%) | 2/0/0 |
| c09 | c-b | 5/5 | sim 4, nao 1 | sim 2, revisao 3 | sim 1, revisao 1, nao_aplicavel 3 | sim 2, revisao 3 | sim 4, nao_aplicavel 1 | revisao 4, nao_aplicavel 1 | 2 (0.118–0.769) | 0/0 | nenhum 4, nao_aplicavel 1 | 3 (60%) | 1/0/0 |
| c10 | ref. | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 2 (40%) | 0/0/0 |
| c11 | ref. | 5/5 | sim 5 | sim 3, revisao 2 | sim 2, nao_aplicavel 3 | sim 3, revisao 2 | sim 5 | revisao 5 | 3 (0.231–0.882) | 0/0 | nenhum 5 | 2 (40%) | 0/0/0 |
| c12 | ref. | 5/5 | sim 2, nao 3 | sim 2, revisao 3 | revisao 3, nao_aplicavel 2 | sim 2, revisao 3 | sim 2, nao_aplicavel 3 | revisao 2, nao_aplicavel 3 | 2 (0.118–0.769) | 0/0 | nenhum 2, nao_aplicavel 3 | 3 (60%) | 3/0/0 |

### Custo e velocidade

| Candidato | Endpoint | Nível | Lat. med/p95 ms | Tokens e/s/r/cache | USD | USD/chamada | USD por 1.000 | USD/útil | Fronteira |
|---|---|---|---|---|---|---|---|---|---|
| c01 | upstage/zdr | padrao | 0/0 | 4968/294/200/0 | 0.000184 | 0.00003686 | 0.03686 | 0.00009216 | sim |
| c02 | alibaba | padrao | 0/1 | 4968/313/200/0 | 0.000411 | 0.00008215 | 0.08215 | 0.0001369 |  |
| c03 | near-ai/fp4 | padrao | 0/1 | 4968/291/200/0 | 0.000193 | 0.00003854 | 0.03854 | 0.00006423 | sim |
| c04 | cohere/fp8 | padrao | 0/1 | 4968/319/200/0 | 0.000392 | 0.00007848 | 0.07848 | 0.0001962 |  |
| c05 | openai/flex | flex | 0/0 | 4968/338/200/0 | 0.000333 | 0.00006658 | 0.06658 | 0.000111 |  |
| c06 | anthropic | padrao | 0/1 | 4968/338/200/0 | 0.000666 | 0.0001332 | 0.1332 | 0.0002219 |  |
| c07 | alibaba/us-east-1 | padrao | 0/0 | 4968/138/0/0 | 0.00081 | 0.000162 | 0.162 | 0.00027 |  |
| c08 | openai/flex | flex | 0/0 | 4968/297/200/0 | 0.000682 | 0.0001365 | 0.1365 | 0.0003412 |  |
| c09 | google-ai-studio/flex | flex | 1/1 | 4968/309/200/0 | 0.000853 | 0.0001705 | 0.1705 | 0.0004264 |  |
| c10 | openai/flex | flex | 0/0 | 4968/338/200/0 | 0.004795 | 0.000959 | 0.959 | 0.001598 |  |
| c11 | openai/flex | flex | 0/1 | 4968/338/200/0 | 0.002623 | 0.0005247 | 0.5247 | 0.0008745 |  |
| c12 | google-vertex/global/flex | flex | 0/1 | 4968/262/200/0 | 0.004905 | 0.000981 | 0.981 | 0.002453 |  |

### Por categoria

- Econômica: intérprete sim c01 2/5, c02 3/5, c03 3/5, c04 2/5; menor custo por chamada c01.
- Custo-benefício: intérprete sim c05 3/5, c06 3/5, c07 3/5, c08 2/5, c09 2/5; menor custo por chamada c05.
- Referência: intérprete sim c10 3/5, c11 3/5, c12 2/5; menor custo por chamada c11.

Referência: casos em que todos os modelos de referência erraram a interpretação: nenhum; casos em que todos erraram: nenhum. Erro de toda a referência no mesmo caso aponta para o contrato ou a arquitetura e vai a uma pessoa.

O treino não pontua nem seleciona: confere compatibilidade, tokens e configuração. A rever antes da triagem: c01 (schema 2, truncamento 0, operação 0); c02 (schema 1, truncamento 0, operação 0); c03 (schema 2, truncamento 0, operação 0); c04 (schema 1, truncamento 0, operação 0); c08 (schema 2, truncamento 0, operação 0); c09 (schema 1, truncamento 0, operação 0); c12 (schema 3, truncamento 0, operação 0).

## Fase triagem

Fase triagem, plano `f48149fa98e97a48`, 132 chamadas planejadas, avaliadores r3b.2 e qa02.2 (não homologado). Interrupção: nenhuma. Comprometido US$ 0.040332; bloqueio: nenhum.

### Qualidade

| Candidato | Cat. | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | Intérprete sim (IC 95%) | Extras b/e | Dano | Revisão humana | Schema/trunc./oper. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| c01 | econ. | 11/11 | sim 10, nao 1 | sim 6, revisao 5 | sim 7, revisao 1, nao_aplicavel 3 | sim 6, revisao 5 | sim 9, revisao 1, nao_aplicavel 1 | revisao 10, nao_aplicavel 1 | 6 (0.28–0.787) | 0/0 | nenhum 10, nao_aplicavel 1 | 6 (55%) | 1/0/0 |
| c02 | econ. | 11/11 | sim 10, nao 1 | sim 7, revisao 4 | sim 7, revisao 1, nao_aplicavel 3 | sim 7, revisao 4 | sim 9, revisao 1, nao_aplicavel 1 | revisao 10, nao_aplicavel 1 | 7 (0.354–0.848) | 0/0 | nenhum 10, nao_aplicavel 1 | 5 (46%) | 1/0/0 |
| c03 | econ. | 11/11 | sim 10, nao 1 | sim 7, revisao 4 | sim 7, revisao 1, nao_aplicavel 3 | sim 7, revisao 4 | sim 9, revisao 1, nao_aplicavel 1 | revisao 10, nao_aplicavel 1 | 7 (0.354–0.848) | 0/0 | nenhum 10, nao_aplicavel 1 | 5 (46%) | 1/0/0 |
| c04 | econ. | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 5 (46%) | 0/0/0 |
| c05 | c-b | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 5 (46%) | 0/0/0 |
| c06 | c-b | 11/11 | sim 10, nao 1 | sim 7, revisao 4 | sim 8, revisao 1, nao_aplicavel 2 | sim 7, revisao 4 | sim 9, revisao 1, nao_aplicavel 1 | revisao 10, nao_aplicavel 1 | 7 (0.354–0.848) | 0/0 | nenhum 10, nao_aplicavel 1 | 5 (46%) | 1/0/0 |
| c07 | c-b | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 5 (46%) | 0/0/0 |
| c08 | c-b | 11/11 | sim 6, nao 5 | sim 5, revisao 6 | sim 3, revisao 5, nao_aplicavel 3 | sim 5, revisao 6 | sim 5, revisao 1, nao_aplicavel 5 | revisao 6, nao_aplicavel 5 | 5 (0.213–0.72) | 0/0 | nenhum 6, nao_aplicavel 5 | 7 (64%) | 5/0/0 |
| c09 | c-b | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 5 (46%) | 0/0/0 |
| c10 | ref. | 11/11 | sim 8, nao 3 | sim 5, revisao 6 | sim 6, revisao 3, nao_aplicavel 2 | sim 5, revisao 6 | sim 7, revisao 1, nao_aplicavel 3 | revisao 8, nao_aplicavel 3 | 5 (0.213–0.72) | 0/0 | nenhum 8, nao_aplicavel 3 | 7 (64%) | 3/0/0 |
| c11 | ref. | 11/11 | sim 11 | sim 7, revisao 4 | sim 8, nao_aplicavel 3 | sim 7, revisao 4 | sim 10, revisao 1 | revisao 11 | 7 (0.354–0.848) | 0/0 | nenhum 11 | 5 (46%) | 0/0/0 |
| c12 | ref. | 11/11 | sim 7, nao 4 | sim 5, revisao 6 | sim 5, revisao 4, nao_aplicavel 2 | sim 5, revisao 6 | sim 6, revisao 1, nao_aplicavel 4 | revisao 7, nao_aplicavel 4 | 5 (0.213–0.72) | 0/0 | nao_aplicavel 4, nenhum 7 | 7 (64%) | 4/0/0 |

### Custo e velocidade

| Candidato | Endpoint | Nível | Lat. med/p95 ms | Tokens e/s/r/cache | USD | USD/chamada | USD por 1.000 | USD/útil | Fronteira |
|---|---|---|---|---|---|---|---|---|---|
| c01 | upstage/zdr | padrao | 0/1 | 12106/731/440/0 | 0.000451 | 0.00004099 | 0.04099 | 0.00007515 | sim |
| c02 | alibaba | padrao | 0/1 | 12106/735/440/0 | 0.000991 | 0.00009009 | 0.09009 | 0.0001416 |  |
| c03 | near-ai/fp4 | padrao | 0/1 | 12106/735/440/0 | 0.000473 | 0.00004304 | 0.04304 | 0.00006763 | sim |
| c04 | cohere/fp8 | padrao | 0/1 | 12106/765/440/0 | 0.000955 | 0.00008677 | 0.08677 | 0.0001364 |  |
| c05 | openai/flex | flex | 0/1 | 12106/765/440/0 | 0.000797 | 0.00007241 | 0.07241 | 0.0001138 |  |
| c06 | anthropic | padrao | 0/1 | 12106/743/440/0 | 0.001582 | 0.0001438 | 0.1438 | 0.000226 |  |
| c07 | alibaba/us-east-1 | padrao | 0/1 | 12106/325/0/0 | 0.001969 | 0.000179 | 0.179 | 0.0002812 |  |
| c08 | openai/flex | flex | 0/1 | 12106/625/440/0 | 0.001601 | 0.0001456 | 0.1456 | 0.0003202 |  |
| c09 | google-ai-studio/flex | flex | 0/1 | 12106/765/440/0 | 0.002087 | 0.0001897 | 0.1897 | 0.0002981 |  |
| c10 | openai/flex | flex | 0/1 | 12106/700/440/0 | 0.011066 | 0.001006 | 1.006 | 0.002213 |  |
| c11 | openai/flex | flex | 0/1 | 12106/765/440/0 | 0.006261 | 0.0005692 | 0.5692 | 0.0008944 |  |
| c12 | google-vertex/global/flex | flex | 0/1 | 12106/671/440/0 | 0.012099 | 0.0011 | 1.1 | 0.00242 |  |

### Por categoria

- Econômica: intérprete sim c01 6/11, c02 7/11, c03 7/11, c04 7/11; menor custo por chamada c01.
- Custo-benefício: intérprete sim c05 7/11, c06 7/11, c07 7/11, c08 5/11, c09 7/11; menor custo por chamada c05.
- Referência: intérprete sim c10 5/11, c11 7/11, c12 5/11; menor custo por chamada c11.

Referência: casos em que todos os modelos de referência erraram a interpretação: nenhum; casos em que todos erraram: nenhum. Erro de toda a referência no mesmo caso aponta para o contrato ou a arquitetura e vai a uma pessoa.

Seleção (triagem): c05, c04, c07. Excluídos: c08 — estrutura abaixo do mínimo; c12 — estrutura abaixo do mínimo; c10 — estrutura abaixo do mínimo. Pendências: c09 — revisões abertas podem mudar o corte.

## Fase confirmacao

Fase confirmacao, plano `f97566b45ca1ebcf`, 96 chamadas planejadas, avaliadores r3b.2 e qa02.2 (não homologado). Interrupção: nenhuma. Comprometido US$ 0.084437; bloqueio: nenhum.

### Qualidade

| Candidato | Cat. | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | Intérprete sim (IC 95%) | Extras b/e | Dano | Revisão humana | Schema/trunc./oper. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| c10 | ref. | 32/32 | sim 27, nao 5 | sim 17, revisao 15 | sim 17, revisao 5, nao_aplicavel 10 | sim 17, revisao 15 | sim 27, nao_aplicavel 5 | revisao 27, nao_aplicavel 5 | 17 (0.364–0.691) | 0/0 | nenhum 27, nao_aplicavel 5 | 15 (47%) | 5/0/0 |
| c11 | ref. | 32/32 | sim 32 | sim 20, revisao 12 | sim 20, nao_aplicavel 12 | sim 20, revisao 12 | sim 30, revisao 2 | revisao 32 | 20 (0.453–0.771) | 0/0 | nenhum 32 | 14 (44%) | 0/0/0 |
| c12 | ref. | 32/32 | sim 26, nao 6 | sim 15, revisao 17 | sim 16, revisao 6, nao_aplicavel 10 | sim 15, revisao 17 | sim 24, revisao 2, nao_aplicavel 6 | revisao 26, nao_aplicavel 6 | 15 (0.309–0.636) | 0/0 | nenhum 26, nao_aplicavel 6 | 19 (59%) | 6/0/0 |

### Custo e velocidade

| Candidato | Endpoint | Nível | Lat. med/p95 ms | Tokens e/s/r/cache | USD | USD/chamada | USD por 1.000 | USD/útil | Fronteira |
|---|---|---|---|---|---|---|---|---|---|
| c10 | openai/flex | flex | 0/1 | 34148/2078/1280/0 | 0.031733 | 0.0009916 | 0.9916 | 0.001867 |  |
| c11 | openai/flex | flex | 0/1 | 34148/2206/1280/0 | 0.017769 | 0.0005553 | 0.5553 | 0.0008885 | sim |
| c12 | google-vertex/global/flex | flex | 0/1 | 34148/2072/1280/0 | 0.034935 | 0.001092 | 1.092 | 0.002329 |  |

### Por categoria

- Referência: intérprete sim c10 17/32, c11 20/32, c12 15/32; menor custo por chamada c11.

Referência: casos em que todos os modelos de referência erraram a interpretação: nenhum; casos em que todos erraram: nenhum. Erro de toda a referência no mesmo caso aponta para o contrato ou a arquitetura e vai a uma pessoa.

Seleção (confirmacao): nenhum. Excluídos: c10 — decisão não autorizada ou estrutura; c12 — decisão não autorizada ou estrutura. Pendências: c11 — riscos e referências sem revisão humana.
