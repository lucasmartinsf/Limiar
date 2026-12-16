# Passagem de contexto

## NÚCLEO.05.QA — homologação do avaliador

Tarefa: [NÚCLEO.05.QA](tasks/NUCLEO.05.QA.md) | executor: Claude Code | revisor: GPT | árbitro: mantenedor | base: `d228df0` | especificação: `3c42e63`.

- Mantenedor autorizou merge do PR #9 e atribuição da próxima tarefa em 2026-12-16. Merge confirmado em `d228df0`; [revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/9#pullrequestreview-6372022790) documental e comparação de delta, sem reprodução privada pelo GPT.
- R3.D encerrou com 64/64 chamadas, US$ 0,052646, zero materiais/dúvidas, 25/32 para R3 low e 20/32 para R2 instrução. Nenhum qualificado. Resultado congelado. R3.C também completa (64/64, US$ 0,067190). Relatórios [R3.C](../limiar-nucleo/docs/TRIAGEM-R3C.md) e [R3.D](../limiar-nucleo/docs/CONFIRMACAO-R3D.md).
- Próximo: sincronizar master, preparar replay e auditoria offline, pacote cego, rubrica, importação e consolidação de avaliações. Reaproveitar as 128 respostas sem inferência nova. Preservar r3b.2 e todos os registros históricos.
- Dados reservados continuam fechados ao Claude; mantenedor executa processamento local e fornece pacote privado a revisores autorizados. Claude usa dados públicos/fixtures e somente agregados sanitizados de reservados. Sem acesso aos registros, declarar pendência em vez de homologar.
- Gate proposto na especificação precisa de aprovação antes de abrir votos. Distinguir defeito do intérprete, servidor e avaliador. Nenhuma correção de runtime, alteração retroativa, novo gasto, promoção ou integração 06.
- Depois da homologação, preparar benchmark de dez modelos priorizando custo-benefício (custo por acerto, hora/mês de jogo, latência e segurança). Execução e orçamento em etapa própria.

### Entrega do executor, 2026-12-16

- Autor: Claude Code. Base `540b28a`. Código `787800d`, branch `claude/project-thread-rztdcr`. Relatório e passo a passo: [HOMOLOGACAO-QA.md](../limiar-nucleo/docs/HOMOLOGACAO-QA.md).
- Alterações: só arquivos novos em `limiar-nucleo/avaliacao/` (`homologacao.js`, `homologacao-votos.js`), a rubrica em `dados/avaliacao/`, dois arquivos de teste e documentação. Nenhum arquivo de gameplay, prompt, contrato, corpus, manifesto ou `r3.js` mudou.
- Resultado: replay público 64/64. Auditoria com oito achados reproduzíveis, um crítico (A-03: missão assumida sem pedido não conta como erro material nem aparece nos riscos).
- Testes: 213/213 núcleo, 200/200 legado, demonstração, ciclo, R2 simulado 72/72, ensaio R3, corpus 06.E e manifesto público. US$ 0.
- Reservado: o executor não leu nem processou os registros da R3.D nesta tarefa. O replay deles está pendente com o mantenedor.
- Correções da [revisão GPT do PR 10](https://github.com/lucasmartinsf/Limiar/pull/10#pullrequestreview-6373124550) em `438a512`: QA-01 a QA-05 aceitos, reproduzidos em `787800d` e cobertos por testes. Núcleo agora em 222/222, legado 200/200 e replay público 64/64. Tabela antes e depois no relatório. Rubrica, gate e pacote na versão 2. As ressalvas sobre A-03, A-04, A-05 e A-07 entraram no relatório.
- Pendências, em ordem: revalidação GPT de `438a512`; decisão do mantenedor sobre o gate, a registrar em `gate.aprovacao`; geração dos pacotes; dois julgamentos independentes por conjunto; arbitragem; consolidação.
- Aviso a quem vai julgar: não abrir `data/ai_lab/nucleo-05qa/diagnostico-autor-publico.md` nem a pasta `fechado` antes do fechamento dos votos.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
