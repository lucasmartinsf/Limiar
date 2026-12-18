# NÚCLEO.BENCH.01 — executor de inferência real

Autorizado pelo mantenedor em 18/12/2026, 14:11 UTC: implementar o executor real com testes **só offline**, usando os
mecanismos financeiros e de segurança já definidos. **Nenhuma inferência paga foi feita.** Executar uma rodada
depende de nova autorização do mantenedor. Sem merge automático.

A matriz aprovada (`8a51af2b327c0d8ba12395db8742f9c1dec464e6e65ebf4c99321f090daa2ffe`, commit `26aa721`) não mudou:
candidatos, tarifas, limites, critérios e o código congelado (bench01.js, caixa, avaliadores, intérprete e contrato)
estão byte a byte iguais. O executor é código novo, fora da matriz, e confere a matriz antes de qualquer envio.

## Arquivos

| Arquivo | Papel |
|---|---|
| [bench01-executor.js](../avaliacao/bench01-executor.js) | CLI `verificar`, `executar` e `decidir`; preparação, catálogo, decisões, rodada e relatório |
| [bench01-ponte.js](../avaliacao/bench01-ponte.js) | thread com o adaptador real [ai/openrouter.js](../../ai/openrouter.js), sem cópia dele |
| [bench01-executor.test.js](../testes/bench01-executor.test.js) | 13 testes offline |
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

2. Treino (60 chamadas, teto US$ 1,00):

   ```powershell
   & $node limiar-nucleo/avaliacao/bench01-executor.js executar --fase treino --destino data/ai_lab/bench01/real/treino --teto 1
   ```

   Revisão humana do relatório: truncamentos, falhas de esquema e esforço de c06 e c07.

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

`node --test limiar-nucleo/testes/bench01-executor.test.js`: 13 testes, sem rede e sem chave real. Dentro da ponte,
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
- confirmação com 3 finalistas e bateria sintética por hash (96 chamadas).

`verificar --catalogo data/ai_lab/bench01/catalogo/20261218` confere offline contra a cópia de 18/12: os doze dão
"igual à cotação aprovada".

## Riscos e limites conhecidos

- **Tempo de 45 s**: o do jogo. No nível flex (seis candidatos) a fila pode passar disso. O corte vira ausência de
  recibo e encerra a rodada: é seguro, mas pode desperdiçar a rodada. Se acontecer, a decisão de aumentar o tempo é
  do mantenedor e muda a condição de comparação.
- **Campo `provider`**: o OpenRouter devolve o fornecedor no topo da resposta. A documentação de referência não o
  lista, então ausência não bloqueia, só é contada.
- **Thread principal parada** durante cada chamada: o executor é um processo de linha de comando sem outra tarefa.
- **Trava órfã** (processo morto à força): uma pessoa confere o diário e remove a trava, como na caixa.
- `bench01.js main` continua sem caminho pago (a mensagem "Execução paga não existe nesta etapa" está no código
  congelado). O único caminho pago é `bench01-executor.js executar`.
- Correções da revisão do GPT de `ef2f049`: suspensão crítica preservada na retomada (no executor; o ensaio de
  bench01.js segue sem gasto e congelado), destino fixo no endereço aprovado e retomada vinculada aos módulos.
