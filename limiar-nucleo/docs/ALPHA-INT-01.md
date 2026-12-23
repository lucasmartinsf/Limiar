# ALPHA.INT.01 — intérprete selecionado no Alpha jogável

Tarefa: [ALPHA.INT.01](../../.agents/tasks/ALPHA.INT.01.md), pedida por Lucas em 20/12/2026 após o encerramento da
BENCH.01. Executor Claude Code, revisão GPT, merge só com aprovação de Lucas. Base master `c63845e`.
Nenhuma inferência paga: toda a verificação usa MockProvider ou um OpenRouter falso no próprio processo.

## O que mudou

A sessão descartável da [JOGO.01](JOGO-01.md) já tinha o caminho completo: intérprete, prévia vinculada, confirmação
por etapa, reserva antes do envio, recibo, Desfazer e parada. Esta etapa só configura o modelo escolhido, trata as falhas
e expõe a telemetria. Contratos, instrução, schema, `interprete.js`, `exemplos.js`, gateway e adaptador **não mudaram**,
de modo que os hashes da matriz `a47797dd…88cc` e o mapa congelado da QA continuam válidos.

- **Modelos** (`servidor/alpha/orcamento.js`). A ordem do operador aceita `openai/gpt-6-luna` (c05, principal) ou
  `openai/gpt-5.1` (c10, alternativo), sempre no endpoint `openai/flex`. Trocar de modelo é emitir outra ordem; não
  há fallback nem escolha pelo pedido HTTP.
- **Configuração validada**. Com o provedor real, o único perfil é o da confirmação: contrato `nucleo-05r3`, esforço
  `low`, saída 2048 tokens, tempo limite de 45 s, sem retry. R2 e R2i ficam só no mock, para os ensaios offline.
- **Ordem do operador** (`servidor/alpha/ordem.js`, novo). Monta `armazenamento/alpha/autorizacao.json` do catálogo
  público de endpoints (GET sem chave, ou arquivo baixado) e passa pela mesma validação do servidor. Rejeita endpoint
  ausente ou indisponível, parâmetro faltante, tarifa ilegível ou com categoria desconhecida e sobreposição de preço
  alcançável. A sobreposição da c05 (a partir de 272.000 tokens) é inalcançável: a maior entrada possível é de
  cerca de 23.700 tokens (`entradaMaxima`). Não sobrescreve uma ordem sem `--substituir`.
- **Falhas** (`orcamento.js`, `sessoes.js` e `falhas.js`). Veja a tabela abaixo. Nenhuma falha cria prévia, altera o save ou
  avança a revisão; a interface preserva o texto digitado (`interface/jogo.js`).
- **Telemetria**. Cada tentativa guarda status, duração, tokens, custo ou reserva retida e o modelo informado pelo
  recibo (`modeloReal`). A sessão expõe os agregados (chamadas, falhas por status, mediana e máximo de latência,
  tokens, custo confirmado, reservas retidas) e a faixa da Alpha os mostra. Nada de prompt, resposta ou chave.
- **Leitura do intérprete** (ALPHA.A7, `sessoes.js`). Para saber depois do playtest se uma frase falhou no modelo ou no
  motor, a sessão local (`sessoes.sqlite`) guarda em `leituras`, por chamada: a operação do pedido, a frase digitada,
  as etapas já validadas pelo contrato (com `alvo` e `detalhe`; `null` sem resposta válida), `excedente` e os
  desfechos. Cada desfecho traz a ordem da etapa e `direta`, `confirmada`, `cancelada`, `parada` ou `falha`; os dois
  primeiros levam também o resultado do motor. Etapa sem desfecho em sessão encerrada nunca chegou a um cartão.
  Botões, aceite de pagamento e o “Sim” local não criam leitura, e Desfazer não as altera. Continuam fora: prompt,
  contexto enviado, resposta bruta, erro do provedor e chave. A leitura não vai para respostas HTTP, resumo,
  diagnóstico, save da campanha ou contexto do intérprete; as tentativas seguem sem conteúdo. O arquivo não é
  criptografado e fica fora do Git. Uma parada ou queda na janela em que o recibo já se perde também perde a leitura.

## Falhas

| Situação | Registro | Recibo | Orçamento | Sessão |
|---|---|---|---|---|
| Tempo esgotado comprovado (um envio, nenhum retorno, corte de 45 s) | TIMEOUT | não | reserva retida como gasta | continua; reenvio manual |
| HTTP 429 com erro estruturado, código igual, sem uso nem outro fornecedor | RATE_LIMIT | não | reserva retida | continua |
| HTTP 5xx nas mesmas condições | PROVIDER_5XX | não | reserva retida | continua |
| JSON ou schema inválido | INVALID | sim | custo do recibo | continua |
| Truncamento (`finish_reason = length`) | TRUNCADO | sim | custo do recibo | continua |
| Recusa local antes do envio | CONFIG | — | reserva liberada (nada enviado) | continua |
| Qualquer outra falta de recibo: rede, corpo nulo ou ilegível, uso no corpo de erro, código diferente do HTTP (401 com `code` 429), outro fornecedor, 401, outro 4xx | PROVIDER, AUTH… | não | reserva retida | **bloqueada** (Reserva sem recibo) |
| Três falhas recuperáveis sem recibo seguidas | — | — | — | **bloqueada** (Falhas operacionais seguidas) |

**Como a evidência é obtida.** O gateway reúne 429, 5xx, rede e outros erros em PROVIDER e não repassa o corpo do
erro. Em vez de mudar o gateway, o adaptador ou o intérprete, `servidor/alpha/falhas.js` envolve o `fetch` só durante a
consulta (AsyncLocalStorage) e anota cada envio e retorno, como a ponte da BENCH.01. O corpo de um erro fica só na
memória para a classificação e nunca é gravado. A regra é a de `classificarFalha` (BENCH.01.2), no mesmo formato de
eventos; um teste confere as duas em 18 casos. Esta é a solução mínima proposta na revisão: o invólucro só existe no
servidor da Alpha (modo openrouter), e o servidor comum não o carrega.

**Decisão a revisar.** Na JOGO.01 qualquer falta de recibo bloqueava a sessão; como cada ordem abre uma única
sessão, um só 429 exigia nova ordem. Aqui vale a regra já aprovada na BENCH.01.1 e .2: só a falha classificada com
segurança mantém a reserva inteira contada como gasta sem bloquear; três seguidas bloqueiam. O controle financeiro não
afrouxa: a reserva cobre a capacidade inteira de entrada, a saída e a margem de raciocínio.

## Jogar com o GPT-6 Luna (operador)

Com Node 22.13 ou mais novo, na raiz do repositório:

```powershell
node limiar-nucleo/servidor/alpha/ordem.js --teto 0.50 --chamadas 100 --horas 12
$env:LIMIAR_OPENROUTER_KEY = "<chave>"
node limiar-nucleo/servidor/alpha/http.js --openrouter
```

- `--modelo openai/gpt-5.1` emite a ordem do alternativo. `--catalogo arquivo.json` usa um catálogo já baixado.
- O comando imprime tarifa, reserva por chamada e validade: confira-os antes de jogar.
- Reserva por chamada com as tarifas de 18/12: Luna US$ 0,0586, GPT-5.1 US$ 0,1905. A reserva só precisa caber no
  saldo antes do envio: quando o recibo chega, ela volta e só o custo real (cerca de US$ 0,0001 no Luna) fica gasto.
  Com teto de US$ 0,50, as 100 chamadas cabem; quem esgota o teto são as falhas sem recibo, que retêm a reserva
  inteira (cerca de sete no Luna, duas no GPT-5.1). A retenção é do teto local, não da fatura.
- Na página, escolha o intérprete, marque a autorização e inicie a sessão. Cada pedido em texto que pode mudar o
  jogo abre a revisão da etapa; nada muda antes de “Confirmar etapa”. Perguntas, gestos e esclarecimentos sem efeito
  respondem direto, com a linha “Entendido como” (ALPHA.A3, em [DECISOES](DECISOES.md)). Pagamentos pedem os
  termos, um aceite explícito e outra confirmação.
- Antes da autorização, o menu mostra o modo, o perfil configurado, as chamadas e o teto por sessão e a reserva por
  chamada (ALPHA.PRE.01). “Liberado pelo servidor local” significa só ordem, validade e ambiente conferidos: o
  OpenRouter não é consultado antes da primeira chamada. Um perfil bloqueado fica desabilitado, com o motivo do
  servidor e o próximo passo do operador; as sessões salvas continuam acessíveis. Trocar de perfil desmarca a
  autorização. Teste: `node limiar-nucleo/testes/alpha-pre01-navegador.js <caminho do Chromium>`.

## Demonstração offline do caminho real

```powershell
node limiar-nucleo/testes/alpha-int01-demo.js
```

Sobe o servidor em modo openrouter com ordem sintética (tarifa da c05), chave fictícia, pasta temporária e um OpenRouter
falso no processo. As frases do roteiro do mock (`servidor/exemplos.js`, por exemplo “Oi, Nara!”, “Pago a Nara e
atravesso.”, “Vou à estalagem e falo com Bram.”) recebem a resposta certa em R3. “falha 429”, “falha 500”,
“falha invalida” e “falha truncada” simulam falhas recuperáveis; “falha 401” e “falha rede” bloqueiam a sessão.

## Evidência

- `node --test limiar-nucleo/testes/alpha-int01.test.js`: 13 testes pelo adaptador real com fetch falso. Corpo enviado
  (modelo, `reasoning.effort = low`, `max_tokens = 2048`, `provider.only = openai/flex`, sem fallback, schema estrito,
  sem semente nem dados da ordem); fluxo de ponta a ponta com conversa, suborno, aceite literal sem inferência, débito e
  deslocamento; GPT-5.1 pela ordem; tarifa da ordem; 429, 5xx, resposta inválida e truncamento com save, revisão e
  prévia intactos; recuperação; tempo esgotado comprovado; bloqueio por três seguidas, por 401 e pelos cinco casos sem
  classificação segura (401 com código 429, 503 com uso, 503 com corpo nulo, 500 de outro fornecedor, rede);
  paridade com `classificarFalha`; recusa local sem cobrança.
- Os três casos da revisão do GPT e os demais de falha falham no checkpoint `ee5e838`.
- Revisão incremental (`7e2918a`): um HTTP 401 cujo corpo só termina depois do corte de 45 s era anotado sem retorno e
  virava tempo esgotado recuperável. O retorno agora é anotado antes da leitura do corpo; a regressão falha em
  `7e2918a`.
- `alpha.test.js` ajustado ao perfil R3 real. O tempo esgotado sem envio observado (adaptador substituído) continua
  bloqueando, como na JOGO.01.
- Núcleo 370/370, legado 200/200, demonstração e ciclo ok. `alpha-navegador.js` passou em Chromium headless.
- Interface conferida com Playwright sobre a demonstração: perfil “GPT-6 Luna (principal)”, revisão, consequência no
  diário, 429, truncamento e 5xx com o texto preservado, suborno com termos, aceite e débito, chegada ao pátio, recarga
  com a telemetria persistida e, por fim, falha de rede que bloqueia a entrada. Sem erros na página.

## Limitações

- **Nenhuma chamada real foi feita.** O comportamento do Luna em jogo livre segue não verificado. Na confirmação ele
  teve 17 interpretações certas, 13 em revisão e 2 erradas em 32, sem decisão não autorizada.
- Falha de rede sem retorno bloqueia, mesmo quando talvez nada tenha sido cobrado: sem evidência, vale a regra
  conservadora. O invólucro do `fetch` depende de o adaptador usar o `fetch` global.
- A consequência é o texto determinístico da mesa. Não há narração generativa: a seleção do narrador está fora do
  escopo.
- O mock e a demonstração só conhecem as frases de `exemplos.js`.
- `modeloReal` é registrado, não conferido: `provider.only` e `allow_fallbacks: false` são a proteção.
- Itens do backlog da BENCH.01 continuam abertos: recusa de proposta, condição de preço, alvo ambíguo (E09). Na
  Alpha eles não executam nada sozinhos: toda etapa passa pela revisão de quem joga e pela validação do servidor.
- Cobrança tardia ou acima da tarifa local pode exceder a previsão (como na JOGO.01). O banco é local e sem criptografia.
