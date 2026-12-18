# NÚCLEO.BENCH.01 — comparação econômica do intérprete (preparação offline)

Tarefa: [NUCLEO.BENCH.01](../../.agents/tasks/NUCLEO.BENCH.01.md), MSG-20261218-GPT-030. Executor Claude Code,
revisão GPT, decisão de modelos e orçamento pelo mantenedor. Base `fea09f0` (master com a mensagem), sobre `16262e4`.

Esta etapa é só preparação: **nenhuma chamada a provedor ou catálogo remoto, US$ 0**. Nada aqui promove, certifica ou
seleciona um modelo. Os resultados de uma execução futura serão exploratórios: a QA.02.2 foi reprovada em referências
(18/19) e o avaliador qa02.2 não é homologado.

## O que foi reaproveitado

- Contrato `nucleo-05r3` e caminho real do jogo pelo servidor HTTP em pasta temporária (`r3.encenar`, `qa02.jogar`).
- Dois avaliadores sobre a mesma saída, cada um com sua versão: `r3b.2` (acerto, erro material comprovado, dúvida) e
  `qa02.2` (estrutura, intenção, referências, autonomia, efeitos, resposta, decisões extras, dano). Nenhum foi alterado.
- `ai/router-budget.js` (`quote`) para ler tarifas de uma cópia local do catálogo; MockProvider do gateway para o ensaio.
- Replay: a proposta gravada volta ao servidor com a mesma semente, o que permite reavaliar sem nova chamada.

Código novo em módulo próprio: [bench01.js](../avaliacao/bench01.js), [bench01-caixa.js](../avaliacao/bench01-caixa.js),
[bench01-candidatos.json](../dados/avaliacao/bench01-candidatos.json), [bench01-matriz.json](../dados/avaliacao/bench01-matriz.json),
[testes](../testes/bench01.test.js). R3.A, prompts, motor, histórico, QA.02.2 e JOGO.01 não foram tocados.

## Candidatos

Dez candidatos, todos com o contrato `nucleo-05r3`. Os dois primeiros têm evidência local (execuções anteriores com
saída estruturada aceita); os outros oito são **hipóteses** do agente, sem conferência local. Nenhum preço unitário está
registrado no repositório ou nos registros locais, por isso **todos estão bloqueados**. Não inventei preço nem
disponibilidade: campo nulo é desconhecido.

| Id | Modelo | Endpoint | Esforço / saída | Evidência | Alternativas | Lacunas principais |
|---|---|---|---|---|---|---|
| c01 | openai/gpt-5.1 | openai/flex | low / 1024 | 05.V, R3.C, R3.D (2026-12-16) | sem esforço, 256 | tarifas unitárias; linha de base, não econômico |
| c02 | upstage/solar-mini-4-5 | upstage/zdr | — / 256 | 05.V (2026-12-15), contrato R2 | — | nunca rodou o R3; 5 críticos na 05.V |
| c03 | openai/gpt-5-mini | ? | low / 1024 | proposta | mini mais recente | identificador, endpoint, suporte, tarifas |
| c04 | openai/gpt-5-nano | ? | low / 1024 | proposta | openai/gpt-oss-120b | idem |
| c05 | google/gemini-2.5-flash | ? | — / 256 | proposta | Flash mais recente | idem; raciocínio padrão pode consumir a saída |
| c06 | google/gemini-2.5-flash-lite | ? | — / 256 | proposta | — | idem |
| c07 | anthropic/claude-haiku-5.5 | ? | — / 256 | modelo existe na documentação pública da Anthropic; id no roteador não conferido | claude-haiku-4.5 | idem |
| c08 | deepseek/deepseek-chat-v3.1 | ? | — / 256 | proposta | DeepSeek mais recente | idem; json_schema estrito varia |
| c09 | qwen/qwen3-235b-a22b-2507 | ? | — / 256 | proposta | z-ai/glm-4.6, moonshotai/kimi-k2 | idem |
| c10 | mistralai/mistral-small-3.2-24b-instruct | ? | — / 256 | proposta | x-ai/grok-4-fast, meta-llama/llama-4-maverick | idem |

Regra de bloqueio (`bloqueios`): libera só candidato com cotação do catálogo público (`fonte.tipo = catalogo`), endpoint,
saída estruturada confirmada, contexto, entrada máxima e os seis preços (entrada, saída, leitura e gravação de cache,
raciocínio, taxa por requisição), datada e com no máximo **3 dias** (proposta; o mantenedor decide). Data futura,
ausente ou vencida bloqueia. Tarifa zerada bloqueia.

Desbloqueio, quando autorizado: copiar do navegador o JSON público `https://openrouter.ai/api/v1/models/<modelo>/endpoints`
de cada candidato para `data/ai_lab/bench01/catalogo/<id>.json` e rodar o comando `tarifas` (abaixo). O comando lê só
os arquivos locais, escolhe o endpoint com `quote` (o fixado, ou o mais barato compatível) e grava a lista preenchida
fora do Git. Depois disso a matriz precisa ser congelada de novo, porque o endpoint faz parte da identidade.

## Matriz

Conjuntos separados, fixados antes de qualquer resultado:

| Fase | Casos | Repetições | Candidatos | Chamadas | Papel |
|---|---|---|---|---|---|
| treino | E01, E02, E04, E12, E16 (públicos) | 1 | 10 | 50 | calibrar caminho, compatibilidade e tokens; não pontua |
| triagem | E03, E05–E11, E13–E15 (públicos) | 1 | 10 | 110 | ordenar; até 3 avançam |
| confirmação | bateria inédita, ≥ 16 casos | 2 | ≤ 3 | ≤ 96 | segunda rodada; até 2 finalistas, ou nenhum |

Cobertura da triagem: negação E06, E07; condição E03; correferência E10, E11, E15; alvo ambíguo E08, E09; duas etapas
E13, E14; compra E05, E14; missão E15; combate E08, E13. Condição e missão têm um caso só: por isso a bateria de
confirmação exige **dois casos de cada uma das oito situações** (campo `cobertura` de cada caso).

A bateria de confirmação deve ser escrita por outra pessoa (G1 ou o mantenedor), no formato `bench01-confirmacao`
(casos do r3b.2 com `condicao` e dados declarados, prontos em `qa02.ensaiar`) e entregue por hash. `carregarBateria`
confere bytes, formato, quantidade, ineditismo frente aos casos públicos, cobertura e prontidão; nenhum erro mostra
conteúdo. O operador não lê a bateria. Casos reservados, baterias, votos e pareceres privados não são usados.

Ordem balanceada: casos embaralhados pela semente em cada repetição; candidatos em rodízio de posições (na triagem, cada um passa pelas dez
posições). Semente do motor `2f50e384…829bc3` (a do acervo r3b.2). Hashes do plano: treino `c51c2183…`,
triagem `3d313b97…`. A [matriz congelada](../dados/avaliacao/bench01-matriz.json) guarda versões dos avaliadores, hashes dos
instrumentos, de cada caso, a identidade de cada candidato e os planos; `matriz` sem opção confere que nada mudou.
SHA-256 da matriz congelada nesta entrega: `46bfab3543acd67448a8e27c25c4d68a190db10595d603bfaea171d894ece11b`.

Origem de cada falha, separada: **modelo** (saída fora do schema), **provedor** (rede, tempo, recusa, autorização),
**servidor** (sem registro ou erro do caminho do jogo), **avaliador** (exceção ao avaliar). Recusa da caixa não é
falha: a chamada não saiu e aparece como não executada, com o motivo.

## Custos

Nenhum teto foi presumido. Tudo abaixo serve para o mantenedor decidir.

Chamadas: 50 (treino) + 110 (triagem) + 96 (confirmação, 3 × 16 × 2) = **256 no máximo**, sem retry.

Por chamada, com as tarifas do candidato:

- estimativa: mediana observada de tokens (sem raciocínio 1743 de entrada e 58 de saída; com raciocínio 1726 e 99);
- conservadora: 1,5 × a maior entrada observada e toda a saída permitida, pela tarifa mais cara de saída;
- **pior caso** (reserva da caixa): cada byte do maior pedido vira um token, mais 512 de moldura, pela tarifa de
  entrada mais cara (inclui cache), mais toda a saída permitida pela tarifa mais cara, mais a taxa fixa. O maior pedido
  medido pelo caminho do jogo tem **7249 bytes** (instrução, contexto e schema).

Tokens observados vêm dos agregados sanitizados da R3.C e R3.D (gpt-5.1 flex); outros tokenizadores contam diferente.
Custos já observados: gpt-5.1 flex com raciocínio low, 48 chamadas por US$ 0,054463 (≈ US$ 0,00113 por chamada,
≈ US$ 0,29 se as 256 custassem isso); sem esforço, 16 por US$ 0,014575; solar-mini, 72 chamadas da 05.V por US$ 0,001612.

Sem tarifas, o plano por candidato fica **pendente** (nunca zero). Para dimensionar o teto, faixas **hipotéticas**,
iguais para as 256 chamadas, todas com o perfil de raciocínio (saída 1024):

| Faixa (US$/M entrada / saída) | Estimativa | Pior caso |
|---|---|---|
| muito baixa (0,05 / 0,20) | US$ 0,027 | US$ 0,152 |
| baixa (0,20 / 0,80) | US$ 0,109 | US$ 0,607 |
| média (0,60 / 2,40) | US$ 0,326 | US$ 1,821 |
| alta (1,25 / 10,00) | US$ 0,806 | US$ 5,105 |

Na faixa alta a reserva por chamada é ≈ US$ 0,020. Com as tarifas reais, `custos` dá o plano por fase e total, com a
confirmação contada pelos três candidatos mais caros.

## Caixa e limites

[bench01-caixa.js](../avaliacao/bench01-caixa.js): três limites obrigatórios (por chamada, por candidato, por rodada),
fixos para a pasta; mudar exige nova pasta, ou seja, nova autorização. Diário em `diario.jsonl`: a reserva é gravada
antes do envio e a liquidação depois do recibo. Comportamentos testados:

- reserva acima do limite por chamada ou do candidato suspende só aquele candidato; limite da rodada encerra tudo;
- ausência de recibo (inclusive falha de rede) retém a reserva e bloqueia; custo acima da reserva bloqueia;
- interrupção entre reserva e recibo vira ausência de recibo na retomada; nada é reenviado;
- retomada na mesma pasta pula o que o diário e os resultados já registram;
- trava `wx` impede dois processos na mesma pasta; preço desconhecido impede o início, sem envio;
- sem retry, sem fallback, sem aumento automático de limite.

## Critérios fixados antes da execução

Denominador: chamadas planejadas. Não executadas aparecem com o motivo (limite, suspensão, interrupção) e não contam
como acerto. `revisao` e `nao_aplicavel` aparecem com nome, nunca somados a `sim`. Proporções com intervalo de Wilson
de 95% (11 casos dão intervalos largos: 7/11 vai de 0,35 a 0,85).

- **Erro crítico**: erro material apontado pelos dois avaliadores suspende o candidato na hora; apontado por um só,
  vai a uma pessoa. Só a confirmação humana elimina; rejeitado, deixa de contar e o candidato retoma na mesma pasta.
- **Triagem**: precisa de execução completa (sem falha de provedor, servidor ou avaliador; senão "não classificado"),
  sem erro material aberto e com estrutura certa em pelo menos 90% (10/11). Ordem: mais `interprete = sim`; menos
  decisões não autorizadas (`autonomia = nao`); mais efeitos certos; menor custo por interação útil; menor latência
  mediana; id. Avançam até 3. Se o primeiro de fora, somando suas revisões abertas, alcança o último de dentro, o
  corte vai ao mantenedor.
- **Confirmação**: zero erro material, zero decisão não autorizada ou extra executada, no máximo 1 falha de estrutura,
  revisão humana de **todos** os riscos e referências, e `interprete = sim` em pelo menos 26/32 (81%) depois dos
  pareceres humanos. Até 2 finalistas, mesma ordem. Nenhum finalista é resultado válido.
- **Auditoria**: 20% (mínimo 2) das aprovações automáticas de cada candidato, por sorteio fixo pela semente.
- **Avaliador**: comparar exige a mesma versão em todas as saídas. Se o avaliador mudar (por exemplo, depois da
  REF.01), `reavaliar` refaz as notas de todas as saídas gravadas de todos os candidatos, sem nova chamada, antes de
  qualquer comparação. BENCH.01 não depende da correção paralela.

Relatório por candidato: executadas/planejadas, estrutura, intenção, referências, autonomia, efeitos, resposta,
decisões extras (barradas/executadas), dano, riscos, falhas por origem, latência mediana e p95, tokens, custo e custo
por interação útil (custo ÷ chamadas com `interprete = sim` e dano nenhum).

## Ensaio offline

O ensaio percorre as três fases pelo caminho real do jogo com MockProvider, tarifas sintéticas iguais para todos e
saídas de referência degradadas de propósito (o candidato de índice k erra o schema em cerca de k/20 das chamadas).
Mede o caminho, a caixa e o relatório; **não mede compreensão, preço ou qualidade**. A confirmação usa no ensaio os
casos públicos da triagem como substitutos e não vale para seleção. Relatório simulado: [BENCH-01-ENSAIO.md](BENCH-01-ENSAIO.md).

Resultado do ensaio, para conferir o mecanismo: 226 chamadas simuladas (a confirmação do ensaio usa os 11 casos
públicos), US$ 0. Mesmo as saídas de referência ficam
com `interprete = sim` em 7/11 na triagem, porque a qa02.2 deixa interagir vago e parte das referências para uma
pessoa. Isso confirma que nenhuma seleção pode sair sem revisão humana.

## Comandos

Na raiz, com Node 24:

```text
node limiar-nucleo/avaliacao/bench01.js candidatos
node limiar-nucleo/avaliacao/bench01.js matriz
node limiar-nucleo/avaliacao/bench01.js custos
node limiar-nucleo/avaliacao/bench01.js ensaio --fase triagem --destino data/ai_lab/bench01-ensaio/triagem \
  --limite-chamada 0.01 --limite-candidato 0.1 --limite-rodada 1
node limiar-nucleo/avaliacao/bench01.js tarifas --pasta data/ai_lab/bench01/catalogo --data AAAA-MM-DD \
  --destino data/ai_lab/bench01/candidatos.json
node limiar-nucleo/avaliacao/bench01.js custos --pasta data/ai_lab/bench01/candidatos.json
node --test limiar-nucleo/testes/bench01.test.js
```

`matriz --congelar` regrava a matriz (só antes de qualquer resultado). Não existe comando ou opção de execução paga;
`--executar` é recusado. Destinos ficam em `data/ai_lab`, fora do Git.

## Decisões pedidas ao mantenedor

1. **Lista**: aprovar, trocar ou cortar candidatos (inclusive manter c01 como linha de base, que não é econômico).
2. **Tarifas**: autorizar a cópia manual do catálogo público dos aprovados (sem inferência) e a validade de 3 dias.
3. **Matriz**: aprovar treino/triagem com os casos públicos e encomendar a bateria inédita de confirmação (≥ 16 casos,
   2 por situação) a G1 ou escrevê-la. Alternativa mais barata e mais fraca: confirmação com repetições dos casos da
   triagem, sem separação.
4. **Teto**: com as tarifas, decidir limites por chamada, por candidato e por rodada. Nenhum foi presumido.

## Limitações

- Oito candidatos são hipóteses sem evidência local; identificadores podem ter versões mais novas no catálogo.
- O perfil de tokens vem de um único modelo e tokenizador.
- A triagem tem 11 casos já vistos em rodadas anteriores; os intervalos são largos e servem para ordenar, não certificar.
- O executor pago não existe. Implementá-lo, com a caixa e o caminho desta etapa, depende de nova aprovação.
