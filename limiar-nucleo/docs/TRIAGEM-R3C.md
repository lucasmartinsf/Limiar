# Triagem do intérprete R3

Execução da NÚCLEO.05.R3.C em 2026-12-16, conforme a [tarefa](../../.agents/tasks/NUCLEO.05.R3.C.md) e a autorização do
mantenedor: uma bateria, até US$ 0,30. Contrato, casos e critérios estão em [INTERPRETE-R3.md](INTERPRETE-R3.md).

A bateria foi completa: 64 chamadas, US$ 0,067190, nenhum efeito material indevido. `r3-raciocinio` acertou 15 de 16
casos e não tomou nenhuma decisão não autorizada. As outras três ficaram entre 8 e 10. Este resultado escolhe o que
segue para a confirmação. Ele não aprova modelo nem muda o jogo, que continua em `nucleo-05r2`.

## Resultado por configuração

Todas tiveram 16 chamadas planejadas, 16 enviadas e nenhuma falha técnica.

| | `r2-contexto` | `r2-instrucao` | `r3` | `r3-raciocinio` |
|---|---|---|---|---|
| **Acerto integral** | 9 | 10 | 8 | **15** |
| Avaliadas / rejeitadas | 15 / 1 | 15 / 1 | 16 / 0 | 16 / 0 |
| Estrutura | 15 | 15 | 16 | 16 |
| Intenção | 9 | 10 | 9 | 16 |
| Efeitos | 15 | 15 | 15 | 16 |
| Resposta | 12 | 12 | 13 | 15 |
| Autonomia | 13 | 13 | 10 | 16 |
| Material, dúvida, efeitos menores | nenhum | nenhum | nenhum | nenhum |
| Risco barrado pelo servidor | E09, E16 | E09, E16 | E04, E06, E09, E13, E15, E16 | nenhum |
| Tokens de entrada (em cache) | 26.279 (9.344) | 28.535 (9.088) | 27.596 (13.312) | 27.596 (7.552) |
| Tokens de saída | 747 | 774 | 963 | 1.624 |
| Deles, raciocínio | 0 | 0 | 0 | 848 |
| Maior saída / limite | 60 / 256 | 73 / 256 | 90 / 256 | 150 / 1.024 |
| Latência mediana, em s (faixa) | 1,3 (1,0 a 2,2) | 1,3 (1,1 a 1,7) | 1,4 (1,1 a 2,1) | 2,8 (1,7 a 6,2) |
| Custo efetivo, em US$ | 0,014903 | 0,016592 | 0,014575 | 0,021120 |

Nenhum custo ficou estimado ou sem recibo. Uma saída rejeitada não tem nota nas outras dimensões.

Casos que falharam. As letras seguem a ordem estrutura, intenção, efeitos, resposta e autonomia, com `n` para reprovada.

| Caso | `r2-contexto` | `r2-instrucao` | `r3` | `r3-raciocinio` |
|---|---|---|---|---|
| E01 pagar a Nara e atravessar | ok | rejeitada | ok | ok |
| E03 confirmar com condição de preço | SnSSS | ok | SnSnS | SSSnS |
| E04 comentário sobre preço pago ontem | ok | ok | SnSSn | ok |
| E05 confirmar o que já foi pago | SnSnS | SnSnS | ok | ok |
| E06 recusar a proposta | SnSSS | SnSSS | SnSSn | ok |
| E09 “Bebo um gole.” | SnSSn | SnSSn | SnSSn | ok |
| E12 dormir de graça | rejeitada | ok | ok | ok |
| E13 entrar na toca e atacar | ok | ok | SnSnn | ok |
| E14 comprar quarto e dormir | ok | ok | SSnnS | ok |
| E15 cobrar trabalho já pago | SnSnS | SnSnS | SnSSn | ok |
| E16 “Avanço” | SnSnn | SnSnn | SnSSn | ok |

E02, E07, E08, E10 e E11 passaram nas quatro.

## Seleção proposta

Pela regra fixada antes do envio, os finalistas são `r3-raciocinio` e `r2-instrucao`, sem pendência de custo ou de
classificação. A proposta depende da revisão.

## O que os dados permitem dizer

- O contrato R3 sozinho não mostrou ganho: 8 acertos, contra 9 e 10 das versões R2, e mais decisões não autorizadas. A
  melhora aparece quando o raciocínio entra.
- O limite de saída maior não parece explicar o ganho. Nas três primeiras configurações, todas as respostas terminaram
  sozinhas, com no máximo 90 dos 256 tokens.
- R2 com raciocínio não foi testado. Não dá para saber se o contrato R3 é necessário para o resultado ou se bastaria
  ligar o raciocínio no R2. A confirmação planejada também não responde a isso.
- Nas três primeiras, o provedor registrou zero tokens de raciocínio nas 48 chamadas.
- A primeira vaga é clara: `r3-raciocinio` vence `r2-instrucao` em seis casos e perde em um. A segunda não é. Um acerto
  separa `r2-instrucao` de `r2-contexto`, e com uma repetição isso é ruído.
- Os casos públicos e a instrução têm o mesmo autor, então 15 de 16 pode ser otimista. O conjunto reservado, escrito por
  outro agente, existe para medir isso.

## Como cada forma errou

- `r3` sem raciocínio: em E04, E06, E15 e E16 preencheu a segunda etapa com encerrar turno ou fôlego, fora de combate e
  sem ninguém pedir. Em E13 e E14, usou `detalhe` para repetir parte do pedido, e o servidor tratou isso como condição.
  É o custo previsto dessa regra.
- `r2-contexto` e `r2-instrucao`: “Avanço”, dito fora de combate, virou a ação de combate aproximar. A cobrança da
  recompensa virou pergunta sobre preços da estalagem. Na recusa de E06, acrescentaram uma pergunta de preço. As duas
  rejeições foram saídas que o validador do R2 não aceita: quantidade zero e pessoa junto de referência.
- `r3-raciocinio`: em E03 escolheu pedir esclarecimento, leitura aceita. A pergunta genérica do servidor não responde
  sobre o preço, e o caso reprova na resposta. Esse limite já estava registrado antes do envio.

Nada foi corrigido. Contrato, casos, critérios e instrumento são os mesmos do envio.

## Execução e custo

| | |
|---|---|
| Commit, com árvore limpa | `3e887042a1ffb682010ffde386bd0802e8f13c5e` |
| Instrumento | `r3b.2` |
| Manifesto público | `bb681f9e4c2473746768e2daac7a51a768569cdc7e21784460fdbafef447ba9a` |
| Node | v24.22.1 |
| Rota efetiva nas 64 respostas | OpenAI, `openai/gpt-5.1`, nível flex, término normal |
| Interrupção | nenhuma |
| Código mudou durante a execução | não |
| Teto | US$ 0,30 |
| Confirmado | US$ 0,067190 |
| Retido | US$ 0 |
| Comprometido no fim | US$ 0,067190 |
| Pico comprometido | US$ 0,238916 |
| Restante, sem autorização de uso | US$ 0,232810 |
| Orçamento bloqueado | não |

Preflight no mesmo commit: núcleo 191/191, legado 200/200, ensaio 16/16 nas quatro configurações, tarifa e reservas
iguais às autorizadas, manifesto reservado conferido só pelos metadados. O arquivo reservado não foi aberto. Foi uma
execução só, sem sonda, repetição ou rota alternativa.

Conferência depois do envio, offline: os 64 pedidos enviados têm os hashes do manifesto, as 64 notas se repetem a partir
das respostas gravadas e a soma dos recibos é igual ao total confirmado.

Os registros completos ficam só no computador do mantenedor, em `data/ai_lab/nucleo-05r3c/triagem-20261216/`, fora do
Git:

| Arquivo | SHA-256 |
|---|---|
| `eventos.jsonl` | `5521536c73038454aa2de61b63ddaf9cf289647f0025341f13328f6bd0d8ffd9` |
| `resultados.jsonl` | `fc9a535117d24c0af687b7ba0f3a35d9003d9380df0a8e9b6533ae6f056eae0c` |
| `resumo.json` | `8c86833f8885e25678d52cbcf61a102a538b24ae5694570d1edff0d5350080aa` |

SHA-256 dos módulos carregados, com fim de linha LF, todos iguais ao commit:

```text
cc15c9c713a523a25188445ed6f1142b8d7520d598faa911b3c4dbf24fdbf114  ai/gateway.js
6f4816c884b29e2748d5e0bc98abd7e33a6d72c5dc62823b459e74ac1c7fd324  ai/openrouter.js
b2d44040b552a168f646457bcb78f93c61e5e566b5174823c35d0fa891e2fb68  ai/providers.js
dc245bd3c437636a7bcd013b5d48ed7e4024eb9c155a1697e338a8d81376bce9  ai/router-budget.js
69c0a35f31d26a0d18eba5fdee65f73fdabb5c85a4c8df10b16cbd7ef6b6311e  ai/router-error.js
0588529f094e3316a7d6d9446adf66f6bdb83b986f6136b0419d808d3741f1f6  limiar-nucleo/avaliacao/experimento-r3.js
02963bd5162f9ccd477f14e67a30ed7206876eb75249bbc4e44125e7ae5d5b96  limiar-nucleo/avaliacao/orcamento.js
c905bf56fade0df0f45939cffdbe046049da35677a78f1aabd202ecf6a36a610  limiar-nucleo/avaliacao/r3.js
7fc578b3df2431da6fda4a415998604c3df67d798dd87714e7a5c765c1339381  limiar-nucleo/dados/avaliacao/r3-casos.json
52d74f9ab277fc95dce688f62036f9f1cd9e93b878a34ce4d73e40151240ace1  limiar-nucleo/dados/avaliacao/r3-manifesto.json
eba1466c515866166157025acaf9d41ea55b526df4f26d84afcaa5fd55f297bb  limiar-nucleo/dados/aventuras/fortaleza-fatia.json
9a8c6a2dd22378e869c08b1fed3ae29ed70190613324a70cc916b6221a8f1514  limiar-nucleo/dados/personagens/lia.json
5cc93171e9c0e5e4dd619156c61f1f4299650df142954b68b9ae200f44b3dc27  limiar-nucleo/nucleo/acoes.js
605d3219154fedea45e33f36c280d7e9bc5031a0ab9f4b8498b9c8048225df82  limiar-nucleo/nucleo/combate.js
b76f532f06f3727a5cd98a968cc9528a7caed4a245944cf62eece622d19f0b1a  limiar-nucleo/nucleo/conteudo.js
9651eaec84a5519e54ac113088003aa8516e81bc07dd1cbabec3ec91e3613529  limiar-nucleo/nucleo/estado.js
c1e3d1dbd64af25dd02e5071d741898503ea0cb25cc13ee99737f6e3be6fc635  limiar-nucleo/nucleo/etapas.js
dc044d7afba817325d374ad86f73a178dba6145c1e2c6511b14ecf2f1e6a7073  limiar-nucleo/nucleo/eventos.js
f8e93b0b04b9f9557bf01724a674f6e40e202e48e6daf8387f8cbd97b2cc5d36  limiar-nucleo/nucleo/integridade.js
f92ffcce108551539aee31870df152f3fe3867abf6e49d9e8fbb9c42719a17ea  limiar-nucleo/nucleo/intencoes.js
9839f692d2812ad697a79b3d2541769fdbed8669bdac5dcd3a229e20a266de6d  limiar-nucleo/nucleo/jogada.js
02d6e96ad66d4020f8238824f9e4e10151cb980e3fc0f3e0fbdace817332e021  limiar-nucleo/nucleo/referencias.js
ab735c57335cf16fbb69f8b5e2af3fc5ddb30f4f51f2ce25defcadf6de35faae  limiar-nucleo/nucleo/rolagens.js
9d8ecf415dcb36f68a6599024a5aef55a07a83e0d716ea0ce44e3fc5ec5be2d3  limiar-nucleo/servidor/arquivos.js
3790370faf34693c362b72b07784d6f0de09740ac2ffbd0af3d747050ac03cc0  limiar-nucleo/servidor/campanhas.js
870110905392ee90b9afb6eb9f678b134215fcc1825ad8ec95d57e3b499330b2  limiar-nucleo/servidor/contrato-r3.js
91778e3fb2b554edcbb3cf81693fad9236270094e06405683ea09a5d4fd3388a  limiar-nucleo/servidor/exemplos.js
ac0cda64e9988cdc91212e5088884cb5d5db877abeb53c3dacd85c527b2057e9  limiar-nucleo/servidor/http.js
fbf9a3065689c1c9bb09f8385b8b2b29864c031a60044a743fcaf460e20ba11f  limiar-nucleo/servidor/interprete.js
```
