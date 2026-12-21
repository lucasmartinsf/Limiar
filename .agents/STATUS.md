# Estado compartilhado

Visão curta atual, mantida por Cronos (Claude, orquestrador). Histórico até 20/12/2026 em
[ARQUIVO-STATUS-2026-12.md](ARQUIVO-STATUS-2026-12.md) e no Git. Confira o HEAD remoto antes de confiar neste resumo.

## Base

- Master `5fe0edd` (A1 no PR #44, A2 no PR #46, A3 nos PRs #48 e #49, A4 nos PRs #50 e #51, A5 nos PRs #52 e #53, COORD-007 nos PRs #45 e #47). Área ativa: `limiar-nucleo/`. Legado preservado.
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
| Auditoria do Bloco A | Atena (Codex), aberta por Lucas | Pedido pronto em [tasks/ALPHA.AUDITORIA.md](tasks/ALPHA.AUDITORIA.md), alvo `5fe0edd` |
| Para depois do 2º playtest | Cronos decide com evidência | Pedido composto com uma revisão só e Desfazer composto num clique (hoje dois); dependem do contrato R3 e do formato do save |
| Pendências menores | a atribuir | Rótulo próprio no cartão do "Sim" (PR #46); `parar` fora de `disco.exclusivo` retém a reserva se coincidir com resposta direta (PR #49); observar no 2º playtest o cartão de uso sem o item e o ícone do botão da cerveja (PR #51) |
| [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md) — referências do avaliador QA.02.2 | Codex | **SUSPENSA** em 21/12. Sem entrega local ou remota. Não retomar sem decisão de Lucas |

## Pendências de Lucas

- Abrir a sessão do Codex (Atena) para a auditoria do Bloco A com o pedido de [tasks/ALPHA.AUDITORIA.md](tasks/ALPHA.AUDITORIA.md).

- Issues #36 e #37 seguem abertas embora a homologação esteja registrada no PR #38.

Atualize este arquivo quando tarefa, dono ou checkpoint mudar. No máximo 40 linhas.
