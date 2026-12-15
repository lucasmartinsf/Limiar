# Passagem de contexto

## NÚCLEO.UI.01 — acabamento e usabilidade da fatia jogável

Tarefa: [NÚCLEO.UI.01](tasks/NUCLEO.UI.01.md) | autor: Claude Code | base: `0129c4f` (06.P integrada em `f1270e0`) | checkpoint de código: `2c6ec29` | branch: `claude/project-thread-tcq6uk` | [PR #3](https://github.com/lucasmartinsf/Limiar/pull/3).

- Alterações: só `limiar-nucleo/interface/` (index.html, jogo.js, tema.css), [INTERFACE-UI01.md](../limiar-nucleo/docs/INTERFACE-UI01.md) e uma linha em MODELO.md.
  - Diário com a fala de Lia e a resposta oficial separadas. O selo vem do `resultado` público, com etapas e teste.
  - Banner compacto na sessão e diário na altura da janela. A rolagem acompanha o fim só após ação ou perto do fim.
  - Combate com rodada, turno, alcance, derrotados e recursos em texto, e comandos bloqueados com motivo.
  - Estado de Lia, inventário e comércio com total por quantidade, validação e aviso de saldo.
  - Progresso para toda requisição, com Campanhas bloqueado. Um erro técnico tem repetição idêntica, e um conflito não reenvia. O foco é restaurado e os alertas ficam fora da região inerte.
- Decisões:
  - O selo de `sucesso` diz "Realizada", porque um ataque que erra também é `sucesso`.
  - Saldo insuficiente é aviso, não bloqueio, e o servidor segue como autoridade.
  - A verificação no navegador fica fora do repositório (Playwright do ambiente); o roteiro está no PR.
- Verificação em `2c6ec29`:
  - Testes: 120/120 no núcleo e 200/200 no legado. Demonstração e ciclo concluídos. Benchmark e R2 não foram tocados.
  - Chromium com Mock e campanhas temporárias, em 24 verificações pela interface: criar e conversar; pedir, cancelar e rolar teste; passagem; compra com quantidade e saldo conferidos; missão; combate até a vitória; recompensa; uso de item; Desfazer; reabrir; menu.
  - Erros e conflitos: erro técnico após a gravação (mesma operação, 1 registro), erro do intérprete, conflito sem reenvio, requisição lenta e clique duplo com 1 requisição.
  - Interação: scroll e troca de campanha, teclado, e celular 390x844 com toque.
  - Antes e depois: diário de 285→537 px (1440x900), 285→416 px (1366x768) e 205→444 px (390x844). Sem overflow horizontal em 11 tamanhos.
- Limitações: sem leitor de tela real. Rolagens de ataque, iniciativa e dano só existem no texto, e expô-las é mudança de projeção. No celular, o combate fica abaixo do diário.
- Próximo passo: revisão GPT do PR #3 sobre `2c6ec29`. 05.V e a integração 06 seguem bloqueadas.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
