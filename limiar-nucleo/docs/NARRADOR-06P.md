# 06.P · Preparação isolada do narrador

Base `2a08e27` (R2 integrada em `46f9e68`). Componente offline, testado só com MockProvider. Não está ligado
ao HTTP, às campanhas persistidas nem à interface. Fluxo por texto e botões, saves, orçamento, contratos do
intérprete e avaliação R2 continuam iguais.

| Arquivo | Papel |
|---|---|
| `nucleo/narrativa.js` | `projetarNarrativa(aventura, confirmacao)`: função pura que monta o contexto `narrador-06p`. |
| `servidor/narrador.js` | `criarNarrador(opcoes)` devolve `narrar(aventura, confirmacao)`, com AI Gateway e MockProvider. |
| `testes/narrador.test.js` | Onze testes da seção 4 da tarefa, com estados sintéticos e eventos reais do motor. |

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

| Campo | Conteúdo |
|---|---|
| `origem`, `pedido` | `texto` ou `botao`, e o pedido registrado. É dado de quem joga, não instrução. |
| `resultado`, `referencia` | Resultado de jogo e resposta determinística, que continua sendo a referência. |
| `etapas` | Número, ação e resultado de cada etapa executada. Etapas não executadas ficam só na referência. |
| `cenas` | Lugar, descrição visível, `presentes` (nome e papel), `adversarios` (nome, derrotado, distância) e `fatos`. |
| `proposta` | Termos comerciais aguardando confirmação (oferta, quantidade e total). Nada foi cobrado. |
| `pendente` | Teste pendente depois da ação, sem resultado. |
| `lia` | PV e moedas depois da ação. |
| `historico` | Até 3 interações anteriores, com pedido de até 160 e texto de até 240 caracteres. |

Cada fato traz a etapa e um tipo: `deslocamento` (de, para), `descoberta` (nome do lugar), `combate` (ordem),
`aproximacao` (ator, alvo, pés), `ataque` (ator, alvo, face, acerto ou erro, dano, derrotado),
`turnoEncerrado`, `vitoria`, `derrota` (quem resgata), `pv`, `recurso`, `moedas` (variação e saldo),
`item`, `hospedagem`, `tempo`, `missao` (nome e fase), `entrada` (autorizada) e `teste` (pendente;
resolvido com face, bônus, total e sucesso; ou cancelado).

Exemplo (suborno no portão, depois de falar com Nara):

```json
{"versao":"narrador-06p","origem":"botao","pedido":"Oferecer suborno","resultado":"sucesso",
 "referencia":"Nara guarda as moedas e libera sua entrada.",
 "etapas":[{"etapa":1,"acao":"subornar","resultado":"sucesso"}],
 "cenas":[{"lugar":"Portão exterior","descricao":"Nara guarda a passagem. Um sino toca a cada uivo além da muralha.",
  "presentes":[{"nome":"Nara","papel":"guarda"}],"adversarios":[],
  "fatos":[{"etapa":1,"tipo":"moedas","delta":-2,"saldo":6},{"etapa":1,"tipo":"entrada","autorizada":true}]}],
 "proposta":null,"pendente":null,"lia":{"pv":{"atuais":12,"maximo":12},"moedas":6},
 "historico":[{"pedido":"Falar com Nara","texto":"Nara — “Alto, viajante. Por que eu deveria deixar você entrar?”"}]}
```

Saída: `{ texto, origem, motivo, chamadas }`. Com narração válida, `origem` é `narrador`. Este é um exemplo
redigido à mão, pois o Mock não gera prosa: “Duas moedas trocam de mão. Nara as faz sumir no cinto, sem
pressa, e dá um passo para o lado. O portão está aberto para você.”

## Atribuição e privacidade

- O ator de aproximação e ataque é quem tem o turno no estado anterior ao evento. Cada golpe casa a rolagem
  `ataque.<ator>` com o gasto da ação; o dano vem de `danoInimigo` ou da perda de PV de Lia. O alvo de um erro
  de Lia só é dado quando há um único adversário vivo. Com dois, fica nulo.
- Quem resgata Lia vem da definição autoral da derrota, aplicada ao fato confirmado. Ninguém fora de
  `presentes` é posto em cena. Falas existem só na referência.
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
