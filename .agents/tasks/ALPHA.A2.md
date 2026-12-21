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

1. Uma resposta de esclarecimento que propõe exatamente uma etapa vira pendência: a pergunta de sim ou não sobre um
   único alvo ("Você quer ir para X?") e uma única etapa "Não executado". Perguntas com várias opções não viram
   pendência.
2. "Sim", outra frase da lista fechada de aceites ou `confirmar` executa só a etapa pendente, passando pela revisão
   do Alpha como qualquer ação. Um aceite que acompanha outro pedido não executa nada sozinho.
3. A pendência segue o vínculo da R3A-002: o ID é o da operação que fez a pergunta e ela vale só enquanto essa
   operação for o último registro do diário. Qualquer outra ação, recarga com outro registro ou Desfazer a expira.
4. A pendência nunca autoriza cobrança. Uma etapa comercial continua gerando a proposta comercial que exige o
   aceite próprio (R3A-001). Sem dupla cobrança e sem consumo de item sem citação.
5. Etapas que ainda não podem acontecer (por exemplo, descansar sem diária) não viram pendência.
6. Regressões que falham em `6d1ff04`, inclusive a sequência quarto → "Sim" → descansar e uma contraprova em que
   "Sim" após outra ação não executa nada. Núcleo, demonstração, ciclo e legado verdes. Fluxo conferido no Alpha
   com mock, com captura do cartão de revisão.

## Fora do escopo

Reconhecer "meu quarto" como parte da estalagem (fica para A3 ou para depois do segundo playtest) e qualquer
mudança no contrato R3 para pedidos compostos, adiada para depois do segundo playtest.
