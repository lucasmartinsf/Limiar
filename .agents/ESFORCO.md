# Esforço por entrega

Meta: cerca de 80% do esforço estimado no Claude e 20% no Codex. Pontos: 1 verificação localizada, 2 alteração
pequena, 3 mudança com testes em um fluxo, 5 investigação ou mudança entre camadas. Pontos não são tokens nem custo.
Uma linha por entrega encerrada, escrita por Cronos. A cada 10 entregas, Cronos calcula o percentual
(pontos finais Claude ÷ total). Entre 75% e 85%, mantém. Fora da faixa, ajusta a próxima tarefa elegível,
sem criar trabalho nem dispensar revisão crítica.

| ID | Data | Plataforma/perfil | Previsto | Final | Evidência |
|---|---|---|---:|---:|---|
| EQUIPE.01 | 2026-12-20 | Codex | — | 3 | PR #42, commit `0b5977c` (estimativa posterior de Cronos) |
| COORD.01 | 2026-12-21 | Claude/Cronos | 5 | 5 | PR #43 |
| Revisão COORD.01 | 2026-12-21 | Claude/Têmis | 2 | 2 | parecer no PR #43 |
| ALPHA.A1 | 2026-12-21 | Claude/Prometeu | 3 | 3 | PR #44 |
| Revisão A1 | 2026-12-21 | Claude/Têmis | 2 | 2 | parecer no PR #44 |
| COORD-007 | 2026-12-21 | Claude/Cronos | 2 | 3 | PRs #45 e #47 (duas rodadas de ajuste) |
| Revisões COORD-007 | 2026-12-21 | Claude/Têmis | 2 | 3 | pareceres nos PRs #45 e #47 |
| ALPHA.A2 | 2026-12-21 | Claude/Prometeu | 3 | 5 | PR #46 (servidor, Alpha e HTTP) |
| Revisão A2 | 2026-12-21 | Claude/Têmis | 2 | 2 | pareceres no PR #46 |
| Spec A3 | 2026-12-21 | Claude/Cronos | 2 | 3 | PR #48 (uma rodada de ajuste) |
| ALPHA.A3 | 2026-12-21 | Claude/Prometeu | 3 | 5 | PR #49 (servidor, Alpha e interface) |
| Revisões A3 | 2026-12-21 | Claude/Têmis | 2 | 3 | pareceres nos PRs #48 e #49 |
| Spec A4 | 2026-12-21 | Claude/Cronos | 2 | 3 | PR #50 (uma rodada de ajuste) |
| ALPHA.A4 | 2026-12-21 | Claude/Prometeu | 3 | 3 | PR #51 |
| Revisões A4 | 2026-12-21 | Claude/Têmis | 2 | 3 | pareceres nos PRs #50 e #51 |
| Spec A5 e pedido da auditoria | 2026-12-21 | Claude/Cronos | 2 | 3 | PRs #52 e #54 |
| ALPHA.A5 | 2026-12-21 | Claude/Prometeu | 3 | 3 | PR #53 (só testes) |
| Revisões A5 | 2026-12-21 | Claude/Têmis | 2 | 3 | pareceres nos PRs #52, #53 e #54 |
| Auditoria interina do Bloco A | 2026-12-23 | Claude/Atena interina | 5 | 5 | [parecer no PR #53](https://github.com/lucasmartinsf/Limiar/pull/53#issuecomment-7976019836), COORD-008 |
| Spec A6 e registro da auditoria | 2026-12-23 | Claude/Cronos | 2 | 3 | PRs #56 e #57 |
| ALPHA.A6 | 2026-12-23 | Claude/Prometeu | 3 | 3 | PR #58 |
| Revisões A6 | 2026-12-23 | Claude/Têmis | 2 | 3 | pareceres nos PRs #56, #57 e #58 |
| Spec A7 e preparação do playtest | 2026-12-23 | Claude/Cronos | 2 | 3 | PR #59 |
| Ficha do 2º playtest | 2026-12-23 | Claude/Mnemosine | 2 | 2 | PR #60 |
| ALPHA.A7 | 2026-12-23 | Claude/Prometeu | 3 | 3 | PR #61 |
| Revisões A7 e ensaio geral | 2026-12-23 | Claude/Têmis | 3 | 5 | pareceres nos PRs #59, #60 e #61 |
| ALPHA.A8 | 2026-12-23 | Claude/Cronos | — | 2 | PR #63 (só falas; estimativa posterior) |
| COORD-009 e ficha separada | 2026-12-23 | Claude/Cronos | — | 3 | PRs #64 e #65 (estimativa posterior) |
| Revisões A8, COORD-009 e ficha | 2026-12-23 | Claude/Têmis | — | 3 | pareceres nos PRs #63, #64 e #65 (estimativa posterior) |
| Estudos de interface, mundo e regras, D&D | 2026-12-23 | Claude/Teia, Mnemosine, Prometeu | — | 15 | três documentos entregues a Lucas, sem código (estimativa posterior, 5 cada) |
| Auditoria geral e revisão do roadmap | 2026-12-24 | Claude/Cronos | — | 5 | PR #66 |
| Análise do 2º playtest | 2026-12-24 | Claude/Cronos | — | 3 | análise privada, contagens no ROADMAP (estimativa posterior) |

Apuração em 21/12 (10 primeiras entregas, até Spec A3): Claude 28 de 31 pontos, cerca de 90%, acima da faixa.
Próxima tarefa elegível ao Codex: a auditoria de Atena do Bloco A, já prevista. Sem trabalho criado para ajustar.
Na semana de 21 a 27/12 (COORD-008), tarefas do Codex contam como Claude; a meta volta a valer a partir de 28/12.

Apuração em 24/12, sem o Typhon: 115 pontos, 112 no Claude (97%), efeito da COORD-008 e do limite do Codex. Implementar
A1 a A8 somou 27; especificar, revisar, auditar e estudar somou o resto. Correção: o [ROADMAP](ROADMAP.md) limita
estudos e especificações, e a revisão de B3 vai para a Atena.
