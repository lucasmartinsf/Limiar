# Estado compartilhado

Visão curta atual, mantida por Cronos (Claude, orquestrador). Histórico até 20/12/2026 em
[ARQUIVO-STATUS-2026-12.md](ARQUIVO-STATUS-2026-12.md) e no Git. Confira o HEAD remoto antes de confiar neste resumo.

## Base

- Bloco A completo (A1 a A8, merge `58617f5`); depois dele só entrou documentação, até `a8af193`. O congelamento acabou
  com o 2º playtest, em 24/12. Área ativa: `limiar-nucleo/`. Legado preservado.
- Intérprete do Alpha: GPT-6 Luna principal, GPT-5.1 alternativo manual. Modo fluido desabilitado até validar as
  proteções contra execução de intenções incorretas.
- Playtests reais: 20/12 (40 chamadas, US$ 0,0026) e 24/12 (36, US$ 0,0023), sem falha operacional. No segundo, nenhum erro
  grave e 11 médios; no combate, 0 de 6 pedidos escritos atendidos. Ordem de trabalho em [ROADMAP](ROADMAP.md).

## Frentes

| Frente | Dono | Estado |
|---|---|---|
| Bloco A, de A1 a A7 | Prometeu, revisão Têmis | Integradas nos PRs [#44](https://github.com/lucasmartinsf/Limiar/pull/44), [#46](https://github.com/lucasmartinsf/Limiar/pull/46), [#49](https://github.com/lucasmartinsf/Limiar/pull/49), [#51](https://github.com/lucasmartinsf/Limiar/pull/51), [#53](https://github.com/lucasmartinsf/Limiar/pull/53), [#58](https://github.com/lucasmartinsf/Limiar/pull/58), [#61](https://github.com/lucasmartinsf/Limiar/pull/61). Escopo de cada uma em [tasks/](tasks/) |
| Auditoria do Bloco A | Claude como Atena interina ([COORD-008](DECISIONS.md)) | [Parecer interino](https://github.com/lucasmartinsf/Limiar/pull/53#issuecomment-7976019836) em `5fe0edd`: sem P0/P1, nada bloqueia o 2º playtest. Não é validação independente do Codex |
| [A8](tasks/ALPHA.A8.md) — falas depois da vitória | Cronos, revisão Têmis | Integrada no [PR #63](https://github.com/lucasmartinsf/Limiar/pull/63), exceção ao congelamento escolhida por Lucas |
| Auditoria geral de 24/12 | Cronos | Núcleo 458/458 e legado 200/200. Três dos seis testes de navegador falham desde a A3 por expectativa velha; com ela atualizada, passam (B0). Roadmap revisto |
| Estudos de 23/12 | Teia, Mnemosine, Prometeu | Interface, mundo e regras, D&D: entregues a Lucas, são propostas. O que ele já decidiu está no ROADMAP |
| [Typhon](../.claude/agents/typhon.md) | Só Lucas aciona | Primeiro relatório entregue em 23/12. Lucas aprovou separar "seco" de "sem resposta do mundo" na ficha (PR #65); o resto segue sem decisão |
| Ficha e ensaio do 2º playtest | Mnemosine; Têmis | [Ficha](tasks/PLAYTEST.02-FICHA.md) no PR #60. [Ensaio](https://github.com/lucasmartinsf/Limiar/pull/61#issuecomment-7992073864) em `4826b7a`: sem P0/P1; o P2 foi resolvido no roteiro |
| 2º playtest | Lucas jogou, Cronos analisou | Feito em 24/12. Valeu a regra 1 da ficha: corrigir a interação antes. Contagens no ROADMAP; análise completa com Lucas, fora do repositório |
| Atena confere depois (a partir de 28/12) | Atena (Codex), aberta por Lucas | `direta`, `parar` e CAS em `sessoes.js`/`disco.js`; escolha recusar × cartão em `procurar` (A1 e A6); `semEfeito` em `revisao.js` |
| Sem data | Cronos decide com evidência | Pedido composto com uma revisão só e Desfazer composto num clique (hoje dois); dependem do contrato R3 e do formato do save |
| Pendências menores | a atribuir | Rótulo próprio no cartão do "Sim" (PR #46); `parar` fora de `disco.exclusivo` retém a reserva se coincidir com resposta direta (PR #49); conferir o cartão de uso sem o item e o ícone do botão da cerveja (PR #51); adiados da auditoria interina: P3-1 a P3-5 (`parar` × resposta direta, trava e CAS sem teste isolado, plural de item, nome de pessoa desconhecida, pergunta sem resposta com chamadas bloqueadas); do ensaio: cartão de condição em combate mostra ataque e recusa juntos, e segundo “Iniciar sessão” com a mesma ordem dá mensagem enganosa |
| [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md) — referências do avaliador QA.02.2 | Codex | **SUSPENSA** em 21/12. Sem entrega local ou remota. Não retomar sem decisão de Lucas |

## Pendências de Lucas

- Escolher o que vem depois de B0 e B1: ação improvisada ou personagens que respondem.
- Ok item a item, quando chegar a vez: regras de B2, leitura dos saves em B3, fala gerada e gasto em B4.
- A partir de 28/12, quando houver uso do Codex: abrir a Atena para conferir os três pontos acima.
- Issues #25, #26, #36 e #37 seguem abertas, com o trabalho já integrado (PRs #28, #29 e #38). Podem ser fechadas.

Atualize este arquivo quando tarefa, dono ou checkpoint mudar. No máximo 40 linhas.
