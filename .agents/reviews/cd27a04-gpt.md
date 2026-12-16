# Revalidação GPT — NÚCLEO.05.R3.A

Data: 2026-12-16 | código `cd27a048ccb17e92f21160700ecbfdf9459f5fe2` | HEAD revisado `1231a0635e05bbbba734e1eb6347189182d03129` | base `2b65526`.

**Aprovado no escopo da revisão estática.** Mantenedor autorizou merge; integrado em `e4b0558`.

[Revisão inicial](https://github.com/lucasmartinsf/Limiar/pull/6#pullrequestreview-6363562187) | [Revalidação](https://github.com/lucasmartinsf/Limiar/pull/6#pullrequestreview-6368132104).

- R3.A-01 (média): encerrado. Item que desaparece entre etapas é recusado sem exceção ou perda do prefixo legítimo. Regressões HTTP cobrem consumo, deslocamento e Desfazer.
- R3.A-02 (média): encerrado. Novas etapas guardadas recebem o pedido original para checagem lexical; reafirmação de etapa exibida não exige repetir a citação. Testes de ID, referência, alvo implícito e reafirmação.
- R3.A-03 (baixa): encerrado. Aceites literais não entram na correlação nem na cobertura do intérprete; teste injeta registros de mesmo ID, custo e TIMEOUT. Proveniência QA.01 preservada.

Executor relata 161/161 núcleo, 200/200 legado, Mock 72/72, 28.994 propostas sem débito, 279 aceites, quatro regressões, 216 pedidos e avaliações históricas idênticos, demonstração/ciclo, corpus 06.E e navegador. GPT conferiu delta, código, asserts e documentação, sem reexecutar suítes. Commit posterior ao checkpoint altera só coordenação. Nenhum novo bloqueador nos achados revisados. Permanecem limitações de interpretação, negação e condição, e projeção de suborno para narrador. Sem inferência paga nesta integração. R3.B e 06 aguardam autorizações separadas.
