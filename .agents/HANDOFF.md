# Passagem de contexto

Só a passagem vigente. Passagens até 20/12/2026 em [ARQUIVO-HANDOFF-2026-12.md](ARQUIVO-HANDOFF-2026-12.md).
COORD.01 foi integrada no PR #43; o texto dela está no Git.
Formato: tarefa / dono / base / checkpoint / alterações / testes e resultados / limitações / próximo passo.

## Bloco A · 21/12/2026

- A1 integrada no PR #44 (merge `6d1ff04`) após o [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/44#pullrequestreview-6437894431).
  Antes do merge, Cronos testou a combinação com a master: núcleo 395/395, demonstração, ciclo e legado 200/200.
- A2 integrada no PR #46 (merge `151b5a9`) após o [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/46#pullrequestreview-6438298333).
  Combinação com a master testada antes: núcleo 403/403, demonstração, ciclo e legado 200/200.
- A3 integrada: especificação no PR #48 (merge `bf74bd4`) e implementação no PR #49 (merge `75d2747`) após o
  [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/49#pullrequestreview-6438573446). Conferido em `9bb2399`
  (base = master): núcleo 414/414, demonstração, ciclo e legado 200/200. Observar no 2º playtest o contador `diretas`.
- A4 em especificação: [tasks/ALPHA.A4.md](tasks/ALPHA.A4.md). Causa reproduzida só de forma sintética.
- Limitações: os dois ensaios do EQUIPE (perfil de Cronos no Claude Code local e perfis Codex) seguem sem execução.
- Próximo passo: A4, depois A5; auditoria única de Atena no fim do bloco.
