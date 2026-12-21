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
| COORD.01 — transição de governança (este PR, incorpora o PR #42) | Cronos | Aguarda revisão e merge de Lucas |
| A1 — destino e NPC ("Vou até Bram") | Prometeu (Claude), revisão Têmis | Próxima. Evidência em [tasks/ALPHA.A1.md](tasks/ALPHA.A1.md) |
| A2 a A5 do Bloco A | a definir por Cronos | Aguardam A1 |
| [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md) — referências do avaliador QA.02.2 | Codex | **SUSPENSA** em 21/12. Sem entrega local ou remota. Não retomar sem decisão de Lucas |

## Pendências de Lucas

- Merge do PR de coordenação. O PR #40 foi encerrado sem merge; o fato útil dele está no HANDOFF arquivado.
- Issues #36 e #37 seguem abertas embora a homologação esteja registrada no PR #38.

Atualize este arquivo quando tarefa, dono ou checkpoint mudar. No máximo 40 linhas.
