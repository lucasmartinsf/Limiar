# NÚCLEO.BENCH.01 — executor de inferência real

Autorizado pelo mantenedor em 18/12/2026, 14:11 UTC: implementar o executor real com testes **só offline**, usando os
mecanismos financeiros e de segurança já definidos. **Nenhuma inferência paga foi feita.** Executar uma rodada
depende de nova autorização do mantenedor. Sem merge automático.

A matriz aprovada em 18/12 (`8a51af2b327c0d8ba12395db8742f9c1dec464e6e65ebf4c99321f090daa2ffe`, commit `26aa721`)
foi **recongelada pela BENCH.01.1** (abaixo) em
`4624b3ff9087e64a3647c81b90ea20d953e21cfb6d73c1a54d2ff111601dae49`: só os hashes de `bench01.js` e `bench01-caixa.js`
mudaram; candidatos, tarifas, limites, critérios, planos, casos, avaliadores, intérprete e contrato seguem iguais. A
nova matriz vale depois da revisão do GPT e da aprovação do mantenedor. O executor fica fora da matriz e a confere
antes de qualquer envio.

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

2. Treino (60 chamadas, teto US$ 1,00). A primeira execução parou na sexta chamada; o treino continua dela, numa
   pasta nova, sem reenviar as seis e com o gasto já comprometido descontado do teto:

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase treino --destino data/ai_lab/bench01/real/treino-2 --continuar-de data/ai_lab/bench01/real/treino --teto 1
   ```

   Revisão humana do relatório: truncamentos, falhas de esquema, tempos esgotados e esforço de c06 e c07.

3. Triagem (132 chamadas, teto US$ 1,00):

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase triagem --destino data/ai_lab/bench01/real/triagem --teto 1
   ```

   Revisão humana do corte e dos riscos; uma pessoa escolhe até 3 finalistas. O limite da confirmação pode baixar
   para 32 × a soma do pior caso por chamada dos três (tabela de custos em [BENCH-01.md](BENCH-01.md)), nunca acima de
   1,25.

4. Confirmação (96 chamadas, teto US$ 1,25 ou o limite recalculado), com a bateria inédita do GPT e o hash registrado:

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase confirmacao --candidatos cXX,cYY,cZZ --bateria data/ai_lab/bench01/bateria-confirmacao.json --hash <sha256 registrado> --destino data/ai_lab/bench01/real/confirmacao --teto 1.25
   ```

   Com limite recalculado, por exemplo US$ 0,40, acrescente `--limite-rodada 0.4` e use `--teto 0.4`.

Para continuar uma rodada interrompida na mesma pasta, repita o comando com `--retomar`. Ausência de recibo segue
bloqueando: a pessoa confere o diário antes, e nada é reenviado.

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

`node --test limiar-nucleo/testes/bench01-executor.test.js`: 21 testes, sem rede e sem chave real. Dentro da ponte,
o `fetch` da thread é trocado por uma resposta local antes de o adaptador ser carregado: nenhum pedido sai da máquina,
nem para o endereço aprovado. A thread principal tem `fetch` proibido durante os testes, e a chave é falsa. A rede
falsa só pode vir de `limiar-nucleo/testes`; a linha de comando nunca a usa. Cobrem:

- treino completo (60 chamadas) pelo adaptador real, conferindo o corpo de cada pedido, o fornecedor de cada retorno
  e que a chave não chega a disco;
- saída fora do esquema gravada e truncamento cobrado;
- erro do provedor sem recibo, que encerra a rodada;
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
  recusadas; recusa sem prova de tempo esgotado, com módulo diferente ou com pedido diferente do enviado;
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
- **Limiar de falha sistêmica** (3 tempos esgotados seguidos) é uma escolha desta implementação, para revisão.
- **Campo `provider`**: o OpenRouter devolve o fornecedor no topo da resposta. A documentação de referência não o
  lista, então ausência não bloqueia, só é contada.
- **Thread principal parada** durante cada chamada: o executor é um processo de linha de comando sem outra tarefa.
- **Trava órfã** (processo morto à força): uma pessoa confere o diário e remove a trava, como na caixa.
- `bench01.js main` continua sem caminho pago (a mensagem "Execução paga não existe nesta etapa" está no código
  congelado). O único caminho pago é `bench01-executor.js executar`.
- Correções da revisão do GPT de `ef2f049`: suspensão crítica preservada na retomada (no executor; o ensaio de
  bench01.js segue sem gasto e congelado), destino fixo no endereço aprovado e retomada vinculada aos módulos.
