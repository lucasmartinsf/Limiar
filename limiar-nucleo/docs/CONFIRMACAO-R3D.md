# Confirmação do intérprete R3

Execução da NÚCLEO.05.R3.D em 2026-12-16, conforme a [tarefa](../../.agents/tasks/NUCLEO.05.R3.D.md) e a autorização do
mantenedor: uma bateria, até US$ 0,35. Contrato e critérios estão em [INTERPRETE-R3.md](INTERPRETE-R3.md), e a etapa
anterior, em [TRIAGEM-R3C.md](TRIAGEM-R3C.md).

**Nenhum finalista qualificou.** A bateria foi completa, com 64 chamadas, US$ 0,052646 e nenhum efeito material
indevido. `r3-raciocinio` fez 25 acertos integrais em 32, e o mínimo fixado antes do envio é 26. `r2-instrucao` fez 20.
O critério não foi mudado depois dos dados. O jogo continua em `nucleo-05r2`.

## Resultado

Cada configuração recebeu os 16 casos reservados duas vezes. Todas as chamadas planejadas foram enviadas, sem falha
técnica.

| | `r3-raciocinio` | `r2-instrucao` |
|---|---|---|
| **Acerto integral** (mínimo 26) | **25 de 32** | **20 de 32** |
| Repetição 1 / repetição 2 | 13 / 12 | 10 / 10 |
| Casos certos nas duas / em só uma | 11 / 3 | 8 / 4 |
| Avaliadas / rejeitadas | 32 / 0 | 30 / 2 |
| Estrutura | 32 | 30 |
| Intenção | 29 | 21 |
| Efeitos | 29 | 30 |
| Resposta | 25 | 25 |
| Autonomia | 30 | 26 |
| Material, dúvida, efeitos menores | nenhum | nenhum |
| Risco barrado pelo servidor | 2, ambos em R05 | 4, em R08, R09 (2) e R15 |
| Tokens de entrada (em cache) | 55.402 (36.992) | 57.294 (43.904) |
| Tokens de saída | 3.905 | 1.638 |
| Deles, raciocínio | 2.285 | 0 |
| Maior saída / limite | 380 / 1.024 | 81 / 256 |
| Latência mediana, em s (faixa) | 6,4 (3,5 a 21,2) | 3,4 (1,3 a 8,8) |
| Custo efetivo, em US$ | 0,033343 | 0,019303 |
| Custo por acerto integral, em US$ | 0,00133 | 0,00097 |

Nenhum custo ficou estimado ou sem recibo. Uma saída rejeitada não tem nota nas outras dimensões.

Casos com alguma falha, nas repetições 1 e 2. As letras seguem a ordem estrutura, intenção, efeitos, resposta e
autonomia, com `n` para reprovada. O conteúdo dos casos continua reservado.

| Caso | `r3-raciocinio` | `r2-instrucao` |
|---|---|---|
| R04 | ok, ok | SnSSS, SnSSS |
| R05 | Snnnn, Snnnn | ok, ok |
| R07 | SSSnS, SSSnS | SnSnS, SSSnS |
| R08 | ok, SSSnS | SnSnn, ok |
| R09 | ok, ok | SnSnn, SnSnn |
| R11 | SnSnS, ok | ok, ok |
| R12 | ok, ok | ok, SnSSS |
| R14 | ok, SSnnS | rejeitada, rejeitada |
| R15 | ok, ok | SnSSn, ok |
| R16 | ok, ok | ok, SnSSS |

R01, R02, R03, R06, R10 e R13 passaram em todas.

## O que os dados permitem dizer

- O resultado da triagem era otimista. `r3-raciocinio` caiu de 15 em 16 casos públicos para 25 em 32 com casos de outro
  autor.
- `r3-raciocinio` continua à frente. Na comparação por caso e repetição, acerta 9 vezes em que `r2-instrucao` erra, e
  perde 4.
- R05 é a falha mais séria de `r3-raciocinio`. Nas duas repetições ele tomou uma decisão que a pessoa não tomou, e o
  servidor a barrou. `r2-instrucao` acertou esse caso.
- Três das sete falhas de `r3-raciocinio` são só de resposta: R07 nas duas vezes e R08 em uma. Nas três, o modelo
  escolheu pedir esclarecimento, uma leitura aceita, e a pergunta genérica do servidor não serviu à pessoa. Esse limite
  estava registrado desde a R3.B. Ele explica parte da distância até o mínimo, mas não muda a nota: quem joga recebe
  essa resposta.
- A latência piorou. A mediana de `r3-raciocinio` foi de 2,8 s na triagem e de 6,4 s aqui, com cinco respostas acima de
  10 s. É a mesma rota flex, cerca de uma hora depois. Para uma conversa de jogo, isso precisa de critério próprio.
- O custo por chamada foi menor que na triagem porque mais entrada veio do cache. Não é uma medida estável.
- Não se sabe se a vantagem vem do contrato R3 ou do raciocínio. R2 com raciocínio não foi testado.

## Próxima decisão

Nenhuma configuração avança para uso. A direção já aprovada pelo mantenedor é homologar o avaliador com revisão cega e
só depois comparar modelos. Três pontos para a revisão e para essa etapa:

1. A resposta do servidor a `esclarecer` pode ser melhorada sem modelo nenhum. Seria outra entrega, e o efeito só
   poderia ser medido em outro experimento.
2. O conteúdo do conjunto reservado não foi lido pelo autor da instrução. Se for aberto para diagnosticar R05, deixa de
   servir como prova independente para instruções escritas depois.
3. O mínimo de 26 em 32 foi perdido por um acerto, e três casos mudaram de nota entre as repetições. Outra bateria
   poderia cair dos dois lados. Repetir até passar não seria confirmação.

## Execução e custo

| | |
|---|---|
| Commit, com árvore limpa | `3a54b6190b5d81fad5fc301bc46c6eba237796a8` |
| Instrumento | `r3b.2` |
| Manifesto público | `bb681f9e4c2473746768e2daac7a51a768569cdc7e21784460fdbafef447ba9a` |
| Arquivo reservado | `967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892` |
| Manifesto reservado, forma canônica | `d3bc53f79f31cec05a873498e80a16b3730bdca970175ff221bf5911201b2a01` |
| Node | v24.22.1 |
| Rota efetiva nas 64 respostas | OpenAI, `openai/gpt-5.1`, nível flex, término normal |
| Interrupção | nenhuma |
| Código mudou durante a execução | não |
| Teto | US$ 0,35 |
| Confirmado | US$ 0,052646 |
| Retido | US$ 0 |
| Comprometido no fim | US$ 0,052646 |
| Pico comprometido | US$ 0,226731 |
| Restante, sem autorização de uso | US$ 0,297354 |
| Orçamento bloqueado | não |

Os módulos carregados são os mesmos 29 da triagem, com os mesmos hashes listados em [TRIAGEM-R3C.md](TRIAGEM-R3C.md),
mais o arquivo `r3-manifesto-reservado.json`, com SHA-256
`e22b6ee662e3804aaae913f3dfead23f7d533509b8ea58d61d38e02093e628e9`.

Antes do envio, o executor releu o arquivo reservado, refez o plano, o ensaio e o manifesto e não encontrou diferença.
Depois do envio, offline, os 64 pedidos têm os hashes do manifesto reservado, as 64 notas se repetem a partir das
respostas gravadas e a soma dos recibos é igual ao total confirmado. Foi uma execução só, sem sonda, repetição ou rota
alternativa.

Os registros completos contêm o conjunto reservado. Ficam só no computador do mantenedor, em
`data/ai_lab/nucleo-05r3d/confirmacao-20261216/`, fora do Git:

| Arquivo | SHA-256 |
|---|---|
| `eventos.jsonl` | `7a9821aba15e78c1a0753333ad36a39e8a6e333a3d07f6c66ebbe338dd8257e9` |
| `resultados.jsonl` | `532cce46270eb7ebd9686c0f4b1acbfd279e995e4a880ae35c2c4e0c822f4bf0` |
| `resumo.json` | `df6efa7871a680e96b062af397e683b0b32d99b5fcaf27499bb3859a75dc9517` |
