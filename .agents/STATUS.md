# Estado compartilhado

- Área ativa: `limiar-nucleo/`. Legado preservado.
- [NÚCLEO.05.R3.A](tasks/NUCLEO.05.R3.A.md), código `cd27a04`, [PR #6](https://github.com/lucasmartinsf/Limiar/pull/6), merge `e4b0558`. Consentimento comercial independente do intérprete. Três achados encerrados em [revalidação GPT](reviews/cd27a04-gpt.md). Merge autorizado pelo mantenedor.
- NÚCLEO.05.V executada em 2026-12-15 no commit `2b65526`, com autorização do mantenedor só para três baterias. Nenhum modelo aprovado pelo critério de 65/72 e zero erros materiais: Solar Mini 4.5 com 32 acertos e 5 erros materiais, GPT-5.1 com 34 e 2, GPT-5.1 repetido com 32 e 1. Respostas brutas ficam fora do repositório.
- NÚCLEO.QA.01 integrada, código `b325067`, [PR #5](https://github.com/lucasmartinsf/Limiar/pull/5), merge `19b3d29`. Diagnóstico local de sessões, somente leitura; três achados encerrados na revisão estática. Mantenedor confirmou validação e autorizou integração.
- NÚCLEO.06.E integrada no merge `a5d18a9` (código `ed77166`); 30 casos, cinco reservados, avaliação offline. Nenhum modelo narrativo real avaliado.
- NÚCLEO.UI.01 integrada no merge `c30f6c7` (código `e0bf35a`).
- NÚCLEO.06.P integrada no merge `f1270e0` (código `662309f`), sem integração do narrador ao gameplay.
- NÚCLEO.05.R2 integrada no merge `46f9e68` (código `ba63b4b`).
- Marco integrado anterior: [NÚCLEO.05.R3.B](tasks/NUCLEO.05.R3.B.md), código `36f9b6e`, [PR #7](https://github.com/lucasmartinsf/Limiar/pull/7), merge `f8946bf`. Quatro achados encerrados ([revalidação](reviews/36f9b6e-gpt.md)); merge autorizado. R2 continua padrão; instrumento experimental `r3b.2`.
- Marco integrado anterior: [NÚCLEO.05.R3.C — triagem](tasks/NUCLEO.05.R3.C.md), [PR #8](https://github.com/lucasmartinsf/Limiar/pull/8), merge `7c1db1e`, execução `3e88704`. 64 chamadas, US$ 0,067190, zero erros materiais/dúvidas; acertos 15/10/9/8. Revisão GPT documental aprovada; mantenedor autorizou merge. Finalistas `r3-raciocinio` e `r2-instrucao`. Autorização financeira encerrada.
- Último marco integrado: [NÚCLEO.05.R3.D — confirmação](tasks/NUCLEO.05.R3.D.md), [PR #9](https://github.com/lucasmartinsf/Limiar/pull/9), merge `d228df0`, execução `3a54b61`. 64 chamadas, US$ 0,052646, zero materiais/dúvidas; nenhum finalista qualificado (25/32 e 20/32). Revisão GPT documental e merge autorizado. R2 permanece padrão; autorização financeira encerrada.
- Tarefa atribuída: [NÚCLEO.05.QA — homologação do avaliador](tasks/NUCLEO.05.QA.md), executor Claude Code, revisor GPT, árbitro mantenedor. Base `d228df0`, especificação `3c42e63`. Offline, US$ 0 de inferência; replay das 128 respostas, pacote cego, rubrica, consolidação e auditoria. Reservado fechado ao autor de instruções; processamento privado pelo mantenedor. Nenhuma alteração histórica ou de gameplay. Gate proposto sujeito à aprovação antes de abrir votos. Benchmark de 10 modelos somente depois da homologação e autorização própria.
- A integração 06 continua aguardando seleção experimental, validação operacional e decisão do mantenedor. Não iniciar outras tarefas, inferências pagas ou integração sem autorização.

Atualize este arquivo quando a tarefa, executor ou checkpoint mudar. Verifique o HEAD remoto antes de confiar neste resumo.
