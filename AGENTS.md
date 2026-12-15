# Desenvolvimento do Limiar
Comece por docs/CURRENT_STATE.md. Consulte docs/ARCHITECTURE.md para localizar a entrada da tarefa e apenas a regra relevante em rules/. Use rg direcionado, saídas curtas e evite releituras, pesquisas externas, subagentes e refatorações sem necessidade.
Preserve campanhas antigas, Desfazer e isolamento por sistema. Não inclua campanhas, cânone privado, credenciais ou biblioteca externa em commits. Use dados sintéticos.
Execute testes do módulo alterado. Para mudanças compartilhadas ou entregas, execute node --test tests/*.test.js. Confira a entrada normal da funcionalidade. Atualize documentação quando mudar comportamento ou arquitetura. Resuma alterações, verificações e pendências.
Uma conversa por funcionalidade. Consulte docs/WORKFLOW.md para distribuir tarefas. Faça checkpoints Git locais e versione mesa e narrador separadamente.
Após cada checkpoint validado, faça push da branch de trabalho para o GitHub e confirme o commit remoto, salvo orientação explícita em contrário. Se o envio falhar, informe a pendência e preserve o histórico remoto.
