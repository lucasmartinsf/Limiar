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
- **Falhas** (`orcamento.js` e `sessoes.js`). Veja a tabela abaixo. Nenhuma falha cria prévia, altera o save ou
  avança a revisão; a interface preserva o texto digitado (`interface/jogo.js`).
- **Telemetria**. Cada tentativa guarda status, duração, tokens, custo ou reserva retida e o modelo informado pelo
  recibo (`modeloReal`). A sessão expõe os agregados (chamadas, falhas por status, mediana e máximo de latência,
  tokens, custo confirmado, reservas retidas) e a faixa da Alpha os mostra. Nada de prompt, resposta ou chave.

## Falhas

| Situação | Status | Recibo | Orçamento | Sessão |
|---|---|---|---|---|
| Tempo esgotado (45 s) | TIMEOUT | não | reserva retida como gasta | continua; reenvio manual |
| HTTP 429, HTTP 5xx ou rede | PROVIDER | não | reserva retida como gasta | continua; reenvio manual |
| JSON ou schema inválido | INVALID | sim | custo do recibo | continua |
| Truncamento (`finish_reason = length`) | TRUNCADO | sim | custo do recibo | continua |
| Recusa local antes do envio | CONFIG | — | reserva liberada (nada enviado) | continua |
| 401, outro 4xx, resposta sem custo | AUTH, REJECTED… | não | reserva retida | **bloqueada** (Reserva sem recibo) |
| Três TIMEOUT ou PROVIDER seguidos | — | — | — | **bloqueada** (Falhas operacionais seguidas) |

**Decisão a revisar.** Na JOGO.01 qualquer falta de recibo bloqueava a sessão; como cada ordem abre uma única
sessão, um só 429 exigia nova ordem. Aqui vale a regra já aprovada na BENCH.01.1 e .2: tempo esgotado e erro do
provedor sem recibo mantêm a reserva inteira contada como gasta e não bloqueiam; três seguidos bloqueiam. O controle
financeiro não afrouxa: a reserva cobre a capacidade inteira de entrada, a saída e a margem de raciocínio.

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
- Na página, escolha o intérprete, marque a autorização e inicie a sessão. Cada pedido em texto abre a revisão da
  etapa; nada muda antes de “Confirmar etapa”. Pagamentos pedem os termos, um aceite explícito e outra confirmação.

## Demonstração offline do caminho real

```powershell
node limiar-nucleo/testes/alpha-int01-demo.js
```

Sobe o servidor em modo openrouter com ordem sintética (tarifa da c05), chave fictícia, pasta temporária e um OpenRouter
falso no processo. As frases do roteiro do mock (`servidor/exemplos.js`, por exemplo “Oi, Nara!”, “Pago a Nara e
atravesso.”, “Vou à estalagem e falo com Bram.”) recebem a resposta certa em R3. “falha 429”, “falha 500”,
“falha rede”, “falha invalida” e “falha truncada” simulam as falhas.

## Evidência

- `node --test limiar-nucleo/testes/alpha-int01.test.js`: 5 testes pelo adaptador real com fetch falso. Corpo enviado
  (modelo, `reasoning.effort = low`, `max_tokens = 2048`, `provider.only = openai/flex`, sem fallback, schema estrito,
  sem semente nem dados da ordem); fluxo de ponta a ponta com conversa, suborno, aceite literal sem inferência, débito e
  deslocamento; GPT-5.1 pela ordem; tarifa da ordem; as falhas da tabela com save, revisão e prévia intactos;
  recuperação após falhas; bloqueio por três seguidas e por 401; recusa local sem cobrança.
  Todos falham com `orcamento.js` e `sessoes.js` da base.
- `alpha.test.js` ajustado: o tempo esgotado agora mantém a sessão utilizável (antes bloqueava); o perfil real é só R3.
- Núcleo 362/362, legado 200/200, demonstração e ciclo ok. `alpha-navegador.js` passou em Chromium headless.
- Interface conferida com Playwright sobre a demonstração: perfil “GPT-6 Luna (principal)”, revisão, consequência no
  diário, 429, truncamento e rede com o texto preservado, suborno com termos, aceite e débito, chegada ao pátio e recarga
  com a telemetria persistida. Sem erros na página.

## Limitações

- **Nenhuma chamada real foi feita.** O comportamento do Luna em jogo livre segue não verificado. Na confirmação ele
  teve 17 interpretações certas, 13 em revisão e 2 erradas em 32, sem decisão não autorizada.
- O gateway reúne HTTP 429, 5xx e falha de rede em PROVIDER. Separá-los exigiria mudar o gateway ou o intérprete
  congelados; ficou fora desta etapa.
- A consequência é o texto determinístico da mesa. Não há narração generativa: a seleção do narrador está fora do
  escopo.
- O mock e a demonstração só conhecem as frases de `exemplos.js`.
- `modeloReal` é registrado, não conferido: `provider.only` e `allow_fallbacks: false` são a proteção.
- Itens do backlog da BENCH.01 continuam abertos: recusa de proposta, condição de preço, alvo ambíguo (E09). Na
  Alpha eles não executam nada sozinhos: toda etapa passa pela revisão de quem joga e pela validação do servidor.
- Cobrança tardia ou acima da tarifa local pode exceder a previsão (como na JOGO.01). O banco é local e sem criptografia.
