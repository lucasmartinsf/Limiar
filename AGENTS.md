# Desenvolvimento do Limiar
Comece por .agents/STATUS.md. No núcleo, siga limiar-nucleo/AGENTS.md. No legado, comece por docs/CURRENT_STATE.md e consulte docs/ARCHITECTURE.md para localizar a entrada da tarefa e apenas a regra relevante em rules/. Use rg direcionado, saídas curtas e evite releituras, pesquisas externas, subagentes e refatorações sem necessidade.
Preserve campanhas antigas, Desfazer e isolamento por sistema. Não inclua campanhas, cânone privado, credenciais ou biblioteca externa em commits. Use dados sintéticos.
Execute testes do módulo alterado. Para mudanças compartilhadas ou entregas, execute node --test tests/*.test.js. Confira a entrada normal da funcionalidade. Atualize documentação quando mudar comportamento ou arquitetura. Resuma alterações, verificações e pendências.
Uma conversa por funcionalidade. Consulte .agents/EQUIPE.md para distribuir tarefas. Faça checkpoints Git locais e versione mesa e narrador separadamente.
Após cada checkpoint validado, faça push da branch de trabalho para o GitHub e confirme o commit remoto, salvo orientação explícita em contrário. Se o envio falhar, informe a pendência e preserve o histórico remoto.

## Colaboração entre agentes
Antes de iniciar uma entrega ou revisão, leia [.agents/README.md](.agents/README.md) e [.agents/STATUS.md](.agents/STATUS.md); consulte o handoff e as mensagens só quando pertinentes à tarefa. Preserve as instruções locais do módulo. Registre o resultado no workspace conforme o protocolo. Cronos atribui perfis Claude dentro do roadmap aprovado; o mantenedor aprova acionar o Codex e trocar executor. Não assuma uma tarefa em andamento de outro agente.

## Equipe de desenvolvimento
Claude coordena como Cronos, no projeto Limiar ou no terminal. Em uma frente Codex leia [o guia](.agents/EQUIPE.md) e o pedido específico.
Hefesto implementa mudanças críticas e Atena revisa em sessão independente. Não dispare ambos por padrão.
Se o perfil solicitado não estiver carregado, informe a limitação antes de usar a alternativa manual do guia.
