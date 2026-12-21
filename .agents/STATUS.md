# Estado compartilhado

Visão curta atual, mantida por Cronos (Claude, orquestrador). Histórico até 20/12/2026 em
[ARQUIVO-STATUS-2026-12.md](ARQUIVO-STATUS-2026-12.md) e no Git. Confira o HEAD remoto antes de confiar neste resumo.

## Base

- Master `3a67f97` (A1 no PR #44, A2 no PR #46, COORD-007 nos PRs #45 e #47). Área ativa: `limiar-nucleo/`. Legado preservado.
- Intérprete do Alpha: GPT-6 Luna principal, GPT-5.1 alternativo manual. Modo fluido desabilitado até validar as
  proteções contra execução de intenções incorretas.
- Primeiro playtest real em 20/12: 40 chamadas ao Luna, US$ 0,0026, sem falha operacional. Experiência ainda
  insatisfatória. Ordem de trabalho em [ROADMAP](ROADMAP.md).

## Frentes

| Frente | Dono | Estado |
|---|---|---|
| A1 — destino e NPC ("Vou até Bram") | Prometeu, revisão Têmis | Integrada no [PR #44](https://github.com/lucasmartinsf/Limiar/pull/44) |
| A2 — pendência de esclarecimento | Prometeu, revisão Têmis | Integrada no [PR #46](https://github.com/lucasmartinsf/Limiar/pull/46) |
| A3 — confirmação seletiva | Prometeu, revisão Têmis | Em andamento. [Tarefa](tasks/ALPHA.A3.md) |
| A4 e A5 do Bloco A | a atribuir por Cronos | Aguardam A3 |
| Pendência menor da A2 | a atribuir | Rótulo próprio no cartão de revisão do "Sim" (sugestão da Têmis no PR #46) |
| [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md) — referências do avaliador QA.02.2 | Codex | **SUSPENSA** em 21/12. Sem entrega local ou remota. Não retomar sem decisão de Lucas |

## Pendências de Lucas

- Abrir a sessão do Codex (Atena) para a auditoria única do Bloco A, quando Cronos entregar o pedido.

- Issues #36 e #37 seguem abertas embora a homologação esteja registrada no PR #38.

Atualize este arquivo quando tarefa, dono ou checkpoint mudar. No máximo 40 linhas.
