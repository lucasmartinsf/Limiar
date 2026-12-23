# Estado compartilhado

Visão curta atual, mantida por Cronos (Claude, orquestrador). Histórico até 20/12/2026 em
[ARQUIVO-STATUS-2026-12.md](ARQUIVO-STATUS-2026-12.md) e no Git. Confira o HEAD remoto antes de confiar neste resumo.

## Base

- Master `064c623` (A1 no PR #44, A2 no PR #46, A3 nos PRs #48 e #49, A4 nos PRs #50 e #51, A5 nos PRs #52 e #53, COORD-007 nos PRs #45 e #47). Área ativa: `limiar-nucleo/`. Legado preservado.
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
| A6 — saída com despedida e "Sim" sem pergunta (P2-1 e P2-2) | Prometeu, revisão Têmis | Especificação, aprovada por Lucas em 23/12 para antes do playtest. [Tarefa](tasks/ALPHA.A6.md) |
| 2º playtest | Lucas joga, Cronos analisa | 27/12/2026, teto US$ 1,00, GPT-6 Luna (Lucas, 23/12). Vale só para essa sessão |
| Atena confere depois (a partir de 28/12) | Atena (Codex), aberta por Lucas | `direta`, `parar` e CAS em `sessoes.js`/`disco.js`; escolha recusar × cartão em `procurar` (A1); `semEfeito` em `revisao.js` |
| Para depois do 2º playtest | Cronos decide com evidência | Pedido composto com uma revisão só e Desfazer composto num clique (hoje dois); dependem do contrato R3 e do formato do save |
| Pendências menores | a atribuir | Rótulo próprio no cartão do "Sim" (PR #46); `parar` fora de `disco.exclusivo` retém a reserva se coincidir com resposta direta (PR #49); observar no 2º playtest o cartão de uso sem o item e o ícone do botão da cerveja (PR #51); adiados da auditoria interina: P3-1 a P3-5 (`parar` × resposta direta, trava e CAS sem teste isolado, plural de item, nome de pessoa desconhecida, pergunta sem resposta com chamadas bloqueadas) |
| [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md) — referências do avaliador QA.02.2 | Codex | **SUSPENSA** em 21/12. Sem entrega local ou remota. Não retomar sem decisão de Lucas |

## Pendências de Lucas

- Jogar o 2º playtest em 27/12 com o roteiro entregue por Cronos e devolver o resumo da sessão.
- A partir de 28/12, quando houver uso do Codex: abrir a Atena para conferir os três pontos acima.

- Issues #36 e #37 seguem abertas embora a homologação esteja registrada no PR #38.

Atualize este arquivo quando tarefa, dono ou checkpoint mudar. No máximo 40 linhas.
