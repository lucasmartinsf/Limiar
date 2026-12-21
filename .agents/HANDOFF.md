# Passagem de contexto

Só a passagem vigente. Passagens até 20/12/2026 em [ARQUIVO-HANDOFF-2026-12.md](ARQUIVO-HANDOFF-2026-12.md).
Formato: tarefa / dono / base / checkpoint / alterações / testes e resultados / limitações / próximo passo.

## COORD.01 — transição de governança · 21/12/2026

- Dono: Cronos (Claude). Base `679ab22` mais o commit `0b5977c` do PR #42 (Codex), preservado.
- Aprovado por Lucas em 21/12: Claude como Cronos, especialistas em conversas separadas quando for mais eficiente,
  meta 80/20 por esforço, medição simplificada, GPT sob demanda, contexto inicial menor, arquivamento rastreável,
  aproveitamento do PR #42 com ajustes e encerramento do PR #40 sem merge. Registro em
  [COORD-006](DECISIONS.md#coord-006--2026-12-21-aprovado-pelo-mantenedor).
- Alterações: STATUS, HANDOFF e INBOX arquivados com prefixo `ARQUIVO-` e reescritos curtos; [ROADMAP](ROADMAP.md)
  e [ESFORCO](ESFORCO.md) novos; EQUIPE, README e AGENTS ajustados; REF.01 suspensa.
- Testes: só documentação. `git diff --check` e conferência de links relativos. Suítes do jogo não afetadas.
- Limitações: a sintaxe `Agent(...)` do perfil de Cronos ainda não foi validada no Claude Code local de Lucas.
- Próximo passo: A1 em conversa própria, a partir da master depois do merge, ou da base `679ab22` se o merge atrasar.
