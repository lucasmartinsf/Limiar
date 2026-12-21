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
- VISAO organizada em princípios universais, preferências narrativas configuráveis e referências de design por
  sistema, conforme Lucas em 21/12.
- Revisão: [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/43#pullrequestreview-6437879980), itens 1 a 10
  aplicados (uma regra para registros, publicação por modo, atribuição, destino do parecer, registros atualizados).
- Limitações: os dois ensaios do EQUIPE (perfil de Cronos com `Agent(...)` no Claude Code local e reconhecimento dos
  perfis Codex) ainda não foram executados nos clientes de Lucas.
- Próximo passo: A1 entregue no PR #44 a partir de `679ab22`; revisão da Têmis em conversa separada.
