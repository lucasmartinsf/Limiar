# 06.P · Preparação isolada do narrador

Base `2a08e27` (R2 integrada em `46f9e68`). Componente offline, testado só com MockProvider. Não está ligado
ao HTTP, às campanhas persistidas nem à interface. Fluxo por texto e botões, saves, orçamento, contratos do
intérprete e avaliação R2 continuam iguais.

| Arquivo | Papel |
|---|---|
| `nucleo/narrativa.js` | `projetarNarrativa(aventura, confirmacao)`: função pura que monta o contexto `narrador-06p`. |
| `servidor/narrador.js` | `criarNarrador(opcoes)` devolve `narrar(aventura, confirmacao)`, com AI Gateway e MockProvider. |
| `testes/narrador.test.js` | 14 testes: seção 4 da tarefa e regressões da revisão, com estados sintéticos e eventos reais. |

## Entrada

`confirmacao = { antes, registro, chat, protagonista }`.

- `antes` é o estado confirmado imediatamente anterior à ação.
- `registro` tem a forma que `campanhas.aplicarAcao` grava: `acao` (botão ou `{ texto }`), `interacao`
  (`pedido`, `texto`, `resultado`, `etapas`, `teste` e `termos` quando existirem), `eventos` e `rolagens`.
- `chat` são as interações visíveis antes desta. É opcional.
- `protagonista` vale `Lia` por padrão, o mesmo nome que o motor usa nos textos.

A projeção não lê a proposta do intérprete. Ela reaplica os eventos em ordem com `eventos.aplicar` e
divide eventos e rolagens pelas contagens de cada etapa. Para botões, a ação inteira é uma etapa.

## Contexto `narrador-06p`

A ordem dos campos é a ordem de leitura. `inicio` é o momento antes da ação e `fim` o momento depois dela.
Em cada cena, `inicio` vale ao chegar (ou antes da ação, na cena de origem), os fatos vêm em ordem e `fim` vale
ao sair (ou depois da ação, na cena final).

| Campo | Conteúdo |
|---|---|
| `protagonista` | Nome de quem executa as ações dos fatos. |
| `historico` | Até 3 interações anteriores, com pedido de até 160 e texto de até 240 caracteres. |
| `origem`, `pedido` | `texto` ou `botao`, e o pedido registrado. É dado de quem joga, não instrução. |
| `inicio` | Relógio público, PV e moedas da protagonista antes da ação. |
| `cenas[].lugar` | Nome do lugar. |
| `cenas[].inicio` | Descrição (só na cena de origem), `presentes` (nome e papel) e `adversarios` (nome, derrotado, distância). |
| `cenas[].fatos` | Fatos executados nessa cena, em ordem. |
| `cenas[].fim` | Descrição (só na cena final) e `adversarios` no último momento com combate na cena. |
| `fim` | Relógio, PV e moedas depois da ação, teste `pendente` e `proposta` comercial sem débito. |
| `etapas`, `resultado`, `referencia` | Etapas executadas, resultado de jogo e resposta determinística, que é a referência. |

A presença de NPCs não muda dentro de uma cena: eventos que a mudariam não são representáveis. Etapas não
executadas ficam só na referência.

Cada fato traz a etapa e um tipo: `deslocamento` (de, para), `descoberta` (nome do lugar), `combate` (ordem),
`aproximacao` (ator, alvo, pés), `ataque` (ator, alvo, face, acerto ou erro, dano, derrotado),
`turnoEncerrado`, `vitoria`, `derrota` (quem resgata), `pv`, `recurso`, `moedas` (variação e saldo),
`item`, `hospedagem`, `tempo`, `missao` (nome e fase), `entrada` (autorizada) e `teste` (pendente;
resolvido com face, bônus, total e sucesso; ou cancelado).

Exemplo (suborno no portão, depois de falar com Nara):

```json
{"versao":"narrador-06p","protagonista":"Lia",
 "historico":[{"pedido":"Falar com Nara","texto":"Nara — “Alto, viajante. Por que eu deveria deixar você entrar?”"}],
 "origem":"botao","pedido":"Oferecer suborno",
 "inicio":{"relogio":{"dia":1,"minuto":480},"pv":{"atuais":12,"maximo":12},"moedas":8},
 "cenas":[{"lugar":"Portão exterior",
  "inicio":{"descricao":"Nara guarda a passagem. Um sino toca a cada uivo além da muralha.",
   "presentes":[{"nome":"Nara","papel":"guarda"}],"adversarios":[]},
  "fatos":[{"etapa":1,"tipo":"moedas","delta":-2,"saldo":6},{"etapa":1,"tipo":"entrada","autorizada":true}],
  "fim":{"descricao":"Nara guarda a passagem. Um sino toca a cada uivo além da muralha.","adversarios":[]}}],
 "fim":{"relogio":{"dia":1,"minuto":480},"pv":{"atuais":12,"maximo":12},"moedas":6,"pendente":null,"proposta":null},
 "etapas":[{"etapa":1,"acao":"subornar","resultado":"sucesso"}],"resultado":"sucesso",
 "referencia":"Nara guarda as moedas e libera sua entrada."}
```

Saída: `{ texto, origem, motivo, chamadas }`. Com narração válida, `origem` é `narrador`. Este é um exemplo
redigido à mão, pois o Mock não gera prosa: “Duas moedas trocam de mão. Nara as faz sumir no cinto, sem
pressa, e dá um passo para o lado. O portão está aberto para você.”

## Atribuição e privacidade

- O ator de aproximação e ataque é quem tem o turno no estado anterior ao evento. Cada golpe casa a rolagem
  `ataque.<ator>` com o gasto da ação; o dano vem de `danoInimigo` ou da perda de PV de Lia. O alvo de um erro
  de Lia vem do botão de ataque (comando confirmado, conferido no estado do golpe e contra o dano) ou do único
  adversário vivo. Pelo texto, com dois vivos, fica nulo: o registro não guarda o comando resolvido, e a
  instrução proíbe deduzir um campo nulo, salvo o que a referência oficial disser explicitamente.
- A protagonista executa as ações dos fatos. Outras pessoas só agem na cena em que estão presentes ou entre os
  adversários. Quem um fato introduz, como Rui no resgate da derrota (definição autoral aplicada ao fato
  confirmado), participa só desse fato e não presenciou o combate. Falas existem só na referência.
- Allowlist. Entram nomes, papéis, distâncias, faces públicas, a soma do teste já mostrada e os saldos de Lia.
  Não entram CD, semente, contador, flags, direitos crus, PV, CA e bônus dos lobos, missões não reveladas,
  IDs internos nem o diário.
- A descrição acompanha só as cenas que a interface mostra: a de origem, antes da ação, e a final, depois dela.
  Cenas intermediárias ficam sem descrição. Por isso o texto autoral da toca, que a interface nunca exibe,
  não vaza na entrada em combate. Uma descoberta revela apenas o nome do lugar.
- Evento fora da allowlist, flag privada, rolagem sem par ou contagem inconsistente tornam a confirmação
  não representável. Nesse caso o narrador não é chamado.

## Limites e reserva

- Contexto de até 6.000 caracteres, saída de até 400 tokens e 1.200 caracteres. Uma rota (`narrador`, separada
  de `interprete`), uma tentativa, sem retries, e tempo limite de 20 s por padrão.
- O histórico é cortado. Referência e fatos nunca são cortados: se não couberem, a reserva é usada.
- Reserva: `texto` é a resposta determinística e `origem` é `deterministico`. `motivo` em minúsculas vem da
  projeção (`sem_interacao`, `etapas_inconsistentes`, `evento_desconhecido` etc.). Em maiúsculas é erro
  técnico do gateway (`CONTEXTO`, `TIMEOUT`, `INVALID`, `PROVIDER`). O resultado de jogo não muda.
- A prosa é tratada só como texto. Não há leitura de comandos, eventos ou números, nem validador semântico.
  A instrução pede fidelidade aos fatos, mas o prompt sozinho não garante ausência de contradições.

## Correções da revisão do PR 2

| Achado | Correção | Regressão |
|---|---|---|
| 06.P-01 presença | A instrução inclui a protagonista e limita quem um fato introduz a esse fato. Campo `protagonista`. | Derrota: Rui só no resgate e no pátio; instrução conferida |
| 06.P-02 alvo do erro | O alvo do botão é usado quando confere com o estado do golpe e com o dano; texto segue nulo | Erro por botão e por texto; alvo trocado ou derrotado é inconsistente |
| 06.P-03 tempo | `inicio` e `fim` por cena e na ação, com relógio, PV e moedas | Entrada com aproximação, vitória, derrota e descanso |

As regressões falham em `8bee6a3` e passam na correção.

## O que foi reutilizado e o que fica para 06

Foram reutilizados `eventos.aplicar`, `acoes.descricao`, `estado.presentes`, `referencias.nomeOferta`,
`integridade.congelar`, o AI Gateway (`Registry`, `gateway`, `valid`) e o MockProvider. Nenhuma dependência,
provedor ou serviço novo.

A integração 06 precisará garantir:

1. Chamar o narrador depois que a confirmação for gravada, fora da exclusão da campanha, com `anterior.estado`,
   o registro e o chat visível antes dele. O resultado determinístico aparece primeiro e não espera a narração.
2. Persistir a narração por ID de operação, fora do estado mecânico, e devolver a mesma narração na repetição.
   Nunca regenerar ao recarregar.
3. No Desfazer, ocultar a narração junto com a interação revertida e as ocultas.
4. Para rotas reais, usar reserva de orçamento e cobrança como o intérprete, com autorização própria.
5. Para registros antigos, sem `interacao` ou sem snapshot no histórico de 30, usar a resposta determinística.
6. Usar o nome da protagonista da ficha.

Ficam fora: Director, mundo autônomo, relações, criação de personagens, cânone próprio e um modelo de
conhecimento individual de NPCs. Hoje só a presença na cena limita quem fala. Fidelidade e qualidade
linguística com modelo real não foram medidas e exigem autorização separada.
