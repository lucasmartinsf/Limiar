# Desenvolvimento do núcleo

Consulte [o modelo](docs/MODELO.md), [o estado](docs/ESTADO.md) e [as decisões](docs/DECISOES.md) conforme a tarefa.
O README registra o recorte inicial do NÚCLEO.01. As APIs atuais estão em docs/.

- Mantenha o núcleo isolado do legado. Não use campanhas reais, biblioteca externa nem chamadas pagas.
- A borda carrega os JSON. Os módulos em nucleo/ recebem objetos e não acessam arquivos, rede ou interface.
- Preserve IDs e proveniência do acervo. Alterações de jogo passam apenas por eventos.aplicar().
- Use módulos nativos e linhas de código de até 120 caracteres. Não interprete descrições como regras.
- Acesso ao disco e HTTP ficam em servidor/. Use diretórios temporários nos testes. Nunca versione armazenamento/.
- Rode na raiz `node --test limiar-nucleo/testes/*.test.js`, `node limiar-nucleo/testes/demonstracao.js` e
  `node limiar-nucleo/testes/ciclo.js`. Nas entregas, rode também `node --test tests/*.test.js`.
- Revise o diff e faça o checkpoint local incluindo somente os arquivos da tarefa.
