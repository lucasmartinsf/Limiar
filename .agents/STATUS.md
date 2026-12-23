# Estado compartilhado

Visão curta atual, mantida por Cronos (Claude, orquestrador). Histórico até 20/12/2026 em
[ARQUIVO-STATUS-2026-12.md](ARQUIVO-STATUS-2026-12.md) e no Git. Confira o HEAD remoto antes de confiar neste resumo.

## Base

- Código congelado para o 2º playtest no merge da A8 (Bloco A completo, de A1 a A7, mais as falas da A8). Área ativa: `limiar-nucleo/`. Legado preservado.
- Intérprete do Alpha: GPT-6 Luna principal, GPT-5.1 alternativo manual. Modo fluido desabilitado até validar as
  proteções contra execução de intenções incorretas.
- Primeiro playtest real em 20/12: 40 chamadas ao Luna, US$ 0,0026, sem falha operacional. Experiência ainda
  insatisfatória. Ordem de trabalho em [ROADMAP](ROADMAP.md).

## Frentes

| Frente | Dono | Estado |
|---|---|---|
| A1 — destino e NPC ("Vou até Bram") | Prometeu, revisão Têmis | Integrada no [PR #44](https://github.com/lucasmartinsf/Limiar/pull/44) |
| A2 — pendência de esclarecimento | Prometeu, revisão Têmis | Integrada no [PR #46](https://github.com/lucasmartinsf/Limiar/pull/46) |
| A3 — confirmação seletiva | Prometeu, revisão Têmis | Integrada no [PR #49](https://github.com/lucasmartinsf/Limiar/pull/49) |
| A4 — consumíveis (beber a cerveja) | Prometeu, revisão Têmis | Integrada no [PR #51](https://github.com/lucasmartinsf/Limiar/pull/51) |
| A5 — regressões do diário | Prometeu, revisão Têmis | Integrada no [PR #53](https://github.com/lucasmartinsf/Limiar/pull/53): 12 guardas, nenhuma correção necessária |
| Auditoria do Bloco A | Claude como Atena interina ([COORD-008](DECISIONS.md)) | [Parecer interino](https://github.com/lucasmartinsf/Limiar/pull/53#issuecomment-7976019836) em `5fe0edd`: sem P0/P1, nada bloqueia o 2º playtest. Não é validação independente do Codex |
| A6 — saída com despedida e "Sim" sem pergunta | Prometeu, revisão Têmis | Integrada no [PR #58](https://github.com/lucasmartinsf/Limiar/pull/58) |
| A7 — guardar a leitura do intérprete na sessão local | Prometeu, revisão Têmis | Integrada no [PR #61](https://github.com/lucasmartinsf/Limiar/pull/61) |
| [A8](tasks/ALPHA.A8.md) — falas depois da vitória | Cronos, revisão Têmis | Única exceção ao congelamento, escolhida por Lucas em 23/12. Só textos; regras, contrato R3 e aventura iguais |
| Ficha e ensaio do 2º playtest | Mnemosine; Têmis | [Ficha](tasks/PLAYTEST.02-FICHA.md) no PR #60. [Ensaio](https://github.com/lucasmartinsf/Limiar/pull/61#issuecomment-7992073864) em `4826b7a`: sem P0/P1; o P2 foi resolvido no roteiro |
| 2º playtest | Lucas joga, Cronos analisa | 27/12/2026, teto US$ 1,00, GPT-6 Luna (Lucas, 23/12). Vale só para essa sessão |
| Atena confere depois (a partir de 28/12) | Atena (Codex), aberta por Lucas | `direta`, `parar` e CAS em `sessoes.js`/`disco.js`; escolha recusar × cartão em `procurar` (A1 e A6); `semEfeito` em `revisao.js` |
| Para depois do 2º playtest | Cronos decide com evidência | Pedido composto com uma revisão só e Desfazer composto num clique (hoje dois); dependem do contrato R3 e do formato do save |
| Pendências menores | a atribuir | Rótulo próprio no cartão do "Sim" (PR #46); `parar` fora de `disco.exclusivo` retém a reserva se coincidir com resposta direta (PR #49); observar no 2º playtest o cartão de uso sem o item e o ícone do botão da cerveja (PR #51); adiados da auditoria interina: P3-1 a P3-5 (`parar` × resposta direta, trava e CAS sem teste isolado, plural de item, nome de pessoa desconhecida, pergunta sem resposta com chamadas bloqueadas); do ensaio: cartão de condição em combate mostra ataque e recusa juntos, e segundo “Iniciar sessão” com a mesma ordem dá mensagem enganosa |
| [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md) — referências do avaliador QA.02.2 | Codex | **SUSPENSA** em 21/12. Sem entrega local ou remota. Não retomar sem decisão de Lucas |

## Pendências de Lucas

- Jogar o 2º playtest em 27/12 com o roteiro entregue por Cronos e devolver o resumo da sessão.
- A partir de 28/12, quando houver uso do Codex: abrir a Atena para conferir os três pontos acima.
- Issues #36 e #37 seguem abertas embora a homologação esteja registrada no PR #38.

Atualize este arquivo quando tarefa, dono ou checkpoint mudar. No máximo 40 linhas.
