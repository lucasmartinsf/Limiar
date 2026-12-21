# Estado compartilhado

Visão curta atual, mantida por Cronos (Claude, orquestrador). Histórico até 20/12/2026 em
[ARQUIVO-STATUS-2026-12.md](ARQUIVO-STATUS-2026-12.md) e no Git. Confira o HEAD remoto antes de confiar neste resumo.

## Base

- Master `679ab22` (ALPHA.FIX.01, PR #41). Área ativa: `limiar-nucleo/`. Legado preservado.
- Intérprete do Alpha: GPT-6 Luna principal, GPT-5.1 alternativo manual. Modo fluido desabilitado até validar as
  proteções contra execução de intenções incorretas.
- Primeiro playtest real em 20/12: 40 chamadas ao Luna, US$ 0,0026, sem falha operacional. Experiência ainda
  insatisfatória. Ordem de trabalho em [ROADMAP](ROADMAP.md).

## Frentes

| Frente | Dono | Estado |
|---|---|---|
| COORD.01 — transição de governança ([PR #43](https://github.com/lucasmartinsf/Limiar/pull/43), incorpora o PR #42) | Cronos | Revisado pela Têmis, ajustes aplicados. Aguarda merge |
| A1 — destino e NPC ("Vou até Bram") | Prometeu (Claude), revisão Têmis | Entregue no [PR #44](https://github.com/lucasmartinsf/Limiar/pull/44). Aguarda revisão. [Tarefa](tasks/ALPHA.A1.md) |
| A2 a A5 do Bloco A | a definir por Cronos | Aguardam A1 |
| [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md) — referências do avaliador QA.02.2 | Codex | **SUSPENSA** em 21/12. Sem entrega local ou remota. Não retomar sem decisão de Lucas |

## Pendências de Lucas

- Merge do PR #43 e, depois, fechamento do PR #42 como incorporado. O PR #40 foi encerrado sem merge.
- Confirmar se as diretrizes de design de [VISAO](VISAO.md) (segunda pessoa, treino com retornos decrescentes,
  amizade e romance) são só referência ou devem valer como regra.
- Issues #36 e #37 seguem abertas embora a homologação esteja registrada no PR #38.

Atualize este arquivo quando tarefa, dono ou checkpoint mudar. No máximo 40 linhas.
