# NÚCLEO.BENCH.01 — executor de inferência real

Autorizado pelo mantenedor em 18/12/2026, 14:11 UTC: implementar o executor real com testes **só offline**, usando os
mecanismos financeiros e de segurança já definidos. **Nenhuma inferência paga foi feita.** Executar uma rodada
depende de nova autorização do mantenedor. Sem merge automático.

A matriz aprovada em 18/12 (`8a51af2b327c0d8ba12395db8742f9c1dec464e6e65ebf4c99321f090daa2ffe`, commit `26aa721`)
foi **recongelada pela BENCH.01.1** (abaixo) em
`4624b3ff9087e64a3647c81b90ea20d953e21cfb6d73c1a54d2ff111601dae49` (`ea1f165`) e **de novo pela BENCH.01.2** em
`ffa2f8833db041beb91bea7fa91e844835f94547db02a277fa1be47696e93216` (`b006fcc`, a do treino): nas duas vezes só os
hashes de `bench01.js` e `bench01-caixa.js` mudaram. Para a triagem foi **recongelada em
`a47797dd3b0d794821c7980a034c0657d339a1878102d8e63639f4dd6de888cc`** (abaixo): c01 e c04 sem esforço, a fase
`compatibilidade` e o limite dela; planos de treino e triagem, casos, tarifas, demais candidatos, critérios,
avaliadores, intérprete e contrato seguem iguais. A nova matriz vale depois da revisão do GPT e da aprovação do
mantenedor. O executor fica fora da matriz e a confere antes de qualquer envio.

## Primeira execução do treino (18/12/2026, 23:49 UTC)

Autorizada pelo mantenedor, no commit `9d1cc01`, pasta `data/ai_lab/bench01/real/treino` (fora do Git). Matriz e
catálogo conferidos (os doze iguais à cotação). Cinco chamadas confirmadas (c12, c10, c11, c03, c02, caso E16). A
sexta, `treino-c07-E16-1`, não teve resposta em 45 s: ficou sem recibo, e a caixa bloqueou a rodada inteira. As outras
54 não foram enviadas. Gasto liquidado US$ 0,004456; reserva da c07 retida, US$ 0,003402; comprometido US$ 0,007859.
A pasta e o diário são preservados como estão.

## BENCH.01.1 — isolamento de falhas operacionais por candidato

Aprovada pelo mantenedor em 19/12/2026, 00:24 UTC.

- **Tempo esgotado suspende só o candidato.** É o corte de 45 s da ponte antes de qualquer retorno. O executor o
  reconhece (`tempo_esgotado` em `eventos.jsonl`), o caminho de chamada liquida a operação como `TIMEOUT`, e a caixa
  deixa de reservar para aquele candidato na rodada (recusa `tempo`). Os outros seguem.
- **A reserva fica inteira comprometida**, separada do gasto confirmado: `retido` e `semRecibo` por candidato, e
  `confirmado` e `semRecibo` no total. O relatório mostra os dois.
- **Sem nota de qualidade.** A linha do tempo esgotado tem `origem: tempo_esgotado` e `notas: null`. Conta como falha
  operacional e fica fora da latência.
- **Sem retry e sem fallback.** Nada é reenviado, nem na retomada; o suspenso continua suspenso, porque a caixa
  reconstrói a suspensão pelo diário.
- **Continuam bloqueando a rodada inteira:** ausência de recibo por qualquer outro motivo (erro do provedor, thread da
  ponte sem resposta, interrupção do processo), custo acima da reserva, fallback, limite da rodada e **tempo esgotado
  em 3 chamadas seguidas**, que aponta para rede ou provedor (falha sistêmica).
- **`concluida`** no resumo: sem interrupção nem fallback, e cada chamada registrada ou de candidato suspenso.
  `completo` segue exigindo todos os candidatos sem suspensão.

### Continuação de uma rodada interrompida

`--continuar-de <pasta>` abre uma rodada nova que leva a anterior, sem tocar nela e sem reenviar nada. Só é aceita se
houver continuidade auditável e condições equivalentes:

1. Mesma fase, candidatos, plano, limites, teto e bateria. Matriz da origem: a aprovada ou a anterior (`8a51af2b…`).
2. Código igual ao da origem, exceto os módulos que a BENCH.01.1 mudou (bench01.js, caixa, executor, ponte e a
   matriz). Qualquer outro diferente recusa.
3. Diário, resultados e eventos coerentes: cada reserva liquidada uma vez, cada liquidação com uma linha e um envio,
   recibo dentro da reserva, sem fallback, recusa, thread sem resposta ou erro crítico.
4. Toda ausência de recibo precisa ser tempo esgotado: já registrada como `TIMEOUT`, ou, na rodada anterior à
   BENCH.01.1, provada por envio registrado, nenhum retorno e pelo menos 45 s. Erro do provedor não passa.
5. **Equivalência dos pedidos:** para cada operação da origem, o código novo monta o pedido pelo mesmo caminho
   (intérprete, contrato e o adaptador real na ponte) e o corpo é comparado, por hash, ao enviado. A ponte só registra
   o hash (`captura`) e não envia nada. Uma diferença recusa a continuação inteira, antes da caixa.

Aceita, a caixa nova importa o diário de origem (registro `importacao` com o hash dele; o tempo esgotado provado vira
`TIMEOUT`, com o status original e a prova ao lado). As respostas válidas entram em `resultados.jsonl` como estão, com
`importado`; o tempo esgotado entra sem nota. O gasto já comprometido conta nos mesmos limites aprovados, de modo que o
treino inteiro segue com teto US$ 1,00. O manifesto guarda `continuacaoDe` com os hashes dos arquivos da origem.

**Prevenção de cobrança duplicada:** uma pasta nova com a mesma fase e o mesmo plano de uma rodada já gravada em
`data/ai_lab` é recusada sem `--continuar-de`; uma origem só pode ser continuada uma vez (encadeamento continua a mais
recente), e uma rodada já continuada **não pode ser retomada** (só a continuação mais recente). A retomada de qualquer
pasta segue sem reenviar o que o diário registra.

**Trava do plano** (revisão do GPT no PR #20): antes de qualquer conferência de duplicidade, o executor cria com `wx`
`data/ai_lab/bench01-travas/<fase>-<hash do plano>.trava`, compartilhada por todas as pastas. Rodada nova, retomada e
continuação do mesmo plano nunca correm juntas; a segunda é recusada sem gravar nada. A trava é solta no fim da rodada,
com sucesso ou erro. Trava órfã (processo morto à força) é removida por uma pessoa depois de conferir os diários; uma
execução recusada nunca a remove. A trava por pasta da caixa continua valendo.

Conferido offline contra a rodada real de 18/12 (sem rede, ponte com a rede falsa dos testes): origem aceita, cinco
respostas reaproveitáveis, o tempo esgotado da c07 provado (45.016 ms, envio sem retorno) e os **seis pedidos
idênticos por hash** aos enviados.

## Continuação do treino (19/12/2026, 01:14 UTC)

Autorizada pelo mantenedor depois do merge do PR #20 (`ea1f165`), pasta `data/ai_lab/bench01/real/treino-2`,
`--continuar-de treino`. As seis operações da origem foram importadas sem reenvio, e a c07 seguiu suspensa. Saíram
quatro chamadas: c05 e c06 corretas, c01 truncada (os 2.048 tokens de saída gastos em raciocínio, cobrada) e c08 com
**HTTP 429** do fornecedor ("rate-limited upstream", em 0,6 s, sem uso). Pela regra da BENCH.01.1, só o tempo
esgotado isolava: o 429 ficou sem recibo e a caixa bloqueou a rodada na 10ª chamada. Confirmado acumulado
US$ 0,005275; reservas sem recibo US$ 0,005421 (c07 0,003402 e c08 0,002019); comprometido US$ 0,010696. A pasta é
preservada como está.

## BENCH.01.2 — política central de isolamento de falhas operacionais

Aprovada pelo mantenedor em 19/12/2026, 01:16 UTC. Uma única função, `classificarFalha` em
[bench01-executor.js](../avaliacao/bench01-executor.js), decide se uma chamada sem recibo é falha do candidato. Ela
serve à execução (com a resposta da ponte) e à continuação (com os eventos gravados da origem). Toda falha sem recibo
ganha um evento `classificacao_falha` em `eventos.jsonl`, com o resultado.

**Suspendem só o candidato** (status na caixa e situação na linha):

| Falha | Prova exigida | Status | Situação |
|---|---|---|---|
| Tempo esgotado | um envio, nenhum retorno e o corte de 45 s da ponte (numa rodada anterior à BENCH.01.1, ≥ 45 s medidos) | `TIMEOUT` | `tempo_esgotado` |
| HTTP 429 explícito | um envio, um retorno 429 com erro estruturado, sem evidência de uso ou cobrança | `RATE_LIMIT` | `limite_taxa` |
| HTTP 5xx estruturado | um envio, um retorno 5xx com erro estruturado, sem evidência de uso ou cobrança | `PROVIDER_5XX` | `erro_provedor` |

Erro estruturado (revisão do GPT no PR #21): o corpo, `error` e, se vier, `error.metadata` são objetos (não nulos,
não arrays); `error` tem `message` em texto ou `code` numérico; `error.code`, se vier, é igual ao HTTP;
`provider_name`, se vier, é texto e é o fornecedor do candidato. Evidência de uso ou cobrança é qualquer chave, no corpo,
em `error` ou em `error.metadata`, que fale de uso, custo, tokens, cobrança, crédito, preço ou valor, ou `choices`,
mesmo com valor nulo ou zero. Formato inesperado ou evidência financeira ambígua não isola: a rodada bloqueia.

Em todas, a reserva fica inteira comprometida, à parte do confirmado; a linha tem `notas: null`, fica fora da
latência e conta em `falhasIsoladas` e `falhasOperacionais`; nada é reenviado e não há fallback. A caixa recusa nova
reserva ao candidato (recusa `suspenso`) e refaz a suspensão pelo diário na retomada e na continuação.

**Interrompem a rodada inteira:** três falhas operacionais seguidas, de qualquer tipo e de quaisquer candidatos;
autenticação, autorização ou saldo (401, 402, 403); outro 4xx; 2xx com erro; corpo ilegível; erro com uso ou custo;
erro que nomeia outro fornecedor; thread da ponte sem resposta; recusa local, fallback; qualquer ausência de recibo
sem classificação segura; custo acima da reserva e limite da rodada.

**Continuidade:** a continuação aceita origem da matriz aprovada ou das anteriores aprovadas (`8a51af2b…` e
`4624b3ff…`), com os mesmos módulos livres da BENCH.01.1. Ausência de recibo na origem passa pela mesma
`classificarFalha`, sobre os eventos gravados; a liquidação importada recebe o status classificado, com o original e a
evidência (tempo, hash do envio, HTTP e hash do retorno) ao lado. O manifesto guarda `continuacaoDe.isoladas` e
`continuacaoDe.falhas`.

Conferido offline contra `treino-2` (sem rede, ponte com a rede falsa dos testes, caixa descartável fora de
`data/ai_lab`): origem aceita (matriz `4624b3ff…`, commit `ea1f165`), oito respostas reaproveitáveis, c07 já como
`TIMEOUT`, o 429 da c08 classificado como `RATE_LIMIT` (583 ms, retorno 429 com hash), os **dez pedidos idênticos por
hash** aos enviados. A caixa importada fica sem bloqueio, com c07 e c08 suspensas, confirmado US$ 0,005275, sem
recibo US$ 0,005421 e comprometido US$ 0,010696, que saem do teto de US$ 1,00. Nenhum arquivo de `treino-2` mudou.

## Treino concluído (19/12/2026, 02:12 UTC)

Autorizado depois do merge do PR #21 (`b006fcc`), pasta `data/ai_lab/bench01/real/treino-3`, `--continuar-de
treino-2`. As dez chamadas anteriores foram importadas sem reenvio; saíram 42, sem nenhuma falha operacional nova.
c07 (tempo esgotado) e c08 (HTTP 429) ficaram suspensas com uma chamada cada. Confirmado US$ 0,031033; sem recibo
US$ 0,005421; comprometido US$ 0,036454. Intérprete certo: c10 5/5; c02 e c11 4/5; c05, c06, c09 e c12 3/5; c03 e c04
2/5; c01 0/5. Truncamentos: c01 5/5 e c04 3/5, sempre com toda a saída gasta em raciocínio. As três pastas do treino
ficam como estão.

## Preparação da triagem (19/12/2026, 02:20 UTC)

Decisões do mantenedor depois da revisão do treino pelo GPT:

- **Os doze candidatos seguem.** c07 e c08 voltam na triagem: ela é uma rodada nova, com caixa e pasta próprias, e a
  suspensão do treino não passa para ela. O histórico das falhas operacionais fica em `treino-3` (linhas, diário e
  `continuacaoDe`), e o relatório do treino o registra.
- **c01 e c04 sem esforço** (`esforco: null`, sem `reasoning` no pedido), com a saída de **2048 tokens preservada**.
  Os outros dez ficam como estavam. A justificativa de cada um no arquivo de candidatos registra a mudança e a evidência.
- **Fase `compatibilidade`**: uma chamada para cada configuração alterada (c01 e c04), no caso E01 do treino, em que as
  duas truncaram. Mesmo executor, caixa, trava, catálogo e matriz; não pontua nem seleciona. Teto proposto US$ 0,01
  (pior caso das duas chamadas US$ 0,0013), a aprovar com a matriz. Não há outro caminho novo.
- **Triagem**: os onze casos e as 132 chamadas planejadas, plano `f48149fa…7684` igual; teto US$ 1,00.

Custos recalculados (`bench01.js custos`, cotação de 18/12): triagem com 132 chamadas, estimativa US$ 0,063,
conservadora 0,428 e **pior caso 0,577**, abaixo do teto de 1,00; c01 e c04 custam no pior caso US$ 0,00048 e
0,00083 por chamada. Sem esforço o pior caso não muda, porque é a saída inteira; a estimativa usa o perfil sem
raciocínio. Total das três fases sem a compatibilidade: estimativa 0,225, pior caso 2,04.

Ordem proposta, depois da aprovação: compatibilidade; revisão do resultado de c01 e c04; triagem.

## Compatibilidade e triagem (19/12/2026)

- **Compatibilidade** (`real/compatibilidade`, 02:38 UTC): c01 e c04 terminaram completas e certas no E01.
  - c01 sem raciocínio: 61 tokens, 2,0 s.
  - c04 ainda raciocina por padrão: 1.925 de 2.006 tokens, 24,4 s.
  - Custo US$ 0,000439.
- **Triagem** (`real/triagem`, 02:40 UTC, matriz `a47797dd…88cc`): 123 de 132 chamadas.
  - c07 suspensa por tempo esgotado no E06, sozinha.
  - Nenhum erro crítico nem dano; nenhum 429 nem fallback.
  - Confirmado US$ 0,066636; comprometido US$ 0,070113.
  - Proposta automática: c10, c02, c08, com corte c08/c11 e 20 interpretações em revisão.

## Parecer pós-triagem e finalistas (20/12/2026, 01:33 UTC)

Revisão offline das pendências (`real/triagem/revisao-pos-triagem.md`), seguida da revisão independente do GPT e da
decisão do mantenedor:

- **Aprovadas** as 19 interpretações em revisão semanticamente compatíveis, inclusive **c05-E15**, aprovada
  explicitamente. Todas são leituras aceitas com a fala do jogador no `detalhe`.
- **Reprovada** c03-E06 (`naoSuportada`: não registra a recusa da compra pendente).

O parecer fica à parte, em `real/triagem/parecer-triagem.json`:
- SHA-256 `7bcb8282bf55e3ab2a91dba89391a85d75fcae7b5349f0c75252e8d9947b8330`;
- versão `bench01-parecer-triagem.1`;
- traz o hash de `resultados.jsonl`, que não mudou (`aa35e13d…9591`).

Avaliador, matriz, critérios e resultados originais ficam como estão. Com o parecer aplicado a uma cópia das linhas,
`resumir` e `selecionar` congelados dão:

| Ordem | Cand. | Interpretação | Autonomia "não" | Efeitos | US$/útil | Lat. med / P95 |
|---|---|---|---|---|---|---|
| 1 | c10 | 11 | 0 | 10 | 0,000993 | 1,6 / 2,3 s |
| 2 | c02 | 10 | 0 | 9 | 0,000123 | 2,7 / 7,4 s |
| 3 | **c05** | 10 | 1 | 10 | **0,000078** | 2,7 / 11,0 s |
| 4 | c08 | 10 | 1 | 10 | 0,000279 | 3,2 / 4,7 s |
| 5 | c11 | 9 | 1 | 10 | 0,000997 | 1,5 / 2,7 s |

**Finalistas: c10, c02 e c05.**
- c05 e c08 empatam nos três primeiros critérios; c05 passa pelo custo por interação útil.
- `selecionar` ainda marca c08 no corte, porque a regra compara interpretações e revisões abertas. Não sobra revisão
  aberta: é o empate, decidido pelo desempate congelado.
- Fora da ordem: c03 e c04 (truncamento) e c07 (execução incompleta).

**Previsão da confirmação com os finalistas reais** (`planoCustos`, cotação vigente, maior pedido público): 96
chamadas, 32 por finalista.
- Estimativa US$ 0,058, conservadora 0,434, **pior caso 0,557**. Com os três mais caros eram 0,134 / 0,929 / 1,205.
- Pior caso por chamada: c10 US$ 0,01509 (0,483 nas 32), c02 0,00132 (0,042), c05 0,00100 (0,032).
- Cabem nos limites aprovados: US$ 0,025 por chamada, 0,50 por candidato e 1,25 na rodada.
- **Folga da c10:** com pedidos maiores, o pior caso cresce. Se o maior pedido da bateria passar de cerca de 8.100
  bytes (12% acima do maior público), a c10 passa de US$ 0,50 no pior caso. O tamanho é medido antes de qualquer
  envio.
- Teto da confirmação: **US$ 0,60**, aprovado pelo mantenedor em 20/12/2026, 01:40 UTC. A execução ainda depende da
  bateria inédita e do hash registrado.

## Confirmação executada (20/12/2026, 02:57 UTC)

Autorizada pelo mantenedor com a bateria inédita do GPT:
- SHA-256 registrado `df7e6f50b592d5179dfeb71e5e48222b8d7ceb45ae0fcbec24c02d486b137550`, 22.863 bytes, conferidos.
- 16 casos, prontos e com a cobertura exigida.
- O operador conferiu só agregados e marcadores, sem ler o conteúdo.

Configuração da rodada:
- Finalistas c10, c02 e c05.
- `--limite-rodada 0.6 --teto 0.6`: o executor exige teto igual ao limite da rodada.
  - A primeira tentativa, só com `--teto 0.6`, foi recusada antes de criar pasta ou enviar algo.
- Maior pedido da bateria: 7.288 bytes, contra 7.249 do maior público.
- Pior caso da rodada: US$ 0,571; o da c10 ficou em 0,494.

Resultado:
- 96 de 96 chamadas, sem interrupção, falha operacional, truncamento ou dano.
- Confirmado US$ 0,035366, sem reserva sem recibo.
- Pasta `real/confirmacao`.

| Cand. | Interpretação sim / revisão / não | Autonomia "não" | Estrutura | Lat. med / P95 | US$/chamada | US$/útil |
|---|---|---|---|---|---|---|
| c10 | 22 / 10 / 0 | 0 | 32/32 | 1,8 / 2,8 s | 0,000949 | 0,001381 |
| c02 | 22 / 8 / 2 | **1** (negação, barrada) | 32/32 | 2,6 / 7,3 s | 0,000104 | 0,000152 |
| c05 | 17 / 13 / 2 | 0 | 32/32 | 1,4 / 2,9 s | 0,000051 | 0,000097 |

Seleção automática pelos critérios congelados: **nenhuma ainda**.
- **c02 excluída**: decisão não autorizada.
- **c10 e c05 pendentes**: riscos, referências e interpretações em aberto esperam revisão humana.
- O mínimo é 26 de 32. Faltam 4 aprovações à c10 (de 10 abertas) e 9 à c05 (de 13 abertas).
- Os 4 casos de condição ficaram em revisão para os três, como o backlog previa (E03).

## Encerramento da BENCH.01 (20/12/2026, 03:41 UTC)

**Decisão formal do mantenedor**, depois da avaliação do GPT e da auditoria independente do Claude:

| Candidato | Papel |
|---|---|
| c05 — GPT-6 Luna (`openai/flex`, esforço `low`, saída 2048) | intérprete principal do Alpha |
| c10 — GPT-5.1 Flex (`openai/flex`, esforço `low`, saída 2048) | intérprete alternativo, selecionável manualmente |
| c02 — Qwen 4 35B-A3B | excluído pelo critério de autonomia |

**Pareceres registrados** (em `data/ai_lab/bench01/real`, fora do Git, com hash)

- Triagem:
  - revisão pós-triagem do Claude: `triagem/revisao-pos-triagem.md` (`c9bca4f5…5b13`);
  - parecer do GPT aplicado por decisão do mantenedor: `triagem/parecer-triagem.json` (`7bcb8282…8330`). São 19
    interpretações aprovadas e c03-E06 reprovada.
- Confirmação:
  - avaliação do GPT, sobre os resultados locais. O texto dela não passou por este repositório; a decisão do
    mantenedor a registra;
  - auditoria independente do Claude. O parecer cego foi gravado antes de revelar os candidatos:
    `confirmacao/parecer-cego.json` (`cfef2950…418e`). O relatório é `confirmacao/avaliacao-independente.md`
    (`a59452e4…e38f`, com errata).
- Resultados originais intactos: `triagem/resultados.jsonl` `aa35e13d…9591`, `confirmacao/resultados.jsonl`
  `a06fdd9c…1b15`. A bateria `df7e6f50…7550` está fora do Git, e seu conteúdo não entra em documentos.

**Resultados pelos critérios congelados.** A confirmação aplica o mínimo de 26/32 de interpretação, no máximo uma falha
de estrutura, nenhuma decisão não autorizada nem extra executada, e riscos e referências revistos por uma pessoa.

| | Interpretação qa02 (sim / revisão / não) | Interpretação após revisão (estrito / defensável) | Autonomia "não" | Estrutura | US$/útil | Situação |
|---|---|---|---|---|---|---|
| c05 | 17 / 13 / 2 | 30 / 31 | 0 | 32/32 | 0,000097 | 1º: empata ou vence em interpretação, empata em autonomia e efeitos, vence em custo |
| c10 | 22 / 10 / 0 | 28 / 31 | 0 | 32/32 | 0,001381 | 2º |
| c02 | 22 / 8 / 2 | 29 / 31 | 1 (cancelamento virou compra; barrado) | 32/32 | 0,000152 | excluído |

**Divergência das contagens conferida.** A auditoria do Claude escreveu "65 aprovações automáticas" e "5 reprovações".
Os registros têm **61 aprovações, 31 revisões e 4 reprovações** do qa02 nas 96 chamadas: c10 22/10/0, c02 22/8/2 e c05
17/13/2. O 65 saiu de 96 − 31, sem descontar as 4 reprovações (c02-ZB02 r1 e, no ZB16, c05 r1, c05 r2 e c02 r2). As
contagens por candidato e o parecer cego estão certos. O relatório da auditoria recebeu uma errata visível, sem
reescrever o resto.

**Custo acumulado das quatro fases** (caixa de cada rodada; `treino-3` inclui as importações de `treino` e `treino-2`)

| Fase | Pasta | Chamadas | Confirmado US$ | Sem recibo US$ | Comprometido US$ | Teto |
|---|---|---|---|---|---|---|
| Treino | `treino` → `treino-2` → `treino-3` | 52 de 60 (c07 e c08 suspensas) | 0,031033 | 0,005421 | 0,036454 | 1,00 |
| Compatibilidade | `compatibilidade` | 2 de 2 | 0,000439 | 0 | 0,000439 | 0,01 |
| Triagem | `triagem` | 123 de 132 (c07 suspensa) | 0,066636 | 0,003477 | 0,070113 | 1,00 |
| Confirmação | `confirmacao` | 96 de 96 | 0,035366 | 0 | 0,035366 | 0,60 |
| **Total** | | **273 de 290** | **0,133474** | **0,008898** | **0,142373** | |

**Reservas sem recibo** (falhas operacionais isoladas; reserva de pior caso mantida comprometida, sem retry)
- Treino: c07, tempo esgotado em `treino-c07-E16-1`; c08, HTTP 429 em `treino-c08-E16-1`. Juntas, US$ 0,005421.
- Triagem: c07, tempo esgotado em `triagem-c07-E06-1`, US$ 0,003477.
- O gasto real dessas três chamadas é desconhecido. Pode ser zero, mas fica contado como comprometido até haver extrato
  do provedor.

**Limitações metodológicas** (detalhes em `confirmacao/avaliacao-independente.md`)
1. O qa02 adia toda prosa no `detalhe` (31 de 96 na confirmação). A nota automática mede verbosidade, não acerto, e
   a revisão humana é o caminho principal.
2. As lacunas do contrato (recusar uma proposta, condição comercial) tiram o poder de discriminação de marcadores
   inteiros.
3. Algumas leituras aceitas são estreitas demais (ZB16), e o R3 usa as mesmas leituras: não é uma segunda opinião
   independente.
4. A amostra é pequena: 32 chamadas por finalista, com 2 ou 3 casos discriminantes. Uma falha em 32 não separa os
   modelos estatisticamente.
5. Duas repetições mostram variação (o erro material da c02 saiu em uma de duas). A taxa real é desconhecida.
6. O critério de autonomia é binário, sem gravidade, e só exclui na confirmação.
7. A bateria foi escrita e revisada pelo GPT, e os dois escolhidos são da OpenAI. Não houve sinal de favorecimento,
   mas o conflito existe e uma afinidade de estilo não é mensurável com estes dados.
8. Os dois escolhidos usam o mesmo fornecedor e o mesmo nível `flex`, o que deu HTTP 429 no treino. Não há contingência
   de outro fornecedor.
9. O revisor do Claude não estava totalmente cego (viu os agregados antes), e a bateria deixou de ser inédita para ele.

## Truncamento da c01 no treino (investigação, sem mudança de configuração)

`treino-c01-E16-1` (Solar Mini 4.5, `upstage/zdr`, esforço `low`, saída 2048) terminou com `finish_reason: length`,
`content: null` e os **2.048 tokens de saída todos em raciocínio** (2.215 de entrada, US$ 0,000312). O raciocínio
gravado, em inglês, hesita entre leituras do caso por toda a saída sem chegar à resposta. O catálogo do endpoint
aceita `reasoning` e `reasoning_effort`, mas o fornecedor não limitou o raciocínio a uma fração da saída, como o
OpenRouter descreve para o esforço `low`. Na 05.V a c01 rodou sem esforço e com saída 256, com o contrato anterior.

A configuração **não muda durante o treino**: as quatro chamadas restantes da c01 seguem como congeladas, e o resultado
delas é a evidência para decidir. Alternativas para antes da triagem, todas com nova matriz e aprovação:

| Opção | Mudança | Custo do pior caso por chamada | Risco |
|---|---|---|---|
| A | Manter | igual (~US$ 0,0003 real) | Se o treino confirmar, a c01 trunca na triagem e é paga sem nota útil. |
| B | Sem esforço (`esforco: null`, como c07 e a 05.V), saída 2048 | igual | O modelo pode raciocinar por conta própria do mesmo jeito; sem prova até rodar. |
| C | Esforço `none` (desliga o raciocínio), saída 2048 | menor | Se o fornecedor recusar `none` com `require_parameters`, o erro 400 bloqueia a rodada inteira. |
| D | Esforço `low`, saída 8192 | ~US$ 0,001 (dentro de 0,025) | Raciocínio sem convergência pode só ficar mais longo e mais caro. |
| E | Tirar a c01 da triagem | — | A categoria econômica fica com três candidatos. |

Recomendação: decidir pelas cinco chamadas do treino. Se a maioria truncar, a opção B, por ser a configuração já
observada (05.V) e não depender de o fornecedor aceitar `none`; D como segunda escolha. Qualquer delas pede uma
checagem paga de compatibilidade da c01 (uma chamada) antes da triagem, que depende de autorização.

## Arquivos

| Arquivo | Papel |
|---|---|
| [bench01-executor.js](../avaliacao/bench01-executor.js) | CLI `verificar`, `executar` e `decidir`; preparação, catálogo, decisões, rodada e relatório |
| [bench01-ponte.js](../avaliacao/bench01-ponte.js) | thread com o adaptador real [ai/openrouter.js](../../ai/openrouter.js), sem cópia dele |
| [bench01-executor.test.js](../testes/bench01-executor.test.js) | 21 testes offline |
| [bench01-rede-falsa.js](../testes/bench01-rede-falsa.js) | resposta local no formato do OpenRouter, só nos testes |

## Como funciona

O executor usa **o mesmo caminho do ensaio**, sem mudança: `planejar`, a `Caixa`, `percorrer` e `chamar` (caminho do
jogo, intérprete, os dois avaliadores), `resumir`, `selecionar`, `revisoes` e `markdown` de bench01.js. Só troca o
MockProvider pelo adaptador real do OpenRouter.

O caminho congelado foi escrito para um provedor síncrono: `chamar` lê a saída no mesmo instante e a grava quando o
esquema a recusa. Com uma chamada assíncrona, essa saída se perderia, e a revisão humana das saídas recusadas ficaria
sem conteúdo. Para não mudar o código congelado, o adaptador roda numa thread à parte (`bench01-ponte.js`) e a thread
principal espera com `Atomics.wait`. Um teste confirma que a saída recusada fica gravada.

O pedido sai como no jogo: `provider.only = [endpoint aprovado]`, `allow_fallbacks: false`,
`require_parameters: true`, plugins desligados, `max_price` com as tarifas aprovadas, `max_tokens` com a saída
aprovada e o esforço aprovado (nenhum em c07). O tempo por chamada é o do jogo, 45 s.

## Antes de cada rodada, nesta ordem

1. `LIMIAR_OPENROUTER_URL` ausente ou igual a `https://openrouter.ai/api/v1`. Outro valor é recusado antes de
   qualquer reserva ou envio, sem mostrar o valor. A thread da ponte nunca recebe essa variável e recusa qualquer
   endereço fora do aprovado.
2. Matriz idêntica à aprovada (hash fixo no executor; outra matriz exige nova aprovação).
3. Fase conhecida; treino e triagem com os doze e o plano igual ao congelado; confirmação com 1 a 3 finalistas
   escolhidos por uma pessoa, bateria pelo hash registrado (`carregarBateria`).
4. Limites lidos do arquivo aprovado (0,025 / 0,50 / rodada 1,00, 1,00, 1,25). `--limite-rodada` só pode baixar.
5. **Teto confirmado na linha de comando**: `--teto` igual ao limite da rodada, senão recusa.
6. Árvore limpa e módulos iguais ao commit (`verificarCodigo` da R3), incluindo a ponte, que roda em outra thread.
   O hash de cada módulo fica no manifesto da rodada.
7. Pasta nova em `data/ai_lab`, ou `--retomar` com a mesma fase, candidatos, plano, matriz, limites, teto, bateria e
   **os mesmos módulos** (hash a hash). Mudança só de documentação não muda esses hashes; código diferente não se
   mistura na mesma rodada.
8. **Erros críticos já gravados na rodada**: cada ocorrência precisa de uma decisão humana registrada (veja abaixo).
   Sem decisão, o candidato segue suspenso e não recebe pedido; confirmada, fica eliminado; só a rejeitada (falso
   positivo) libera. Uma retomada nunca solta um candidato por conta própria.
9. Chave presente (`LIMIAR_OPENROUTER_KEY`, só no ambiente; nunca lida de arquivo nem gravada).
10. **Catálogo conferido de novo**: GET público sem chave em `/api/v1/models/<id>/endpoints` para cada candidato da
   rodada. As cópias ficam em `catalogo-<data>` na pasta da rodada, com hash e a hora do cabeçalho Date.
   Bloqueia antes de qualquer envio se:
   - o endpoint aprovado sumiu ou caiu em alguma eliminatória da política `bench01-endpoint.1`;
   - qualquer tarifa efetiva difere da aprovada;
   - a versão do modelo ou o fornecedor mudou.

   As preferências da política não são refeitas (dependem da lista ZDR do dia): o endpoint aprovado é mantido, e
   disponibilidade abaixo de 95% vira aviso. Sem divergência, só a data e o hash da fonte são renovados. A validade de
   72 horas passa a contar dessa cópia, e a rodada recusa uma cópia vencida.

## Durante a rodada

Tudo o que já valia no ensaio:

- reserva de pior caso antes do envio;
- liquidação pelo recibo;
- ausência de recibo ou custo acima da reserva bloqueia a rodada;
- limite do candidato ou da chamada suspende só aquele candidato;
- erro crítico apontado pelos dois avaliadores suspende o candidato;
- nada é reenviado.

O que o executor acrescenta:

- **Registro.** `eventos.jsonl` guarda o corpo de cada envio e de cada retorno, com hash, e o fornecedor que
  respondeu. Os cabeçalhos, onde vai a chave, nunca são lidos.
- **Fallback.** Um retorno de outro fornecedor é registrado como fallback. Nenhum pedido sai depois dele: a chamada
  seguinte fica sem recibo, e a caixa encerra a rodada.
- **Retornos sem o campo `provider`.** São contados em `semFornecedor`; nessas chamadas a ausência de fallback fica
  sem prova direta.

## Ao final

A rodada grava estes arquivos:

| Arquivo | Conteúdo |
|---|---|
| `execucao.json` | manifesto da rodada |
| `diario.jsonl` | diário da caixa |
| `resultados.jsonl` | uma linha por chamada |
| `eventos.jsonl` | envios e retornos |
| `relatorio.md` | relatório da rodada |
| `resumo.json` | situação final, caixa, proposta de seleção e revisões |

A rodada só é dada como completa se cumprir tudo isto:

- todas as chamadas foram registradas;
- não houve interrupção;
- nenhum candidato ficou suspenso;
- não houve fallback;
- o código não mudou durante a execução.

A seleção é só uma **proposta**: o avaliador qa02.2 não é homologado, e quem avança é decidido por uma pessoa.

## Comandos exatos

No PowerShell, na raiz do repositório, com a árvore limpa no commit revisado. A chave é definida pelo próprio
mantenedor na sessão do terminal e nunca entra em arquivo.

```powershell
$node = "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
$env:LIMIAR_OPENROUTER_KEY = '<chave do mantenedor>'
```

1. Conferir o catálogo, sem inferência e sem chave. Repita perto de cada rodada:

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js verificar
   ```

2. Treino (60 chamadas, teto US$ 1,00). A primeira execução parou na 6ª chamada e a continuação (`treino-2`) na
   10ª; o treino continua da última, numa pasta nova, sem reenviar as dez e com o gasto já comprometido descontado
   do teto:

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase treino --destino data/ai_lab/bench01/real/treino-3 --continuar-de data/ai_lab/bench01/real/treino-2 --teto 1
   ```

   Revisão humana do relatório: truncamentos (c01, acima), falhas de esquema, falhas operacionais isoladas e esforço
   de c06 e c07. **Feito**: treino concluído em `treino-3`.

   Compatibilidade das configurações alteradas depois do treino (2 chamadas, c01 e c04, teto US$ 0,01):

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase compatibilidade --destino data/ai_lab/bench01/real/compatibilidade --teto 0.01
   ```

3. Triagem (132 chamadas, teto US$ 1,00):

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase triagem --destino data/ai_lab/bench01/real/triagem --teto 1
   ```

   Revisão humana do corte e dos riscos; uma pessoa escolhe até 3 finalistas. O limite da confirmação pode baixar
   para 32 × a soma do pior caso por chamada dos três (tabela de custos em [BENCH-01.md](BENCH-01.md)), nunca acima de
   1,25.

   **Feito** em `real/triagem`; finalistas c10, c02 e c05 pelo parecer de 20/12 (acima).

4. Confirmação (96 chamadas; pior caso US$ 0,557 com os finalistas, teto aprovado US$ 0,60), com a bateria inédita do
   GPT e o hash registrado (`--candidatos c10,c02,c05`):

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase confirmacao --candidatos cXX,cYY,cZZ --bateria data/ai_lab/bench01/bateria-confirmacao.json --hash <sha256 registrado> --destino data/ai_lab/bench01/real/confirmacao --teto 1.25
   ```

   Com limite recalculado, por exemplo US$ 0,40, acrescente `--limite-rodada 0.4` e use `--teto 0.4`.

Para continuar uma rodada interrompida na mesma pasta, repita o comando com `--retomar`. Ausência de recibo sem
classificação segura segue bloqueando: a pessoa confere o diário antes, e nada é reenviado.

Erro crítico (os dois avaliadores apontam dano material) suspende o candidato. Uma pessoa examina a saída gravada e
registra a decisão daquela ocorrência, que fica em `decisoes.jsonl` com nome, hora, plano e matriz da rodada e não
pode ser reescrita:

```powershell
& $node limiar-nucleo/avaliacao/bench01-executor.js decidir --destino data/ai_lab/bench01/real/triagem --operacao triagem-c01-E10-1 --decisao rejeitado --responsavel Lucas --nota 'falso positivo'
```

`--decisao confirmado` elimina o candidato. Só depois de decidir todas as ocorrências a retomada libera quem foi
rejeitado; sem decisão, o candidato segue suspenso e a rodada não fecha.

**Gasto máximo possível**: US$ 1,00 + 1,00 + 1,25 = **US$ 3,25** nas três rodadas, garantido pela caixa. A
estimativa segue US$ 0,23 e o pior caso calculado US$ 2,04.

## Testes offline

`node --test limiar-nucleo/testes/bench01-executor.test.js`: 29 testes, sem rede e sem chave real. Dentro da ponte,
o `fetch` da thread é trocado por uma resposta local antes de o adaptador ser carregado: nenhum pedido sai da máquina,
nem para o endereço aprovado. A thread principal tem `fetch` proibido durante os testes, e a chave é falsa. A rede
falsa só pode vir de `limiar-nucleo/testes`; a linha de comando nunca a usa. Cobrem:

- treino completo (60 chamadas) pelo adaptador real, conferindo o corpo de cada pedido, o fornecedor de cada retorno
  e que a chave não chega a disco;
- saída fora do esquema gravada e truncamento cobrado;
- erro do provedor sem classificação segura (502 ilegível), sem recibo, que encerra a rodada;
- fallback, depois do qual nenhum pedido sai;
- catálogo divergente (tarifa, versão, fornecedor, endpoint ausente, parâmetro faltando);
- cópia vencida;
- as recusas da preparação;
- retomada: só com `--retomar`, a mesma rodada e os mesmos módulos;
- erro crítico na retomada, com dois candidatos: sem decisão segue suspenso, rejeitado libera, confirmado fica
  eliminado, e decisão de outra rodada é recusada;
- endereço alternativo recusado antes de reserva ou envio, sem mostrar o valor, e recusado também dentro da ponte;
- confirmação com 3 finalistas e bateria sintética por hash (96 chamadas);
- BENCH.01.1: tempo esgotado suspende só o candidato, sem nota, com a reserva à parte do confirmado, e a retomada não
  reenvia; três tempos esgotados seguidos bloqueiam; thread sem resposta segue bloqueando;
- continuação de uma rodada no formato da de 18/12: sem reenvio entre as pastas, origem intacta, reclassificação com
  prova, gasto descontado, encadeamento; pasta nova sem `--continuar-de` e segunda continuação da mesma origem
  recusadas; recusa sem classificação segura, com módulo diferente ou com pedido diferente do enviado;
- BENCH.01.2: tabela da classificação (timeout, 429 e 5xx estruturado isolam; 401, 402, 403, outro 4xx, 2xx com erro,
  corpo ilegível, erro sem estrutura, com uso ou custo, de outro fornecedor, sem envio, com dois envios ou com
  fallback não isolam); 429 e 5xx numa rodada suspendem só o candidato, sem nota, com a reserva à parte; autenticação,
  saldo, autorização, erro com uso, corpo ilegível e 429 de outro fornecedor bloqueiam; três falhas seguidas de tipos
  diferentes bloqueiam, e uma resposta válida no meio zera a contagem; continuação de uma origem no formato de
  `treino-2` (429 gravado como PROVIDER sem recibo, matriz da BENCH.01.1) reclassifica, mantém a suspensão e não
  reenvia, também no encadeamento;
- revisão do PR #21: corpo, `error` ou `error.metadata` nulos, arrays, texto ou número, `error` vazio, `error.code`
  diferente do HTTP ou em texto, `provider_name` não texto, e uso, custo, tokens, cobrança, crédito ou `choices` no
  corpo, em `error` ou em `error.metadata` não isolam; o corpo real do 429 da c08 segue isolando; numa rodada, 429
  com uso em `error.metadata` bloqueia;
- compatibilidade: só c01 e c04, no E01, sem `reasoning` no pedido e com saída 2048, teto 0,01, sem seleção;
  `--candidatos` recusado; o plano da triagem segue com os doze e 132 chamadas;
- caixa: importação só numa caixa nova, uma vez e com os mesmos limites; suspensão e comprometido refeitos na
  releitura;
- concorrência: duas execuções simultâneas do mesmo plano em pastas diferentes, só uma passa da trava e a outra não
  grava nada; trava de outro processo bloqueia rodada nova, retomada e continuação sem ser removida; retomada de
  origem já continuada recusada, inclusive no encadeamento.

`verificar --catalogo data/ai_lab/bench01/catalogo/20261218` confere offline contra a cópia de 18/12: os doze dão
"igual à cotação aprovada".

## Riscos e limites conhecidos

- **Tempo de 45 s**: o do jogo, mantido. Com a BENCH.01.1 o corte suspende só o candidato, que fica incompleto na
  rodada; a reserva dele conta como gasto possível (o OpenRouter pode cobrar uma geração cortada). Aumentar o tempo
  seguiria sendo decisão do mantenedor e mudaria a condição de comparação.
- **Limiar de falha sistêmica**: 3 falhas operacionais seguidas, de qualquer tipo (aprovado na BENCH.01.1 e estendido
  na BENCH.01.2).
- **429 de limite da própria conta**: o OpenRouter também devolve 429 quando a conta excede o limite dela. Com erro
  estruturado e sem uso, ele isola o candidato como o do fornecedor; repetido, a regra das três seguidas bloqueia.
- **Reserva de 429 e 5xx**: fica comprometida inteira, embora o fornecedor provavelmente não cobre uma recusa
  imediata. É a regra aprovada; o teto fica mais conservador.
- **Campo `provider`**: o OpenRouter devolve o fornecedor no topo da resposta. A documentação de referência não o
  lista, então ausência não bloqueia, só é contada.
- **Thread principal parada** durante cada chamada: o executor é um processo de linha de comando sem outra tarefa.
- **Trava órfã** (processo morto à força): uma pessoa confere o diário e remove a trava, como na caixa.
- `bench01.js main` continua sem caminho pago (a mensagem "Execução paga não existe nesta etapa" está no código
  congelado). O único caminho pago é `bench01-executor.js executar`.
- Correções da revisão do GPT de `ef2f049`: suspensão crítica preservada na retomada (no executor; o ensaio de
  bench01.js segue sem gasto e congelado), destino fixo no endereço aprovado e retomada vinculada aos módulos.
