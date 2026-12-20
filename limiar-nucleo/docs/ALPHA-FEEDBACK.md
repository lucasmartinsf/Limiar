# Marcações do playtest Alpha

Em cada resposta do diário, abra **Marcar interação**, escolha uma das seis categorias e salve.
O comentário é opcional e limitado a 300 unidades UTF-16. Esc fecha o editor. Reabra para editar ou
remover. **Apagar marcações desta sessão** também apaga as notas de ações desfeitas.

O navegador vincula uma nota à sessão e à revisão original da interação. Desfazer oculta a interação
e mantém sua nota na contagem da sessão. Repetir o mesmo texto cria outra interação. A marcação não
altera a campanha e fica fora da interpretação e do diagnóstico.

O armazenamento local pertence ao perfil e à origem, incluindo a porta. Uma nova porta não recupera
as notas anteriores. O conteúdo não é criptografado. Evite editar a mesma sessão em abas simultâneas.

Só a ausência da chave vale como sessão sem notas. Se a leitura falhar, a tela avisa, conta as notas já
conhecidas mais as mudanças da aba e marca o resumo como parcial; nada é gravado sem uma leitura válida.
Quando a leitura e a gravação voltam, cada edição, exclusão ou limpeza pendente é reaplicada sobre o que
estiver salvo. Conteúdo salvo ilegível nunca é sobrescrito. Recarregar a página descarta as mudanças
ainda não gravadas, nunca as notas salvas. Teste: `node --test limiar-nucleo/testes/alpha-feedback-armazenamento.test.js`.

Na raiz, execute `node limiar-nucleo/testes/alpha-feedback-navegador.js "<caminho do Chromium>"`.
O ensaio usa apenas o servidor simulado e um perfil temporário.
