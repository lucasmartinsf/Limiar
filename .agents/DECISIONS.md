# Decisões de coordenação

- COORD-001 — Git como fonte compartilhada; registros em Markdown, sem infraestrutura adicional.
- COORD-002 — Um executor de código por vez; revisão independente por checkpoint; mantenedor resolve decisões materiais.
- COORD-003 — Push após checkpoint validado, conforme AGENTS.md, salvo orientação explícita em contrário. Não sobrescrever trabalho alheio.
- COORD-004 — Este workspace não altera arquitetura, roadmap, regras, orçamento ou critérios de aprovação do jogo.

## Decisões técnicas registradas

Todas de 2026-12-15, aprovadas pelo mantenedor após a investigação da 05.V. Texto vigente em [DECISOES.md](../limiar-nucleo/docs/DECISOES.md#consentimento-comercial-05r3a), código em `25f8378`.

- NUCLEO-R3A-001 — Consentimento comercial. Problema: a resposta do modelo cobrava moedas, e uma confirmação com compra cobrava duas vezes. Alternativas: melhorar a instrução do modelo, ou aceitar o preço citado como consentimento. Decisão: nenhuma saída do modelo cobra. Só o botão Confirmar ou uma frase da lista fechada de doze aceites executa a proposta.
- NUCLEO-R3A-002 — Vínculo do aceite. Problema: uma confirmação antiga podia valer para outra proposta. Alternativa: criar um estado próprio para propostas. Decisão: o ID da proposta é o da operação que a exibiu, e ela vale só enquanto for o último registro do diário, com a revisão e a idempotência que já existem.
- NUCLEO-R3A-003 — Pedidos compostos. Problema: a etapa depois de uma compra sem preço se perdia. Alternativa: uma etapa por pedido. Decisão: a proposta mostra e guarda a etapa posterior, o aceite executa só o que foi exibido e uma falha dela preserva o pagamento.
- NUCLEO-R3A-004 — Alvo citado. Problema: o modelo podia escolher o alvo pela pessoa. Alternativa: interpretar a frase com expressões regulares. Decisão: comparar palavras inteiras, como proteção parcial, sem ampliar para interpretação de linguagem.
- NUCLEO-R3A-005 — Histórico da avaliação. Problema: mudar o resolvedor alteraria as 216 avaliações oficiais. Alternativa: um modo histórico dentro do mesmo módulo. Decisão: o resolvedor histórico fica separado do caminho do jogo. O módulo próprio, `jogada.js`, é a forma escolhida pelo executor, a conferir na revisão.

As decisões técnicas continuam nos documentos existentes: [decisões do núcleo](../limiar-nucleo/docs/DECISOES.md), [estado e eventos](../limiar-nucleo/docs/ESTADO.md), [autoridade do legado](../docs/AUTORIDADE.md).

Para nova decisão, registre ID, data, problema, alternativas, decisão, aprovador e referência ao documento técnico/commit. Propostas sem aprovação ficam na INBOX, não como decisão vigente.

## COORD-005 — 2026-12-18, aprovado pelo mantenedor

Após 18/19 em referências, o mantenedor encerrou QA.02.2 reprovada e escolheu benchmark exploratório supervisionado antes do PLAY.01 em vez de nova homologação imediata. Permitiu duas frentes em paralelo com escopos separados, sem sobreposição de código. O avaliador não certifica nem promove modelos. Ver [roadmap vigente](ARQUIVO-HANDOFF-2026-12.md#roadmap), merge 16262e4 e MSG-20261218-GPT-029 a 031. Orçamento autorizado para execução externa US$ 0.

## COORD-006 — 2026-12-21, aprovado pelo mantenedor

Problema: a coordenação estava com o GPT, os registros cresciam sem limite (cerca de 100 KB lidos no início de cada
sessão) e o PR #42 propunha uma equipe sem definir onde o coordenador vive. Alternativas: manter o GPT coordenando;
adotar o PR #42 como estava; adotar o #42 com ajustes. Decisão: Claude é o orquestrador (Cronos), a partir do projeto
Limiar e, no terminal, pelo perfil `.claude/agents/cronos.md`. Especialistas Claude trabalham em conversas separadas
quando for mais eficiente; Codex (Hefesto e Atena) é acionado só por Lucas. Meta de cerca de 80/20 por pontos em
[ESFORCO](ESFORCO.md). GPT é consultor estratégico e revisor independente sob demanda, sem obrigação em todo PR.
Revisor padrão: Têmis, em sessão separada da implementação; Atena para mudanças críticas de estado, consentimento ou
cobrança. STATUS, HANDOFF e INBOX ficam curtos; históricos com prefixo `ARQUIVO-`. Lucas decide merges, gastos,
arquitetura, cânone e sessões reais. Referência: PR #42 e o PR que o incorpora.

## COORD-007 — 2026-12-21, aprovado pelo mantenedor

Problema: todo merge esperava Lucas, que pediu para ser acionado só quando uma decisão depender dele.
Texto de Lucas (21/12, 09:49 UTC): "aprovo o merge. Deixo a aprovação dos merges como sua tarefa, após as validações
da Teia. A menos que alguma decisão específica precise da minha aprovação, vc tem autonomia pra seguir".
Esclarecimento de Lucas (21/12, 10:10 UTC): "me confundi, quis dizer Temis". A condição é só a revisão
independente aprovada da Têmis. Teia valida a interface quando Cronos julgar útil, sem ser condição de merge.

Decisão: Cronos aprova e executa merges nessa condição, inclusive dos próprios PRs de coordenação. A aprovação vale
só para a SHA revisada. Antes do merge, Cronos testa a combinação com a master conforme AGENTS.md e deixa no PR um
comentário com o parecer e a SHA. A delegação cobre o ato de integrar, não o conteúdo reservado a Lucas: um PR com
mudança arquitetural relevante, gasto, cânone, mudança de escopo ou prioridade, troca de executor, sessão real, ação
destrutiva ou acionamento do Codex só é integrado depois que Lucas aprovar esse conteúdo. Substitui a COORD-006
quanto a merges. Aprovada no mesmo pedido em que Lucas autorizou os PRs #43 e #44.

## COORD-008 — 2026-12-23, aprovado pelo mantenedor (temporária)

Problema: a auditoria do Bloco A, reservada à Atena (Codex), estava parada por limite de uso do Codex e bloqueava o
2º playtest. Pergunta de Lucas (23/12, 02:02 UTC): "seria possível alguns agente do claude assumir o papel dos agentes
do codex só essa semana?". Confirmação dele (02:03 UTC), após ver ganhos e perdas: "pode seguir essa semana por
limitações de uso do codex".

Decisão: só nesta semana (lida por Cronos como 21 a 27/12/2026), agentes do Claude assumem as tarefas reservadas a Hefesto e Atena, em
conversa separada de quem escreveu e revisou o trabalho. O resultado é **interino**: não conta como validação
independente do Codex e é registrado assim. O esforço conta como Claude no ESFORCO. Merges, gastos e demais
reservas a Lucas seguem a COORD-007. A partir de 28/12 volta a divisão da COORD-006; os pontos que a auditoria interina
indicar ficam para a Atena conferir quando houver uso disponível.

## COORD-009 — 2026-12-23, aprovado pelo mantenedor

Problema: a equipe constrói e revisa, mas ninguém tem a missão de contestar o rumo, e os agentes podem compartilhar
os mesmos vieses. Texto de Lucas (23/12, 21:00 UTC), ao trazer a proposta do Typhon: "faz sentido essa criação do
typhon? se sim pode seguir, ele vai ser um agente do claude."

Decisão: criar Typhon, auditor adversarial independente, no Claude. Ele se subordina só a Lucas, não altera nada e
entrega o relatório a Lucas sem filtro nem edição de Cronos ou da equipe. Papel e limites em
[typhon.md](../.claude/agents/typhon.md). A proposta original o punha no Codex para reduzir vieses; Lucas escolheu o Claude.
Limite conhecido: ele usa a mesma família de modelos da equipe, então a independência vem do contexto novo e da
avaliação feita antes de ler os pareceres. Não equivale à validação independente do Codex.
