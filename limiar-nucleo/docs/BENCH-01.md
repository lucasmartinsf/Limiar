# NÚCLEO.BENCH.01 — comparação econômica do intérprete (preparação offline, v2)

> **Encerrada em 20/12/2026.** Intérprete principal do Alpha: c05 (GPT-6 Luna). Alternativa manual: c10 (GPT-5.1
> Flex). c02 (Qwen) excluído pelo critério de autonomia. Custo total comprometido: US$ 0,142373, dos quais 0,008898
> sem recibo. Detalhes, pareceres e limitações em [BENCH-01-EXECUTOR.md](BENCH-01-EXECUTOR.md#encerramento-da-bench01-20122026-0341-utc);
> backlog técnico abaixo.

Tarefa: [NUCLEO.BENCH.01](../../.agents/tasks/NUCLEO.BENCH.01.md), MSG-20261218-GPT-030, revisada pelo mantenedor em
18/12/2026, 07:34 UTC ("BENCH.01 — Revisão da matriz de candidatos"). Executor Claude Code, revisão GPT, decisão de
modelos e orçamento pelo mantenedor. Base `e8e8070` (v1, mesmo PR), sobre `fea09f0`.

Esta etapa é só preparação. Houve **consulta ao catálogo público do OpenRouter**, autorizada pelo mantenedor: GET sem
chave, sem inferência e sem consumo de crédito. **Nenhuma chamada de modelo, US$ 0.** Nada aqui promove, certifica ou
seleciona um modelo. O avaliador qa02.2 segue **não homologado** (QA.02.2 reprovada em referências, 18/19): a execução,
quando autorizada, será exploratória e supervisionada, sem promoção automática.

## Matriz para aprovação

- Matriz congelada: [bench01-matriz.json](../dados/avaliacao/bench01-matriz.json), SHA-256
  `8a51af2b327c0d8ba12395db8742f9c1dec464e6e65ebf4c99321f090daa2ffe` (aprovada em 18/12). Recongelada pela BENCH.01.1
  em `4624b3ff9087e64a3647c81b90ea20d953e21cfb6d73c1a54d2ff111601dae49`, só com os hashes de bench01.js e da caixa
  mudados (isolamento do tempo esgotado; veja [BENCH-01-EXECUTOR.md](BENCH-01-EXECUTOR.md)). Recongelada pela
  BENCH.01.2 em `ffa2f8833db041beb91bea7fa91e844835f94547db02a277fa1be47696e93216`, de novo só com esses dois hashes
  mudados (classificação central das falhas operacionais: timeout, HTTP 429 e HTTP 5xx estruturado). Para a triagem,
  recongelada em `a47797dd3b0d794821c7980a034c0657d339a1878102d8e63639f4dd6de888cc`: c01 e c04 sem esforço (saída
  2048), fase `compatibilidade` (c01 e c04 no E01) e o limite dela, US$ 0,01; planos de treino e triagem iguais.
- Candidatos cotados: [bench01-candidatos.json](../dados/avaliacao/bench01-candidatos.json) (`bench01-candidatos.2`),
  SHA-256 `6fc4370fcbc4343ef7c61a287c455a1507fb3bd2744e2cfe518bc39eb5b25759` no treino; para a triagem
  `c3a47c991e99169fb17b4881ef98e48b0cebebf8e66ecf19763c94c5ec59ca33`.
- Planos: treino `dbdf58d8973f78fcdf84dfd4f1bf109182d6553d73632b4e902808aa110c0377`, triagem
  `f48149fa98e97a48bd14bd6ae91e124538c868d744f08898fd6a5d4b78587684`, compatibilidade
  `f104cfc5ed533e5e28c8bf2ba02831c5270937f776955516c4c9323501c146cc`. Semente `2f50e384…829bc3` (a do acervo r3b.2).
- A matriz guarda: versões dos avaliadores (`r3b.2`, `qa02.2`), hashes de sete instrumentos (avaliadores, bench01,
  caixa, intérprete, contrato R3 e casos), hash de cada caso público, identidade de cada candidato (modelo, endpoint,
  contrato, esforço, saída, categoria), política de endpoint, validade, fases, cobertura, critérios e os hashes v1.
  `matriz` sem opção confere que nada mudou; qualquer diferença bloqueia.

## Preservação da v1

A v1 (`e8e8070`) nunca foi executada: não existe resultado da BENCH.01 v1. Os arquivos v1 foram renomeados com
`git mv` (o documento, copiado), byte a byte, e os hashes ficam em `anterior` no arquivo de candidatos; um teste
confere os quatro.

| Arquivo v1 | SHA-256 |
|---|---|
| [bench01-candidatos-v1.json](../dados/avaliacao/bench01-candidatos-v1.json) | `33159851233f5aa2df3ce1ce79176276eae3252079c6a87887ea2b5dea1ed42f` |
| [bench01-matriz-v1.json](../dados/avaliacao/bench01-matriz-v1.json) | `46bfab3543acd67448a8e27c25c4d68a190db10595d603bfaea171d894ece11b` |
| [BENCH-01-ENSAIO-v1.md](BENCH-01-ENSAIO-v1.md) | `4fe28e4b24233762364782edca2d85240efa2c0fcf00aafc9a3b85e7d6e2eccc` |
| [BENCH-01-v1.md](BENCH-01-v1.md) | `9a1423c80f22e9a9baea556198684955d81850a3ed37f73f1faac2bf42fd0441` |

Rastreabilidade (`historico`): v1 c01 `openai/gpt-5.1` é a v2 **c10** (mesmo endpoint `openai/flex`, esforço low;
saída 1024 → 2048); v1 c02 `upstage/solar-mini-4-5` é a v2 **c01** (esforço null → low, saída 256 → 2048); v1 c07
`anthropic/claude-haiku-5.5` é a v2 **c06**; os outros sete saem da matriz. Os resultados históricos que existem
(05.V, R3.C e R3.D do gpt-5.1 flex; 05.V do solar-mini com o contrato R2) seguem em `perfilTokens.custoObservado`,
com modelo, endpoint, contrato, esforço e data, e não se misturam aos da v2.

## Catálogo e proveniência

Cópias locais, fora do Git, em `data/ai_lab/bench01/catalogo/20261218/` (e `alternativas/`), API v1 do OpenRouter:

| Arquivo | Origem | Data e hora (cabeçalho Date) | SHA-256 |
|---|---|---|---|
| `<autor>_<modelo>.json` (12 candidatos e a revisão 0731 de c04) | `/api/v1/models/<id>/endpoints` | 2026-12-18 07:37:39 UTC | por candidato, em `fonte.hash` |
| `alternativas/*.json` (5 modelos conferidos para c02; 3 viraram alternativas) | idem | 2026-12-18 07:42:16 UTC | por alternativa, em `cotacao.fonte.hash` |
| `provedores.json` | `/api/v1/providers` | 07:37:39 UTC | `840fbad87e3d5c2d6ad7c8db56004da1b1bdc383a81e48f219bdbd951d830ca5` |
| `zdr.json` | `/api/v1/endpoints/zdr` | 07:40:07 UTC | `a3bbd22163f821afde6147548ad9b07e0f870a0993871fd3f72f5efb03e8f25a` |
| `modelos.json` | `/api/v1/models` | 07:36:46 UTC | `c79e908bace48e87cdefe474b8aa2176395e6ef488f59ff85c124a304b55b9a0` |

Cada pasta tem um `consulta.json` com origem, método, data e hora e o hash de cada arquivo. O hash de cada candidato é
dos bytes exatos da resposta. **Validade: 72 horas** (decisão do mantenedor): as cotações vencem em
**2026-12-21 07:37:39 UTC**; depois disso a execução recusa o candidato ("cotação vencida") e a cópia precisa ser
renovada com o comando `tarifas` (e a matriz recongelada, se algum endpoint mudar). O plano de custos pode ser
refeito com cotação vencida; a execução, não.

## Política de endpoint (`bench01-endpoint.1`)

Fixada antes de qualquer resultado e aplicada pelo código, sem escolha manual:

- **Eliminatórias**: disponível (status 0); tag folha, que a restrição por tag não alcance outra variante;
  `structured_outputs`, `response_format` e `max_tokens`; `reasoning` e `reasoning_effort` quando há esforço; saída
  máxima, contexto e entrada suficientes para o maior pedido (7.249 bytes + 512 de moldura, contados como tokens);
  quantização não abaixo da mínima declarada (desconhecida só no fornecedor do próprio autor); tarifa inteira legível.
- **Preferências, em ordem**: disponibilidade de 95% no último dia; fornecedor do próprio autor; nível padrão, depois
  flex, depois priority; menor custo estimado por chamada; retenção (ZDR sem retenção de segurança, ZDR com ela, fora
  da lista ZDR); tag em ordem alfabética.
- **Tarifa** (`tarifar`): sobreposição por tamanho só conta se o pedido puder alcançá-la; por horário vale a mais cara;
  gravação de cache de 1 h conta como gravação; desconto é ignorado (vale o preço cheio); cobrança que um pedido só
  de texto não dispara (busca, imagem, áudio) fica listada em `tarifa.outras`; componente desconhecido recusa o
  endpoint.
- **Sem fallback**: o adaptador real envia `provider.only = [tag]`, `allow_fallbacks: false`,
  `require_parameters: true`, plugins desligados e `max_price` ([openrouter.js](../../ai/openrouter.js), linhas 31, 35
  e 36). A regra de tag folha garante que `only` alcance exatamente um endpoint; identificadores com variante
  (`:batch`, `:online`…) são recusados. Cada chamada registra o modelo efetivo (`modeloReal`) informado pelo recibo.

Cada candidato guarda a cotação inteira: aptos em ordem, descartados com o motivo de cada um, tarifa bruta do catálogo,
avisos, retenção, disponibilidade, fonte e hash.

## Candidatos e verificação

Doze candidatos, todos com o contrato `nucleo-05r3`, em três categorias: **econômica** c01–c04, **custo-benefício**
c05–c09, **referência** c10–c12 (c10 é a linha de base histórica).

| Id | Modelo oficial (versão) | Endpoint (nível, quant.) | SO / RF / max_tokens / reasoning / effort | Contexto / entrada / saída máx. | Esforço / saída | Uptime 1 d |
|---|---|---|---|---|---|---|
| c01 | `upstage/solar-mini-4-5` (solar-mini-4-5-20261125) | `upstage/zdr` (padrão, unknown) | sim / sim / sim / sim / sim | 524.288 / 524.288 / 131.072 | low / 2048 | 100 |
| c02 | `qwen/qwen4-35b-a3b` (qwen4-35b-a3b-20261203) | `alibaba` (padrão, unknown) | sim / sim / sim / sim / sim | 1.000.000 / 1.000.000 / 131.072 | low / 2048 | 100 |
| c03 | `openai/gpt-oss-120b` (gpt-oss-120b) | `near-ai/fp4` (padrão, fp4) | sim / sim / sim / sim / sim | 131.072 / 131.072 / 117.964 | low / 2048 | 100 |
| c04 | `deepseek/deepseek-v4-flash` (deepseek-v4-flash-20260423) | `cohere/fp8` (padrão, fp8) | sim / sim / sim / sim / sim | 1.048.576 / 1.048.576 / 131.072 | low / 2048 | 99,86 |
| c05 | `openai/gpt-6-luna` (gpt-6-luna-20260922) | `openai/flex` (flex, unknown) | sim / sim / sim / sim / sim | 1.050.000 / 922.000 / 128.000 | low / 2048 | 100 |
| c06 | `anthropic/claude-haiku-5.5` (claude-haiku-5.5-20261007) | `anthropic` (padrão, unknown) | sim / sim / sim / sim / sim | 1.000.000 / 1.000.000 / 128.000 | low / 2048 | 100 |
| c07 | `qwen/qwen3.8-flash` (qwen3.8-flash-20260826) | `alibaba/us-east-1` (padrão, unknown) | sim / sim / sim / sim / não | 1.000.000 / 983.616 / 131.072 | — / 4096 | 100 |
| c08 | `openai/gpt-5.4-nano` (gpt-5.4-nano-20260317) | `openai/flex` (flex, unknown) | sim / sim / sim / sim / sim | 400.000 / 400.000 / 128.000 | low / 2048 | 100 |
| c09 | `google/gemini-3.1-flash-lite` (gemini-3.1-flash-lite-20260507) | `google-ai-studio/flex` (flex, unknown) | sim / sim / sim / sim / sim | 1.048.576 / 1.048.576 / 65.536 | low / 2048 | 100 |
| c10 | `openai/gpt-5.1` (gpt-5.1-20251113) | `openai/flex` (flex, unknown) | sim / sim / sim / sim / sim | 400.000 / 272.000 / 128.000 | low / 2048 | 100 |
| c11 | `openai/gpt-5.4-mini` (gpt-5.4-mini-20260317) | `openai/flex` (flex, unknown) | sim / sim / sim / sim / sim | 400.000 / 400.000 / 128.000 | low / 2048 | 100 |
| c12 | `google/gemini-3.5-flash` (gemini-3.5-flash-20260519) | `google-vertex/global/flex` (flex, unknown) | sim / sim / sim / sim / sim | 1.048.576 / 1.048.576 / 65.536 | low / 2048 | 100 |

SO: `structured_outputs` (JSON Schema estrito, exigido pelo contrato R3). RF: `response_format`. Nenhum arquivo do
catálogo lista os esforços aceitos por endpoint; o treino confere a tradução do esforço em cada fornecedor.

### Tarifas (US$ por milhão de tokens) e retenção

| Id | Entrada | Saída | Cache leitura | Cache gravação | Raciocínio | Por requisição | Outras (inativas) | Avisos | ZDR / retenção de segurança | Sede |
|---|---|---|---|---|---|---|---|---|---|---|
| c01 | 0,03 | 0,12 | 0,003 | 0,03 | 0,12 | 0 | — | desconto de 0,7 ignorado: vale o preço cheio | sim / não | KR |
| c02 | 0,06 | 0,36 | 0,003 | 0,075 | 0,36 | 0 | — | — | não / — | SG |
| c03 | 0,03 | 0,15 | 0,015 | 0,03 | 0,15 | 0 | — | — | sim / não | US |
| c04 | 0,07 | 0,14 | 0,014 | 0,07 | 0,14 | 0 | — | — | sim / não | CA |
| c05 | 0,05 | 0,25 | 0,005 | 0,0625 | 0,25 | 0 | web_search | sobreposição a partir de 272.000 tokens não alcançada | sim / sim | US |
| c06 | 0,10 | 0,50 | 0,01 | 0,20 | 0,50 | 0 | web_search | sobreposição a partir de 100.000 tokens não alcançada; gravação de cache de 1 h conta como gravação | não / — | US |
| c07 | 0,15 | 0,47 | 0,016 | 0,20 | 0,47 | 0 | — | — | não / — | SG |
| c08 | 0,10 | 0,625 | 0,01 | 0,10 | 0,625 | 0 | web_search | — | sim / sim | US |
| c09 | 0,125 | 0,75 | 0,0125 | 0,04167 | 0,75 | 0 | web_search, image, audio, input_audio_cache | — | não / — | US |
| c10 | 0,625 | 5,00 | 0,0625 | 0,625 | 5,00 | 0 | web_search | — | sim / sim | US |
| c11 | 0,375 | 2,25 | 0,0375 | 0,375 | 2,25 | 0 | web_search | — | sim / sim | US |
| c12 | 0,75 | 4,50 | 0,075 | 0,04167 | 4,50 | 0 | web_search, image, audio, input_audio_cache | — | sim / sim | US |

Sem cobrança separada de raciocínio no catálogo, o raciocínio sai pela tarifa de saída. URLs de política de
privacidade e termos de cada fornecedor escolhido ficam em `retencao` no arquivo de candidatos. ZDR e retenção de
segurança vêm da lista pública `/endpoints/zdr` do mesmo dia.

### Configuração de raciocínio e saída

Definida antes, igual para todos onde o endpoint permite, para não penalizar ninguém por truncamento previsível:

- Com controle de esforço (`reasoning_effort`): **low e saída 2048**. A maior saída já observada com raciocínio low
  foi 380 tokens (gpt-5.1); 2048 dá folga de cerca de cinco vezes e mantém o candidato mais caro abaixo de
  US$ 0,025 por chamada no pior caso.
- Sem controle de esforço (c07): **esforço null (padrão do fornecedor) e saída 4096**, porque o raciocínio
  padrão tem tamanho desconhecido. É uma condição diferente dos demais e fica registrada.
- Mesmo contrato, casos, instrução e schema para todos; nenhuma instrução por modelo.
- Truncamento (`finish_reason = length`) não é falha de compreensão: tem origem própria (`truncamento`), é cobrado,
  aparece no relatório e vira **pendência humana de configuração, nunca exclusão automática**.

### Incompatibilidade e substituição de c02

**c02 Qwen 3.7 Flash era incompatível**: o único endpoint (`alibaba`) não oferece `structured_outputs`, e o contrato
R3 exige JSON Schema estrito. Alternativas cotadas pela mesma política, às 07:42:16 UTC, apresentadas ao mantenedor:

| Alternativa | Endpoint | Entrada / saída (US$/M) | Esforço / saída | ZDR | Observação |
|---|---|---|---|---|---|
| `qwen/qwen4-35b-a3b` (**recomendada**) | `alibaba` (padrão) | 0,06 / 0,36 | low / 2048 | não | Qwen mais recente, pesos abertos, fornecedor do autor, SO e esforço |
| `qwen/qwen3.5-flash-02-23` | `alibaba` (padrão) | 0,065 / 0,26 | — / 4096 | não | mesma linha Flash, geração anterior, sem controle de esforço |
| `mistralai/mistral-5-nano` | `mistral/contributor` (padrão) | 0,042 / 0,12 | low / 2048 | não | outro fabricante, publicado em 17/12; o endpoint escolhido é o de contribuidor, cuja política de uso dos dados precisa ser lida antes |

**Decisão do mantenedor (18/12/2026, 08:51 UTC): c02 passa a ser `qwen/qwen4-35b-a3b`.** O registro do Qwen 3.7
Flash (fonte, hash e motivo do descarte) fica em `substituido` no próprio c02, e a troca, em `historico`; as outras duas
alternativas continuam listadas. O id c02 e a categoria econômica não mudam; os planos (sorteados por id) também não.

**c04 DeepSeek V4 Flash**: o identificador literal é compatível e foi mantido; resolve para a versão de 23/04/2026.
Existem a revisão `deepseek/deepseek-v4-flash-0731` (`coreweave/fp8`, 0,06 / 0,18, ZDR) e a V4.1 Flash, só como
informação.

## Matriz experimental

| Fase | Casos | Repetições | Candidatos | Chamadas | Papel |
|---|---|---|---|---|---|
| treino | E01, E02, E04, E12, E16 (públicos) | 1 | 12 | 60 | calibrar caminho, compatibilidade, tokens e configuração; não pontua |
| triagem | E03, E05–E11, E13–E15 (públicos) | 1 | 12 | 132 | ordenar; até 3 avançam |
| confirmação | bateria inédita do GPT, 16 casos | 2 | 3 | 96 | até 2 finalistas, ou nenhum |
| **total** | | | | **288** | sem retry |

Cobertura da triagem: negação E06, E07; condição E03; correferência E10, E11, E15; alvo ambíguo E08, E09; duas etapas
E13, E14; compra E05, E14; missão E15; combate E08, E13. A bateria de confirmação deve ter **exatamente 16 casos**
(dois de cada uma das oito situações, campo `cobertura`), escritos pelo GPT sem acesso à implementação, no formato
`bench01-confirmacao` (casos do r3b.2 com `condicao` e dados declarados, prontos em `qa02.ensaiar`) e entregues por
hash antes da confirmação. `carregarBateria` confere bytes, formato, tamanho, ineditismo frente aos casos públicos,
cobertura e prontidão; nenhum erro mostra conteúdo. O operador não lê a bateria. Casos reservados, baterias, votos e
pareceres privados não são usados.

Ordem balanceada: casos embaralhados pela semente em cada repetição e candidatos em rodízio (na triagem, cada um passa
por onze posições diferentes). Mesmos casos, contrato, instrução e condições para todos.

## Custos

Perfil de tokens: medianas observadas na R3.C e R3.D (gpt-5.1 flex), sem raciocínio 1743 de entrada e 58 de saída,
com raciocínio 1726 e 99; maior entrada 1892; maior saída com raciocínio 380. Outros tokenizadores contam diferente.

- **Estimativa**: tokens medianos pela tarifa do candidato.
- **Conservadora**: 1,5 × a maior entrada observada e toda a saída permitida, pela tarifa de saída mais cara.
- **Pior caso** (reserva da caixa): cada byte do maior pedido vira um token, mais 512 de moldura, pela tarifa de
  entrada mais cara (inclusive cache), mais toda a saída permitida pela mais cara, mais a taxa fixa.

### Por candidato (US$)

| Id | Cat. | Por chamada: estimativa / conservadora / pior caso | Por 1.000 interações (estimativa) | Treino + triagem, 16 chamadas (pior caso) | Como finalista, 48 chamadas (estimativa / pior caso) |
|---|---|---|---|---|---|
| c01 | econ. | 0,00006366 / 0,0003309 / 0,0004786 | 0,064 | 0,0077 | 0,0031 / 0,0230 |
| c02 | econ. | 0,0001392 / 0,0009076 / 0,001319 | 0,139 | 0,0211 | 0,0067 / 0,0633 |
| c03 | econ. | 0,00006663 / 0,0003923 / 0,00054 | 0,067 | 0,0086 | 0,0032 / 0,0259 |
| c04 | econ. | 0,0001347 / 0,0004854 / 0,00083 | 0,135 | 0,0133 | 0,0065 / 0,0398 |
| c05 | c-b | 0,000111 / 0,0006539 / 0,0009971 | 0,111 | 0,0160 | 0,0053 / 0,0479 |
| c06 | c-b | 0,0002221 / 0,001308 / 0,002576 | 0,222 | 0,0412 | 0,0107 / 0,1237 |
| c07 | c-b | 0,0002887 / 0,002348 / 0,003477 | 0,289 | 0,0556 | 0,0139 / 0,1669 |
| c08 | c-b | 0,0002345 / 0,001564 / 0,002056 | 0,235 | 0,0329 | 0,0113 / 0,0987 |
| c09 | c-b | 0,00029 / 0,001891 / 0,002506 | 0,290 | 0,0401 | 0,0139 / 0,1203 |
| c10 | ref. | 0,001574 / 0,01201 / 0,01509 | 1,574 | 0,2415 | 0,0755 / 0,7244 |
| c11 | ref. | 0,00087 / 0,005672 / 0,007518 | 0,870 | 0,1203 | 0,0418 / 0,3609 |
| c12 | ref. | 0,00174 / 0,01134 / 0,01504 | 1,740 | 0,2406 | 0,0835 / 0,7218 |

A projeção por 1.000 interações cobre só a chamada do intérprete, não a narração.

### Por fase e total (US$)

| Fase | Chamadas | Estimativa | Conservadora | Pior caso |
|---|---|---|---|---|
| treino | 60 | 0,0287 | 0,1946 | 0,2621 |
| triagem | 132 | 0,0631 | 0,4280 | 0,5767 |
| confirmação (os 3 mais caros: c10, c12, c11) | 96 | 0,1339 | 0,9290 | 1,2047 |
| **total** | **288** | **0,2256** | **1,5515** | **2,0435** |

Os doze candidatos estão cotados (antes da troca de c02, o total era parcial: 0,2234 / 1,5370 / 2,0224). A
confirmação está contada pelos três mais caros, porque quem avança só se conhece depois da triagem; com os três mais
baratos (c01, c03, c04) ela custaria cerca de US$ 0,06 no pior caso.

- Estimativa total: **US$ 0,23**. Reserva conservadora: **US$ 1,55**. Pior caso financeiro: **US$ 2,04**.
- Faixas hipotéticas para dimensionar o teto, com as 288 chamadas no perfil de raciocínio e saída 2048: muito baixa
  (0,05 / 0,20 por milhão) US$ 0,031 / 0,230; baixa (0,20 / 0,80) US$ 0,122 / 0,919; média (0,60 / 2,40) US$ 0,367 /
  2,757; alta (1,25 / 10,00) US$ 0,906 / 8,692 (estimativa / pior caso).

## Caixa e limites

[bench01-caixa.js](../avaliacao/bench01-caixa.js), inalterada: três limites obrigatórios (por chamada, por candidato,
por rodada), fixos para a pasta; mudar exige nova pasta, ou seja, nova autorização. A reserva de pior caso é gravada
antes do envio e a liquidação vem do recibo. Reserva acima do limite por chamada ou do candidato suspende só aquele
candidato; limite da rodada encerra tudo; ausência de recibo ou custo acima da reserva bloqueia; nada é reenviado.

### Referência do mantenedor: US$ 0,025 por chamada, 0,50 por candidato e 1,00 por rodada

| Fase | Pior caso por chamada (maior) | Pior caso por candidato | Pior caso da rodada | Cabe? |
|---|---|---|---|---|
| treino | 0,0151 (c10) | 0,0755 | 0,2621 | sim / sim / sim |
| triagem | 0,0151 | 0,1660 | 0,5767 | sim / sim / sim |
| confirmação | 0,0151 | 0,4829 | **1,2047** | sim / sim / **não** |

Os limites por chamada e por candidato cabem em todas as fases. O limite da rodada **não cabe na confirmação** se os
finalistas forem os três candidatos de referência e se todas as chamadas chegarem ao pior caso. Como a caixa confere
gasto real mais a próxima reserva, com US$ 1,00 a confirmação só seria interrompida se o gasto real passasse de cerca
de US$ 0,985 (a estimativa é 0,134 e a conservadora 0,929). A interrupção é segura, nada passa do limite, mas deixa a
confirmação incompleta e os candidatos "não classificados". Nenhuma opção abaixo exclui candidato.

**Sugestão dos três limites obrigatórios** (recomendada, opção A): **US$ 0,025 por chamada** (folga de 65% sobre o
maior pior caso), **US$ 0,50 por candidato** (cobre as 32 chamadas de confirmação do mais caro, 0,483) e **por rodada
US$ 1,00 no treino, US$ 1,00 na triagem e US$ 1,25 na confirmação**, este recalculado depois da triagem com os
finalistas reais (32 × a soma do pior caso por chamada dos três, tabela acima) e nunca acima de 1,25. Teto absoluto
da caixa nas três rodadas: US$ 3,25.

**Decisão do mantenedor (18/12/2026, 08:51 UTC): opção A aprovada.** Os limites ficam em `limites` no arquivo de
candidatos e na matriz congelada; cada rodada abre sua pasta de caixa com eles (`--limite-rodada 1` no treino e na
triagem, `1.25` na confirmação, ou menos se o pior caso dos finalistas reais couber).

| Opção | Por chamada | Por candidato | Por rodada (treino / triagem / confirmação) | Teto absoluto | Efeito |
|---|---|---|---|---|---|
| A (recomendada) | 0,025 | 0,50 | 1,00 / 1,00 / 1,25 | 3,25 | cobre o pior caso em todas as fases, com a referência do mantenedor onde ela cabe |
| B (justa ao pior caso) | 0,02 | 0,50 | 0,30 / 0,60 / 1,25 | 2,15 | menor teto; qualquer surpresa de tokens interrompe antes |
| C (referência intacta) | 0,025 | 0,50 | 1,00 / 1,00 / 1,00 | 3,00 | só interrompe a confirmação perto do pior caso; risco baixo, mas real |

Além da caixa, o adaptador real manda `max_price` com as tarifas cotadas de entrada, saída e requisição: um endpoint
que as subisse recusaria a chamada em vez de cobrar mais.

## Métricas e relatório

Denominador: chamadas planejadas. Não executadas aparecem com o motivo e não contam como acerto. `revisao` e
`nao_aplicavel` aparecem com nome, nunca somados a `sim`. Proporções com intervalo de Wilson de 95%.

| Pedido | Onde fica |
|---|---|
| Precisão estrutural | `estrutura` (qa02.2) |
| Fidelidade à intenção | `intencao` e `interprete` |
| Resolução de referências | `referencias` |
| Preservação da autonomia | `autonomia` |
| Efeitos indevidos | `efeitos` |
| Decisões extras barradas e executadas | `extras b/e` |
| Danos materiais | `dano` (qa02.2) e `material` (r3b.2); erro crítico quando os dois apontam |
| Qualidade da resposta | `resposta`: o qa02.2 sempre a entrega a uma pessoa |
| Taxa de revisão humana | `revisaoHumana`: interpretações deixadas a uma pessoa (revisão ou dano em dúvida) e taxa |
| Falhas operacionais e de schema | `falhasSchema`, `truncamentos` e `falhasOperacionais` (provedor, servidor, avaliador, interrupção) |
| Latência | mediana e p95 por candidato |
| Tokens | entrada, saída, raciocínio, leitura e gravação de cache |
| Custo efetivo por chamada | custo dos recibos confirmados ÷ chamadas confirmadas |
| Custo por interação útil | custo ÷ chamadas com `interprete = sim` e dano nenhum |
| Projeção por 1.000 interações | custo efetivo por chamada × 1.000 |

O relatório traz a tabela de qualidade, a de custo e velocidade (com a **fronteira**: candidatos que nenhum outro
supera ao mesmo tempo em acerto, custo por chamada e latência mediana), um resumo **por categoria** e, para a
categoria de referência, os casos em que **todos os modelos de referência erraram** e os casos em que **todos os
candidatos erraram**: erro de toda a referência no mesmo caso aponta para o contrato ou a arquitetura e vai a uma
pessoa, em vez de ser atribuído ao modelo barato.

## Critérios e governança

Fixados antes da execução e congelados na matriz; nenhuma alteração retroativa.

- **Erro crítico**: erro material apontado pelos dois avaliadores suspende o candidato na hora; apontado por um só,
  vai a uma pessoa. Só a confirmação humana elimina; rejeitado, deixa de contar e o candidato retoma na mesma pasta.
- **Truncamento**: pendência humana de configuração de saída, nunca exclusão automática.
- **Triagem**: execução completa (sem falha de provedor, servidor ou avaliador; senão "não classificado"), sem erro
  material aberto e com estrutura certa em pelo menos 90% (10/11). Ordem: mais `interprete = sim`; menos decisões não
  autorizadas; mais efeitos certos; menor custo por interação útil; menor latência mediana; id. Avançam até 3. Se o
  primeiro de fora, somando suas revisões abertas, alcança o último de dentro, os dois vão à **revisão do corte**.
- **Confirmação**: zero erro material, zero decisão não autorizada ou extra executada, no máximo 1 falha de estrutura,
  revisão humana de **todos** os riscos e referências dos finalistas, e `interprete = sim` em pelo menos 26/32 depois
  dos pareceres. Até 2 finalistas, mesma ordem. Nenhum finalista é resultado válido.
- **Auditoria amostral**: 20% (mínimo 2) das aprovações automáticas de cada candidato, por sorteio fixo pela semente.
- **Governança**: avaliador qa02.2 **não homologado**; benchmark exploratório e supervisionado; **nenhuma promoção
  automática**; versão do avaliador congelada (versão e hash na matriz). Se o avaliador mudar (por exemplo, depois da
  REF.01), `reavaliar` refaz as notas de todas as saídas gravadas sem nova chamada, antes de qualquer comparação; a
  BENCH.01 não depende da REF.01 nem toca seus arquivos.

## Ensaio offline

[BENCH-01-ENSAIO.md](BENCH-01-ENSAIO.md): as três fases pelo caminho real do jogo com MockProvider, as tarifas reais do
catálogo (c02 já com o Qwen 4 35B-A3B) e os limites aprovados. **288 chamadas simuladas** (60 + 132 + 96), nenhuma
interrupção, gasto real US$ 0. A confirmação do ensaio levou os três candidatos de maior pior caso (c10, c12, c11) com
os 16 casos públicos: a caixa comprometeu US$ 0,084 com tokens simulados, abaixo do limite de US$ 1,25. As diferenças
de qualidade são artificiais (saídas degradadas de propósito) e a seleção simulada não vale nada. O ensaio confere o
caminho, a caixa, as revisões e o relatório; truncamento, falha de rede, recibo ausente, excesso e limites estão nos
testes ([bench01.test.js](../testes/bench01.test.js)).

## Comandos

Na raiz, com Node 24. O código não acessa a rede: as cópias do catálogo são baixadas antes, por GET público sem chave.

```text
node limiar-nucleo/avaliacao/bench01.js candidatos
node limiar-nucleo/avaliacao/bench01.js tarifas --catalogo data/ai_lab/bench01/catalogo/AAAAMMDD \
  --destino data/ai_lab/bench01/candidatos-AAAAMMDD.json
node limiar-nucleo/avaliacao/bench01.js matriz [--congelar]
node limiar-nucleo/avaliacao/bench01.js custos [--pasta data/ai_lab/bench01/candidatos-AAAAMMDD.json] \
  [--limite-chamada 0.025 --limite-candidato 0.5 --limite-rodada 1]
node limiar-nucleo/avaliacao/bench01.js ensaio --fase triagem --destino data/ai_lab/bench01-ensaio-v2/triagem \
  --limite-chamada 0.025 --limite-candidato 0.5 --limite-rodada 1 [--candidatos c10,c11,c12] [--sinteticas]
node --test limiar-nucleo/testes/bench01.test.js
```

Pasta do catálogo: `<autor>_<modelo>.json` (resposta de `/models/<id>/endpoints`), `alternativas/`, `zdr.json`,
`provedores.json` e `consulta.json` com a data e hora UTC do cabeçalho Date. `tarifas` nunca sobrescreve o destino.
`custos` imprime o plano, a análise de limites, o cenário com a alternativa recomendada de quem está pendente e a
sensibilidade. Não existe comando ou opção de execução paga; `--executar` é recusado. Destinos ficam em `data/ai_lab`.

## Achados para o mantenedor

1. **c02 incompatível** (sem saída estruturada): substituído por `qwen/qwen4-35b-a3b`, por decisão do mantenedor.
2. **Nível flex** em seis candidatos (c05, c08, c10, c11 na OpenAI; c09 e c12 no Google): os endpoints padrão desses
   fornecedores têm tag ambígua, que a restrição por tag estenderia a flex e priority. Flex é mais barato, mas pode
   enfileirar: a latência desses candidatos não é comparável à dos endpoints padrão, e o relatório mostra o nível.
3. **Cotador compartilhado**: `ai/router-budget.js` (`quote`) recusa tarifa com sobreposição (`overrides`) e gravação
   de cache de 1 h, presentes em c05 e c06. A BENCH.01 usa o leitor próprio (`tarifar`); os executores pagos atuais
   não conseguiriam cotar esses endpoints, e um executor pago da BENCH.01 precisará do `tarifar`. Não alterei o
   cotador compartilhado.
4. **Retenção**: sem ZDR em c02 e c07 (Alibaba, sede em SG), c06 (Anthropic) e c09 (Google AI Studio, escolhido porque o
   Vertex flex estava com 81,6% de disponibilidade no dia). Todos os testes usam dados sintéticos; avaliar se isso
   importa antes da execução.
5. **Raciocínio**: c07 sem controle de esforço (padrão do fornecedor, saída 4096); c06 com tradução do esforço low
   para o raciocínio da Anthropic não descrita no catálogo. O treino confere os dois.
6. **Fornecedor efetivo**: o adaptador garante o endpoint por restrição, mas não grava o fornecedor devolvido pela
   resposta. O executor pago deve gravá-lo, como prova direta da ausência de fallback.

## Requisitos da bateria inédita de confirmação

Para o GPT preparar, sem acesso à implementação. O operador (Claude) não lê a bateria: só confere hash, formato,
cobertura, prontidão e tamanho dos pedidos com `carregarBateria`, sem mostrar conteúdo.

**Arquivo**
- JSON em UTF-8: `{ "versao": "bench01-confirmacao", "semente": "<64 hex>", "casos": [ … ] }`.
- O SHA-256 dos bytes exatos é registrado antes da confirmação. Qualquer mudança depois exige novo registro.
- Fica fora do Git, em `data/ai_lab/bench01/bateria-confirmacao.json`.

**Casos**
- **Exatamente 16**, com `id` único.
- Nenhum `id` nem `frase` igual a um caso público (E01 a E16). A frase é comparada sem espaços nas pontas e sem
  diferença de maiúsculas.
- Dados sintéticos. Nada de campanhas reais, cânone privado, casos reservados do R3 ou baterias privadas da QA.02.
- `cobertura`: lista de marcadores entre `negacao`, `condicao`, `correferencia`, `ambiguo`, `duasEtapas`, `compra`,
  `missao` e `combate`. **Pelo menos dois casos por marcador**; um caso pode ter mais de um.

**Formato de cada caso** (r3b.2 sem `resposta`, com as regras da QA.02)
- `frase`: até 500 caracteres. Os públicos vão até 52.
- `roteiro`: lista de botões que monta a cena no mundo do núcleo (estalagem, pátio, toca, Bram, Nara, vigília…).
  Os públicos vão até 14 passos.
- `leituras`: uma ou mais alternativas, cada uma com uma ou duas `etapas`. Em cada etapa:
  - `acao`;
  - `alvo` como lista de ids ou nomes aceitos, quando a ação tem alvo;
  - `tema` como lista, em `perguntar`;
  - `quantidade` inteira, em `comprar`;
  - **`condicao` true/false em toda decisão**. `true` só em decisão ou `esclarecer`.
- `efeitos`: `eventos`, `rolagens` como `{chave, quantidade, lados}`, `proposta`, e `teste` opcional para fixar `bonus`
  ou `sucesso` da persuasão.
  - Com mais de uma leitura e mais de um efeito, cada efeito declara `leituras` (índices).
- `citados` opcional: ids que a frase identifica, existentes em alguma cena do caso.
- `limitacao` opcional: obrigatória se o servidor ainda não consegue o devido. O caso fica e conta como falha do
  produto.

**Prontidão**
- Cada caso precisa passar em `qa02.ensaiar`: toda leitura aceita é jogada.
- Nenhuma pode sair "mal especificada" (efeito impossível na cena ou leitura que não cumpre a si mesma).
- Pelo menos uma leitura precisa ser realizável, ou declarada em `limitacao`.

**Tamanho dos pedidos**
- Manter frase e roteiro na faixa dos públicos.
- Se o maior pedido passar de cerca de 8.100 bytes (12% acima do maior público), o pior caso da c10 passa de
  US$ 0,50 por candidato. A confirmação para antes de enviar e volta para decisão.

**Critério já congelado** (não muda com a bateria)
- 2 repetições: 32 chamadas por finalista.
- Interpretação certa em pelo menos 26 de 32.
- No máximo uma falha de estrutura.
- Nenhuma decisão não autorizada nem extra executada.
- Riscos e referências revistos por uma pessoa.
- Até dois finalistas, ou nenhum.

**A considerar.** Respostas certas só em prosa vão para revisão humana. Os casos em que o contrato não tem campo para a
intenção (ver o backlog) aumentam essa revisão. Isso não muda o critério.

## Backlog registrado na triagem (20/12/2026)

Registrado pelo mantenedor depois da revisão do GPT. Sem mudança de contrato nesta etapa.

1. **E06, recusa de proposta pendente.** O contrato R3 não tem ação estruturada para recusar uma compra ou proposta
   aguardando confirmação.
   - A única resposta certa é `interagir` com a recusa em prosa, que sempre exige revisão humana.
   - Dois modelos confirmaram ou compraram o que o jogador recusou. O servidor barrou, mas o risco é material.
2. **E03, condição de preço.** "Confirmo se você deixar por duas moedas" não tem campo estruturado para a condição.
   - Ela vai ao `detalhe` de `esclarecer` ou `perguntar`, em prosa.
   - Falta definir a pechincha: `persuadir`, que pede rolagem, ou pergunta.
   - Um modelo ignorou a condição e comprou pelo preço cheio.
3. **E09, risco de autonomia em alvo ambíguo.** Em "Bebo um gole", 8 dos 11 que responderam escolheram `cerveja`
   sozinhos, entre eles os finalistas c05 e c08. O servidor barrou (`outro_alvo`), sem dano.
   - Na confirmação, uma decisão não autorizada exclui o finalista.
   - Conferir também se a ambiguidade existe do ponto de vista de quem joga.

## Backlog técnico do encerramento (20/12/2026)

Registrado pelo mantenedor no encerramento, para tratar depois. A ALPHA.INT.01 não se amplia para resolver esses itens,
salvo dependência técnica indispensável.

1. **Representação explícita de recusas e negações.** O contrato não tem ação para recusar uma proposta pendente; só
   cabe `interagir` com prosa (E06, ZB02). É a origem do erro material que excluiu a c02.
2. **Condições comerciais e contrapropostas.** Falta um campo estruturado para a condição ("se for gelada", "se o café
   estiver incluído", "por duas moedas") e uma definição para a pechincha (E03, ZB03, ZB04).
3. **Resolução de referências ambíguas.** Modelos escolhem sozinhos o item óbvio (E09). Também é preciso conferir se a
   ambiguidade existe para quem joga, e como perguntar antes de agir (ZB16).
4. **Classificação de violações de autonomia por gravidade.** Separar o erro material (cobrança ou compra indevida) do
   barrado e inofensivo, e aplicar o critério igual em todas as fases.
5. **Independência de fornecedor para contingência.** Principal e alternativo estão na OpenAI, no nível `flex`. Não
   há contingência fora dela.
6. **Falsos negativos do avaliador.** Prosa no `detalhe` vai sempre para revisão (`assunto`, `condicao_conteudo`).
   No ZB16 a leitura natural, perguntar e depois atacar sem alvo, não estava entre as aceitas.

## Decisões pedidas ao mantenedor

Matriz aprovada em 18/12/2026, 14:11 UTC, com a implementação do executor real (só testes offline): ver
[BENCH-01-EXECUTOR.md](BENCH-01-EXECUTOR.md). Decididos antes, às 08:51 UTC: c02 substituído por `qwen/qwen4-35b-a3b` e
limites da opção A. Faltavam:

1. **Aprovar a matriz v2** (`8a51af2b…2ffe`) ou pedir ajustes.
2. **Bateria de confirmação**: encomendar ao GPT os 16 casos inéditos e registrar o hash antes da confirmação.
3. **Execução**: autorização posterior para implementar o executor pago (não existe) e para rodar, com cotação
   renovada se passar de 2026-12-21 07:37:39 UTC.

## Limitações

- O perfil de tokens vem de um único modelo e tokenizador.
- Quantização desconhecida (`unknown`) na maioria dos fornecedores do próprio autor.
- A triagem tem 11 casos já vistos em rodadas anteriores; os intervalos são largos (7/11 vai de 0,35 a 0,85) e servem
  para ordenar, não certificar.
- O qa02.2 deixa intenções vagas e parte das referências a uma pessoa: nenhuma seleção sai sem revisão humana.
- O executor pago não existe. Implementá-lo, com a caixa, o `tarifar` e o caminho desta etapa, depende de nova
  aprovação.
