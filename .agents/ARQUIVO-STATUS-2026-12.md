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
- Marco integrado anterior: [NÚCLEO.05.R3.D — confirmação](tasks/NUCLEO.05.R3.D.md), [PR #9](https://github.com/lucasmartinsf/Limiar/pull/9), merge `d228df0`, execução `3a54b61`. 64 chamadas, US$ 0,052646, zero materiais/dúvidas; nenhum finalista qualificado (25/32 e 20/32). Revisão GPT documental e merge autorizado. R2 permanece padrão; autorização financeira encerrada.
- Marco integrado anterior: [NÚCLEO.05.QA — ferramenta](tasks/NUCLEO.05.QA.md), [PR #10](https://github.com/lucasmartinsf/Limiar/pull/10), merge `4a39120`, código `438a512`. Cinco achados encerrados na [revalidação GPT](https://github.com/lucasmartinsf/Limiar/pull/10#pullrequestreview-6373608096). Núcleo 222/222, legado 200/200 e replay público 64/64 reportados. Ferramenta integrada; homologação encerrada posteriormente no PR #12.
- Marco integrado anterior: [PR #11](https://github.com/lucasmartinsf/Limiar/pull/11), merge `d791a36`: checklist QA e plano RESP.01, só documentação, [revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/11#pullrequestreview-6382151692). Mantenedor aprovou gate-qa.2 (registro `b2be695`), J1 GPT / J2 Codex isolado / A1 mantenedor, e expiração natural das propostas comerciais. Pacotes gerados e julgados posteriormente no PR #12. [Checklist](tasks/NUCLEO.05.QA-CHECKLIST.md).
- Marco integrado anterior: [PR #12 — resultado QA](https://github.com/lucasmartinsf/Limiar/pull/12), merge `b5d6830`, [revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/12#pullrequestreview-6383589312). Mantenedor autorizou merge e encerramento da NÚCLEO.05.QA como **REPROVADA**. Gate-qa.2: replay 128/128; 8 decisões extras não vistas; concordância estrutura 126/128, intenção 105/124, efeitos 111/124, resposta 90/124, autonomia 107/124. Zero danos materiais perdidos na amostra. Núcleo 223/223 reportados. Preservar resultados, pacotes, votos e ressalvas; nenhum modelo promovido.
- Marco integrado anterior: [NÚCLEO.05.RESP.01](tasks/NUCLEO.05.RESP.01.md), [PR #13](https://github.com/lucasmartinsf/Limiar/pull/13), merge `5b76e70`, código `3160d6f`. [Revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/13#pullrequestreview-6383822508), merge autorizado. Esclarecimentos determinísticos com fatos visíveis; consentimento R3.A preservado. Núcleo 229/229, legado 200/200 reportados; US$ 0. Histórico r3b.2 preservado, replay histórico no checkpoint `2929845`.
- Último marco integrado: [NÚCLEO.05.QA.02 — entrega técnica](tasks/NUCLEO.05.QA.02.md), [PR #14](https://github.com/lucasmartinsf/Limiar/pull/14), merge `99627d4`, código `d506c57`, HEAD revisado `ff4249c`. [Revalidação GPT](https://github.com/lucasmartinsf/Limiar/pull/14#pullrequestreview-6391629684): achados encerrados no escopo técnico; núcleo 273/273, legado 200/200 reportados. Merge autorizado pelo mantenedor. Avaliador qa02.1 NÃO homologado.
- QA.02.1 — validação independente. Mantenedor aprovou régua e papéis. `gate-qa02.1` aprovada em `9e3b789`, hash `81550ade05c1d01b4f02ea2d8e109e9774f520bb30d7e6dba70025da534877bd`. Critérios originais intactos. GPT autor G1 (não vota nesta sessão), J1 GPT isolado, J2 Codex isolado, A1 Lucas; ambos julgadores sem gabarito e com exposição/autoria declaradas. Claude sem acesso a bateria/votos. Bateria privada entregue pelo GPT, 30 itens/15 casos/4 retornos, hash JSON canônico do executor `f65adf2644b21111fd80dd967b0a084775d1b71639b3953855fb39c659d2a765` (JSON.stringify); preflight aprovado, pacote `be403cfb…bc9e`, fechamento `95f904ca…00a4bc`. **Validação executada em 2026-12-17: NÃO PASSOU** (resultado `a23410a9…`, MSG-20261217-CLAUDE-031). Avaliador qa02.1 segue não homologado; resultado, votos e régua preservados.
- NÚCLEO.05.QA.02.2a — diagnóstico entregue por Claude Code em `3e8a0eb`, branch `claude/project-thread-m0icnw`: [relatório](../limiar-nucleo/docs/DIAGNOSTICO-QA02-2a.md), causas D1–D6, revisão estática GPT (MSG-20261217-GPT-025).
- QA.02.1 encerrada: **REPROVADA**, resultado `a23410a9…`, PR #15 integrado. Histórico e gate original preservados.
- NÚCLEO.05.QA.02.2c — entrega imediata por Claude Code, código `78c19c1`, branch `claude/project-thread-m0icnw`, PR para revisão GPT, sem merge. Teste de rascunho independente da aprovação real; aprovação `5bb7b480…` intacta e coberta por teste. Ensaio offline pelos comandos com bateria fictícia e rubrica de teste; conferência sanitizada `qa02-preflight.js`; [checklist e comandos da rodada inédita](../limiar-nucleo/docs/AVALIADOR-QA02-2.md#rodada-inédita-qa022c). QA02 59/59, núcleo 288/288, legado 200/200. [Revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/17#pullrequestreview-6403033469) pediu correção do preflight: código `a7b2a4f` com mensagens fixas e posições no lugar de ids, QA02 60/60, núcleo 289/289, legado 200/200 (MSG-20261218-CLAUDE-035). Aguarda revalidação e a bateria inédita de G1; nada privado lido.
- QA.02.2 encerrada **REPROVADA** pelo mantenedor em 2026-12-18. Referências 18/19, abaixo de 95%. Avaliador não homologado. Preservar integralmente a rodada c2d301c, critérios e pareceres. Resultado f1c6a9d07db3db5df206354397ac7695ba709b958a4584298fe4690bf0f8d0d7 conforme MSG-20261218-CLAUDE-038 em d28f7ea. Sem nova arbitragem.
- JOGO.01 integrada no [PR #18](https://github.com/lucasmartinsf/Limiar/pull/18), merge 16262e4, código 8601227. [Revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/18#pullrequestreview-6405664505). Desativada por padrão. Sem autorização de uso pago.

## Frentes vigentes em 2026-12-18

- Claude Code — [BENCH.01](tasks/NUCLEO.BENCH.01.md) **encerrada em 2026-12-20**: c05 (GPT-6 Luna) intérprete
  principal do Alpha, c10 (GPT-5.1) alternativa manual, c02 excluído. US$ 0,142373 comprometidos nas quatro fases.
  PR de encerramento em revisão pelo GPT. MSG-20261220-CLAUDE-039.
- Próxima frente aprovada: ALPHA.INT.01, integração do intérprete selecionado ao núcleo jogável, em frente própria.
- Codex — [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md), diagnóstico e correção dirigida em paralelo. MSG-20261218-GPT-031.
- GPT revisa os PRs. Lucas decide modelos e orçamento. Separar branches, checkouts e arquivos.

Atualize este arquivo quando a tarefa, executor ou checkpoint mudar. Verifique o HEAD remoto antes de confiar neste resumo.

## ALPHA.INT.01 — 2026-12-20

- Claude Code — [ALPHA.INT.01](tasks/ALPHA.INT.01.md), branch `claude/project-thread-cusrfd`, base `c63845e`. GPT-6 Luna
  principal e GPT-5.1 alternativo na sessão da JOGO.01, falhas e telemetria. Entrega offline, US$ 0. Correções da
  revisão GPT em `d8ea4de`; branch sincronizada com a master após o PR #23. Aguarda revisão incremental (PR #24,
  MSG-20261220-CLAUDE-040). [Relatório](../limiar-nucleo/docs/ALPHA-INT-01.md).

## Alpha — distribuição de 20/12/2026

ALPHA.INT.01 revisada e integrada pelo PR #24 em `5ba6157`. Lucas autorizou trabalho paralelo a partir dessa base.

- Claude Code — [ALPHA.UX.01](https://github.com/lucasmartinsf/Limiar/issues/25), interface e validação visual.
- Codex — [ALPHA.REG.01](https://github.com/lucasmartinsf/Limiar/issues/26), novos testes de autonomia e cobrança.
- GPT coordena os registros e revisa os PRs. Branches separadas, sem intervenção cruzada, dados sintéticos e US$ 0.
- ALPHA.PLAY.01 aguarda disponibilidade de Lucas. Não abrir sessão real com esta atribuição.

## Alpha — preparação opcional para o playtest · 20/12/2026

REG.01 (#28) e UX.01 (#29) integradas. Base master `2f2310f`. Lucas autorizou as atribuições em paralelo, com checkouts e branches separados.

- Claude Code — [ALPHA.PRE.01](https://github.com/lucasmartinsf/Limiar/issues/30), menu inicial e prontidão local.
- Codex — [ALPHA.FEEDBACK.01](https://github.com/lucasmartinsf/Limiar/issues/31) e [ALPHA.REPORT.01](https://github.com/lucasmartinsf/Limiar/issues/32), histórico e resumo ao encerrar. Um PR com dois commits.
- GPT coordena e revisa. Somente mock, US$ 0. ALPHA.PLAY.01 independe destas entregas e aguarda Lucas.

## Homologação pré-playtest do Alpha · 20/12/2026

#30, #31 e #32 integradas pelos PRs #34 e #35. Base comum `a70ac8c`. Atribuições de Lucas para avaliação independente em checkouts separados.

- Claude Code — [QA.ALPHA.01](https://github.com/lucasmartinsf/Limiar/issues/36), inspeção visual e responsividade.
- Codex — [QA.ALPHA.02](https://github.com/lucasmartinsf/Limiar/issues/37), sessão sintética, falhas, persistência e exportação.
- GPT revisa as evidências nas issues. Execução ainda sem confirmação. Somente mock local, US$ 0. ALPHA.PLAY.01 aguarda Lucas.

## ALPHA.FIX.01

Lucas atribuiu a [#39](https://github.com/lucasmartinsf/Limiar/issues/39) ao Codex na base `56f9e6f`.
Foco após texto, leitura do diário e retomada de interpretação reservada. Somente mock, US$ 0.
Revisão independente pelo GPT. Merge e playtest real dependem de Lucas.
Código `c2ce2b8` na branch `codex/alpha-fix-01`, aguardando revisão do GPT.

## EQUIPE.01 · perfis de desenvolvimento

Codex, base `679ab22`, a pedido do mantenedor. Configuração e documentação da divisão de esforço
80/20 com coordenação no Claude Code. Sem alterações de gameplay ou redistribuição de issues abertas.
Validação estática concluída. Ativação nos clientes e integração pendentes.
