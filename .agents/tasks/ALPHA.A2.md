# ALPHA.A2 — "Sim" responde à pergunta que o jogo acabou de fazer

Bloco A, segunda frente. Dono: Prometeu (Claude), em conversa própria. Revisão: Têmis. Auditoria do bloco: Atena.
Base: master `6d1ff04`. Offline, mock, US$ 0. Modo fluido desabilitado. Sem mudar o contrato R3 nem o intérprete.

## Problema

No primeiro playtest, na estalagem com diária paga, a sequência foi esta (diário 44 a 46 de 55):
"Vou até o meu quarto para descansar" → esclarecimento; "Sim" → esclarecimento; "Descansar" → sucesso.
A pessoa precisou reformular uma intenção que o jogo já tinha entendido.

## Reprodução sintética (master `6d1ff04`, cenário público da estalagem)

| Pedido e leitura R3 | Resposta do motor |
|---|---|
| "Vou até o meu quarto para descansar": `mover quarto` + `descansar` | "Não reconheci esse lugar. Saídas visíveis: Pátio da fortaleza. Não executado: descansar." |
| `esclarecer` com alvo `patio` | "Você quer ir para Pátio da fortaleza?" |
| "Sim" depois de qualquer um dos dois | `esclarecer` vira "Qual ação, item ou destino você tem em mente? …"; `interagir` vira "Você se manifesta." |

Causa: o jogo faz perguntas de sim ou não, mas não guarda o que perguntou. `confirmavel` e `aceiteTextual` só
existem para a proposta comercial (NUCLEO-R3A-001 e 002). Um "Sim" não tem a que responder.

## Critérios de aceite

1. Só existe pendência quando o texto exibido termina com uma pergunta de sim ou não que cita uma única etapa, como
   "Você quer ir para X?" ou "Quer descansar aqui?". A etapa pendente é exatamente a citada. Quando sobra uma única
   etapa possível depois de um "Não executado", o motor acrescenta essa pergunta. Perguntas com várias opções e
   respostas sem pergunta não criam pendência.
2. O aceite entra antes do intérprete, por `aceiteTextual` (`nucleo/jogada.js`), como já ocorre em
   `servidor/alpha/sessoes.js` e `servidor/http.js`: sem consulta ao modelo e sem mudar o R3. "Sim" ou outra frase
   da lista fechada executa só a etapa pendente, passando pela revisão do Alpha. Se houver botão, descreva-o no PR.
3. A pendência segue o vínculo da R3A-002: fica na `interacao` do registro que fez a pergunta, derivada como
   `propostaAberta` (`servidor/campanhas.js`), e vale só enquanto esse registro for o último do diário. Qualquer outra
   ação, "Não", uma frase qualquer ou Desfazer (que grava registro novo) a expira. Saves antigos ficam sem pendência.
   Use um nome diferente de `pendente`, que no Alpha já designa o cartão de revisão.
4. A pendência nunca autoriza cobrança. A proposta comercial aberta tem precedência, e um registro nunca guarda as
   duas ao mesmo tempo. Uma etapa comercial continua gerando a proposta que exige o aceite próprio (R3A-001).
5. Etapas que ainda não podem acontecer não viram pendência. Contraprova: na cena 3 de `avaliacao/cenarios.js`,
   "Descansar" responde "Você precisa de uma diária e da presença de Bram na estalagem." e não pergunta nada.
6. Regressões que falham em `6d1ff04`: estado sintético com diária paga e Bram presente para quarto → pergunta →
   "Sim" → descansar; "Não" e uma frase qualquer depois da pergunta, sem execução e com a pendência expirada; "Sim"
   depois de outra ação, sem efeito. Núcleo, demonstração, ciclo e legado verdes.
7. Fluxo no Alpha com mock e capturas da pergunta e do cartão de revisão. (A exigência de validação da Teia caiu
   com o esclarecimento da COORD-007 em 21/12.)

## Fora do escopo

Reconhecer "meu quarto" como parte da estalagem (fica para A3 ou para depois do segundo playtest) e qualquer
mudança no contrato R3 para pedidos compostos, adiada para depois do segundo playtest.
