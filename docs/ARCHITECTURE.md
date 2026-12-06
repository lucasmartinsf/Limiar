# Entradas
Limiar.cmd inicia mesa.js em Node, HTTP local na porta 47831. index.html carrega scripts clássicos com escopo global. portal.js seleciona campanhas e fichas. tema.css controla o layout.
POST /dados compara X-Version e substitui JSON via arquivo temporário. change guarda a ficha anterior no log. undo reverte a última operação. campanha.json é o legado, campanhas/ contém UUIDs.
jogo.js envia /jogar, concilia alterações e persiste o turno. narrador.js chama Codex CLI com direcao.json e turno.json. contexto.js seleciona cânone. livros.js indexa arquivos externos e src/borderlands.js seleciona trechos.
mundo.js reconstrói fatos públicos pelo log no servidor e navegador. atlas.js apresenta lugares, NPCs, itens e correções. Consulte rules/ para os demais módulos.
