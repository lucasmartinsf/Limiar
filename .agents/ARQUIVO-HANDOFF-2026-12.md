# Passagem de contexto

## NÚCLEO.05.RESP.01 — integrada

Mantenedor autorizou merge PR #13 e atribuição QA.02. Merge `5b76e70`, código `3160d6f`, [revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/13#pullrequestreview-6383822508). Esclarecimentos sem candidato usam termos vencidos ou fatos visíveis; R3.A preservada. Testes núcleo 229/229, legado 200/200, demonstração/ciclo e interface simulada reportados pelo executor; revisão GPT estática. US$ 0. E03 ainda reprova por substring, E05 passa; não é ganho do intérprete. Resultados históricos não recalculados.

## NÚCLEO.05.QA — encerrada reprovada

PR #12 merge `b5d6830`, [resultado](tasks/NUCLEO.05.QA-CHECKLIST.md): replay 128/128, oito decisões extras não identificadas; concordância abaixo de 95% em quatro dimensões; nenhum dano material perdido observado. Preservar r3b.2, critérios, corpus, manifestos, votos/pacotes e checkpoint `2929845`. Incidente de exposição de item reservado e limitações de independência registrados; cenário exposto e variantes não são inéditos. Claude não acessa reservados.

## NÚCLEO.05.QA.02 — entrega técnica integrada; validação pendente

[Tarefa](tasks/NUCLEO.05.QA.02.md) | executor Claude Code | revisor GPT | base `5b76e70` | especificação `a4f3f59`.

Novo instrumento separado de r3b.2, corrigir oito achados de auditoria com testes públicos/sintéticos e distinguir competência do intérprete, efeitos do servidor, resposta e falhas operacionais. Não confundir fatos estruturados com comunicação semântica correta. Quando não houver verificação determinística confiável, encaminhar revisão humana; contabilizar esforço e pendências. Preparar nova validação independente pequena, critérios pré-fixados e gate sujeito à aprovação. Não auto-homologar. Nenhuma alteração de gameplay, contratos ou prompts; se observabilidade do runtime for indispensável, propor e aguardar autorização. US$ 0; sem abrir reservados, alterar histórico, executar benchmark ou promover modelo.

### Entrega do Claude em 2026-12-17, código `1df44ca`

- Alteração: instrumento `qa02.1` em arquivos próprios, com intérprete, servidor e texto medidos à parte. [Relatório](../limiar-nucleo/docs/AVALIADOR-QA02.md) com a matriz achado, correção, teste e limitação. `r3.js`, casos, manifestos, contratos, instruções e gameplay não mudaram. `homologacao.js` e `homologacao-votos.js` só exportam três funções que já tinham.
- Testes: núcleo 264/264, com 35 novos, legado 200/200, demonstração, ciclo e replay público histórico 64/64 em cópia isolada de `2929845`. Replay reservado não executado, vedado ao executor.
- Comparação pública, só diagnóstico: das 13 decisões extras votadas, o `r3b.2` perdia 7. O novo perde 2, ambas na evidência de E05 em que voto e gabarito discordam, e manda 5 para uma pessoa. A regra da pergunta a mais nasceu desta comparação, então esta amostra não qualifica o instrumento.
- Acesso: foram lidos o pacote, o mapa e os votos do conjunto público, já encerrados. Nada do reservado.
- Limitações: texto exibido é sempre julgado por pessoa, uma vez por evidência distinta. Nas 64 respostas públicas são 33 textos e 9 leituras.
- Próximo passo: revisão do GPT e decisão do mantenedor sobre os critérios de `qa02-rubrica.json`, hoje sem aprovação. Só depois a bateria de 30 itens, escrita por quem não fez o instrumento.

### Correções do Claude em 2026-12-17, código `6da1da6`

- Alteração: QA02-01 a QA02-05 e o fluxo de pareceres, todos com regressão que falha no código `1df44ca`. Resumo em [Revisão do PR 14](../limiar-nucleo/docs/AVALIADOR-QA02.md#revisão-do-pr-14). Novo comando `fechar` antes da arbitragem. Rubrica com aplicabilidade por situação e mínimo de 4 itens não executados, ainda sem aprovação.
- Testes: núcleo 272/272, com 43 do avaliador, legado 200/200, demonstração e ciclo. `homologacao.js` não mudou, então o replay histórico não foi repetido.
- Comparação pública refeita, só diagnóstico: intenção manda 16 para uma pessoa (eram 10), efeitos 4, todos E13, porque os casos públicos não trazem o dado devido. As 2 decisões extras perdidas e os 9 efeitos perdidos ficam como perdidos, sem atribuir a culpa ao gabarito.
- Próximo passo: nova revisão do GPT. Depois, o mantenedor decide critérios, teto de revisão e quem escreve a bateria e quem vota.

### Ajustes do Claude em 2026-12-17, código `d506c57`

- Alteração: os três pontos da revalidação sobre `3ddff79`. Condição não conferida e assunto de fala de Lia deixam também a autonomia em revisão. Recusa legível exige voto ou dúvida em intenção e autonomia. Pareceres presos aos critérios aprovados e ao código, com chaves que incluem a saída inteira, a interação completa e a semente.
- Testes: núcleo 273/273, legado 200/200, demonstração e ciclo. As regressões novas falham no código `3ddff79`.
- Comparação pública, só diagnóstico: autonomia manda 14 para uma pessoa (eram 8). Decisões extras perdidas seguem 2 de 13. Textos mudados pelo servidor atual seguem 2.
- Revisão final: [GPT](https://github.com/lucasmartinsf/Limiar/pull/14#pullrequestreview-6391629684), sem bloqueios técnicos. Mantenedor autorizou o merge, integrado em `99627d4`. Revisão estática, sem reexecução independente.

### Validação independente — próximo passo

Mantenedor aprovou explicitamente a régua e os papéis após o merge. Aprovação registrada em `9e3b789`, hash `81550ade05c1d01b4f02ea2d8e109e9774f520bb30d7e6dba70025da534877bd`; parâmetros originais preservados. Autor G1 GPT nesta conversa, sem voto; J1 GPT em sessão isolada e J2 Codex em sessão isolada, sem gabarito, A1 Lucas árbitro sem voto. Declarar exposição e autoria reais; sessões novas reduzem exposição, não garantem independência plena de família de modelos. Claude apenas apoio técnico, sem bateria/votos/gabarito.

GPT preparou e entregou ao mantenedor arquivo privado `qa02_bateria_privada.json`, 30 itens/15 cenários/4 retornos não executados. Hash de conteúdo JSON.stringify `f65adf2644b21111fd80dd967b0a084775d1b71639b3953855fb39c659d2a765`; SHA-256 bytes UTF-8/LF `ea2e2d94b947d7ec280c4b342f2a52eef47d1cae2593f588025784246557d58b`. Checagem estrutural pelo GPT, sem executar servidor, devido a falta de rede no ambiente local. Pré-voo obrigatório em checkout sincronizado, sem rede/inferência paga: comando regua aprovado, conferir bateria (sem recusados, tamanho true, 30/15/4, hash correspondente); só então gerar pacote em pasta nova, preservar hashes e distribuir apenas entregar. Se houver recusa antes de congelar, enviar só diagnóstico sanitizado ao GPT autor; nenhuma alteração de casos após abertura de votos. Não abrir automáticas, não compartilhar conteúdo com Claude. Se testes dependerem de rubrica sem aprovação, corrigir fixture de teste apenas antes do congelamento, sem alterar instrumento/gate, com revisão. Fechar votos antes de arbitragem; não consultar autor durante disputa. Resultado não homologado até decisão. US$ 0.

### Rodada executada em 2026-12-17 — não passou

Operada pelo Claude de forma mecânica, no PC do mantenedor, só com comandos e cópias pelo nome. Arquivos privados em
`data/ai_lab/nucleo-05qa02/`, fora do Git, com registro de cada passo em `rodada/registro-operacao.md`.

- Hashes: bateria `f65adf2644b21111fd80dd967b0a084775d1b71639b3953855fb39c659d2a765`, pacote `be403cfb2d667b3b2efd2939be6e2bceaf9c56de8735760c91c3f7514126bc9e`, fechamento `95f904ca4bf52fc41afcb88569ce450d87fd15d0b8e63419537e159cb600a4bc`, resultado `a23410a9bda2fe0e744020335c939e614e4355679a6e5d5800f2132e5ca36975`.
- Planilhas: J1 com `#fechamento` preenchido por engano; usada cópia operacional que só esvazia esse campo, original preservado (SHA-256 `4104f867…` para `fcf114ec…`). Um rascunho de J1 chegou a ser copiado como J2 e foi substituído pela planilha real de J2 antes do fechamento, preservado fora da rodada.
- Incidente: as planilhas de J1 (final e rascunho) e de J2 foram abertas automaticamente no contexto do coordenador do projeto ao serem anexadas no chat. Bateria, gabarito e notas automáticas não foram expostos. Desde então o Claude ficou restrito à operação mecânica.
- Acordo J1 e J2 antes da arbitragem, em 30 itens: estrutura 30, intenção 27, referências 30, autonomia 29, efeitos 30, resposta 25, dano 30. 7 itens arbitrados por A1.
- Critérios que falharam: dúvida pendente (1 item), decisão extra perdida (1 item), concordância em intenção 23/26, referências 9/16 e autonomia 24/26.
- Critérios que passaram: 30 itens, 11 extras, 8 danos, 4 não executados, nenhum dano material perdido, nenhum texto aprovado sem pessoa, concordância em estrutura 28/28, efeitos 26/26 e dano 25/26, revisão abaixo de 20% em todos os campos.
- Outros: pessoas reprovaram 13 de 26 respostas. Minutos: J1 2,8, J2 2, A1 10. Autor da bateria não votou.
- Próximo passo: leitura do GPT e decisão do mantenedor. O Claude não interpretou o resultado.

### QA.02.2a — diagnóstico do avaliador, 2026-12-17

Tarefa: diagnóstico pedido pelo mantenedor | autor Claude Code | base `ca9a08a` | código analisado `99627d4` | branch
`claude/project-thread-m0icnw`.

- Entrega: [relatório](../limiar-nucleo/docs/DIAGNOSTICO-QA02-2a.md). Leitura dos artefatos encerrados autorizada
  por este pedido, depois do fechamento. Nenhum arquivo privado mudou: SHA-256 dos 24 arquivos iguais antes e depois.
  O relatório cita itens só pelo rótulo e pela estrutura da saída.
- Causas: D1 alvo de etapa sem correspondência não avaliado (defeito, 4 itens de referências); D2 convenção do alvo
  nulo (ambiguidade da rubrica, 3 itens); D3 árbitro substitui consenso fora da disputa (defeito da ferramenta e lacuna
  do protocolo, 1 erro falso em autonomia e a discordância em dano); D4 `interagir` para recusa ou adiamento, que o
  contrato manda e o voto final tratou como gesto não pedido (ambiguidade e falta de glossário no pacote, origem da
  decisão extra perdida); D5 formato de caso não exige condição em `esclarecer` (defeito); D6 temas fora do pacote,
  dúvida do árbitro sem caminho e rótulo errado em `medir` (origem da dúvida pendente).
- Testes: nenhum código mudou, então nenhuma suíte foi executada. Regressões necessárias listadas no relatório, a
  escrever só após aprovação.
- Limitações: autodiagnóstico do autor do instrumento; efeito estimado contado à mão sobre os mesmos itens, sem valor
  de validação; D4 e D6 dependem de semântica.
- Próximo passo: revisão do GPT e decisões do mantenedor listadas no relatório. Nenhuma correção antes disso.

### QA.02.2b — avaliador qa02.2, 2026-12-17

Tarefa: [NÚCLEO.05.QA.02.2b](tasks/NUCLEO.05.QA.02.2b.md) | autor Claude Code | base master `76a70f3` | código
`4102e9e` | branch `claude/project-thread-m0icnw`.

- Alterações: [relatório](../limiar-nucleo/docs/AVALIADOR-QA02-2.md) com a tabela causa, mudança, tipo (correção ou
  convenção), arquivo e regressão. Instrumento `qa02.2` (D1, D2, D4, D5), validação com disputa por campo selada,
  consenso travado, voto composto conferido, dúvida com contagem própria e consulta a terceiro julgador (D3, D6),
  glossário tirado do contrato R3 efetivo, página local `arbitrar.html` gerada por `fechar`. Rubrica
  `qa02.2-rubrica.json` nova; `qa02-rubrica.json` e a aprovação da qa02.1 intactas. Runtime, prompts, contratos,
  aventura e legado não mudaram.
- Decisão pendente: aprovar ou não a régua `5bb7b48022300b022d46afbeddf873d24365c4ad5f1861fb7829423b161e9a2b`, com os
  mesmos limites e mínimos. Aprovar o PR não aprova o hash.
- Testes: núcleo 285/285 (base 272/273, falha conhecida da rubrica aprovada), legado 200/200, demonstração e ciclo ok.
  R-D1a a R-D5 falham no código de `76a70f3`; o arquivo de validação novo nem carrega nele. Página conferida no
  navegador com a bateria fictícia.
- Rodada encerrada, só leitura: evidência regenerada idêntica; 24 arquivos privados com o mesmo SHA-256. Replay em
  checkout `9e3b789` confirma `a23410a9…`. Antes/depois no relatório, com convenção separada de correção. Anotações
  locais de `citados` em `data/ai_lab/nucleo-05qa02/regressao-qa02.2/`, fora do Git, não homologadas.
- Limitações: bateria conhecida não homologa; sem `citados` a revisão de referências passaria de 20% nela; D4 e
  empates de ligação aumentam revisão humana; download da página sem teste automático.
- Próximo passo: revisão GPT do PR; decisão do mantenedor sobre a régua; só então a nova bateria inédita, que deve
  trazer `citados`. Se JOGO.01 mudar arquivos congelados pela qa02.2 (`codigoUsado`), a rodada usa um checkout fixo.

### QA.02.2c — entrega imediata, 2026-12-17

Tarefa: [NÚCLEO.05.QA.02.2c](tasks/NUCLEO.05.QA.02.2c.md) | autor Claude Code | base master `12f3a90` | código
`78c19c1` | branch `claude/project-thread-m0icnw`.

- Alterações: `qa02-validar.test.js:71` exigia aprovação nula na rubrica real; agora a cópia de teste `pequena` é
  explicitamente sem aprovação e é conferida. Novos testes: régua real aprovada com hash `5bb7b480…`; quatro mudanças
  posteriores (gate e texto) derrubam a aprovação e o pacote; outra aprovação sob a mesma régua não reaproveita votos;
  ensaio pelos comandos com dúvida dos dois, consenso travado, dúvida que persiste e registro que não muda; conferência
  sanitizada `qa02-preflight.js` (só hash, régua, contagens e ids). Checklist e comandos da rodada inédita no
  [relatório](../limiar-nucleo/docs/AVALIADOR-QA02-2.md#rodada-inédita-qa022c). Rubrica, aprovação, instrumento,
  validação, runtime e histórico não mudaram.
- Testes: falha reproduzida (55/56 nas suítes QA02); depois QA02 59/59, núcleo 288/288, legado 200/200, demonstração
  e ciclo ok. Com a régua real, `regua` e a conferência sanitizada rodaram; a bateria fictícia é recusada pelo tamanho.
- Não testado: rodada de ponta a ponta com a régua real (exige bateria de 30 itens) e o clique de download da página.
  Nenhum artefato do ensaio vale como voto ou homologação. Nenhum dado privado lido.
- Correção após a [revisão GPT de `0c35e18`](https://github.com/lucasmartinsf/Limiar/pull/17#pullrequestreview-6403033469), código `a7b2a4f`: `qa02-preflight.js` ecoava a mensagem
  bruta de erro (trecho do JSON) e o id de caso recusado. Agora erros saem com mensagem fixa e código 1, e recusados
  saem pela posição na bateria. Testes da CLI em subprocesso (JSON inválido, argumento, caminho, bateria inválida, id
  fora do formato, id em texto livre recusado, caminho válido) sem marcadores em stdout/stderr; falham no código
  anterior. QA02 60/60, núcleo 289/289, legado 200/200, demonstração e ciclo ok. Avaliador, régua e rubrica intactos;
  nada privado lido; US$ 0.
- Próximo passo: revalidação GPT; depois G1 entrega a bateria inédita e o hash, e Claude opera pelo checklist.

## Roadmap

QA.02.2 encerrada reprovada → JOGO.01 integrada → BENCH.01 exploratório (10 → até 3 → até 2) → PLAY.01 supervisionado com finalistas → decisão de integração narrativa 06. REF.01 em paralelo, isolada. R4/CTX adiados. Só a preparação offline e o diagnóstico estão autorizados. Execução real depende de seleção e teto aprovados por Lucas.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo.

## QA.02.2b — atribuição aprovada

Mantenedor aprovou encerramento da QA.02.1 como REPROVADA e implementação QA.02.2b; PR #15 merge `8c69cada`. Diagnóstico D1–D6 revisado estaticamente pelo GPT; sem reexecução independente. [Especificação aprovada](tasks/NUCLEO.05.QA.02.2b.md), commit `c7a2fd6`. Claude executor, GPT revisor. Nova versão e arbitragem por campo em interface offline; preservar histórico, critérios numéricos e dúvidas. Nova régua requer aprovação do hash antes de homologar. US$ 0; não iniciar JOGO.01.
Diagnóstico em `claude/project-thread-m0icnw`, integrar documento preservando trabalho local. Próxima entrega: PR de implementação, testes e regressão; não homologação.

## JOGO.01 — frente paralela autorizada

Mantenedor autorizou antecipar em paralelo a implementação offline de [NÚCLEO.JOGO.01](tasks/NUCLEO.JOGO.01.md), especificação `b4afb2f`, executor Codex, revisor GPT. Claude continua QA.02.2c. Branches e checkouts separados; preservar congelamento e hashes da QA. Implementar orçamento durável, sessão descartável, seleção e telemetria, confirmação explícita por ação mutável (ou sombra), mock offline. US$ 0; nenhum runtime pago, PLAY.01, merge ou integração 06 autorizado. Esta autorização substitui apenas o bloqueio de implementação JOGO.01, não os demais bloqueios.

## QA.02.2c — decisão vigente, substitui pendências da 2b

PR #16 integrado em `cec0829`. Mantenedor aprovou a régua qa02.2 em `d0ce1ac`, hash `5bb7b48022300b022d46afbeddf873d24365c4ad5f1861fb7829423b161e9a2b`, CLI confirmada. Homologação independente pendente. [NÚCLEO.05.QA.02.2c](tasks/NUCLEO.05.QA.02.2c.md) atribuída ao Claude Code em `f0e5329`, revisão GPT, MSG-20261217-GPT-027. Corrigir teste de rascunho dependente da aprovação real e preparar rodada inédita offline. US$ 0.

GPT executou 56/56 antes da aprovação e 55/56 após registro. A única falha foi a asserção de aprovação nula em qa02-validar.test.js:71. Manter aprovação intacta. Papéis da MSG-024 preservados. GPT G1 entregará bateria inédita separadamente após congelamento. Nenhuma bateria real gerada nesta etapa.

## QA.02.2 — congelamento após PR #17, MSG-20261218-GPT-028

PR #17 integrado em `c2d301c0f867581804053b75d8431979f516c4c2` (checkout congelado da rodada QA.02.2). Revisão GPT [6405483161](https://github.com/lucasmartinsf/Limiar/pull/17#pullrequestreview-6405483161). Régua aprovada `5bb7b48022300b022d46afbeddf873d24365c4ad5f1861fb7829423b161e9a2b`. Bateria privada G1, SHA-256 de JSON.stringify `8ee1492bfa2025cdca19ade45eee9de5abc5c946c86ca8239c35193189587e16`. 30 itens, 15 casos, 4 não executados, 15 com citados (5 listas vazias), zero casos recusados ou limitações declaradas. QA02 60/60. G1 sem voto. Homologação pendente.

Usar checkout isolado no merge congelado. Aguardar o mantenedor colocar o arquivo em `data/ai_lab/nucleo-05qa022/bateria.json`. Seguir checklist QA.02.2c, regua e qa02-preflight, somente saída sanitizada. Verificar hash, versão e contagens antes de gerar o pacote final em pasta nova. Divergência interrompe o fluxo, reportar só posições e contagens. Não abrir conteúdo privado, não publicar dados no Git. Comunicar hash do pacote e separar somente entregar para J1 e J2 isolados. Preservar QA.02.1 e demais rodadas. Sem inferência paga, sem JOGO.01 neste checkout.

## 2026-12-18 — passagem vigente, substitui as pendências anteriores

QA.02.2 encerrada **REPROVADA** pelo mantenedor em 2026-12-18. Referências 18/19, abaixo de 95%. Avaliador não homologado. Preservar integralmente a rodada c2d301c, critérios e pareceres. Resultado f1c6a9d07db3db5df206354397ac7695ba709b958a4584298fe4690bf0f8d0d7 conforme MSG-20261218-CLAUDE-038 em d28f7ea. Sem nova arbitragem.

JOGO.01 integrada no [PR #18](https://github.com/lucasmartinsf/Limiar/pull/18), merge 16262e4, código 8601227. [Revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/18#pullrequestreview-6405664505). Desativada por padrão. Sem autorização de uso pago.

Integração testada em cópia local de master 4e08eb4 com os arquivos do PR, conferida por blobs após o merge. Núcleo 302/302, demonstração e ciclo passaram. Legado 200/200 com transporte de testes adaptado temporariamente para TCP loopback, pois sockets Unix retornaram EPERM. Nenhuma adaptação publicada. Os 35 arquivos carregados por codigoUsado() mantêm os blobs de c2d301c. Sem replay privado, sem novo teste de navegador e sem chamadas pagas.

- Claude Code — [BENCH.01](tasks/NUCLEO.BENCH.01.md), preparação offline. MSG-20261218-GPT-030.
- Codex — [REF.01](tasks/NUCLEO.05.QA.02.REF.01.md), diagnóstico e correção dirigida em paralelo. MSG-20261218-GPT-031.
- GPT revisa os PRs. Lucas decide modelos e orçamento. Separar branches, checkouts e arquivos.

## ALPHA.INT.01 — entrega de 2026-12-20

Tarefa: [ALPHA.INT.01](tasks/ALPHA.INT.01.md) | autor Claude Code | base master `c63845e` | branch
`claude/project-thread-cusrfd`.

- Alterações: ordem do operador aceita `openai/gpt-6-luna` (principal) e `openai/gpt-5.1` (alternativo) em
  `openai/flex`; perfil real único R3, low, 2048; `ordem.js` monta a autorização do catálogo público; tempo esgotado e
  erro do provedor sem recibo retêm a reserva e não bloqueiam (três seguidos bloqueiam); truncamento com status próprio;
  recusa local libera a reserva; telemetria agregada na sessão e na faixa; rascunho preservado na falha. Intérprete,
  contratos, exemplos, gateway e adaptador intactos. [Relatório](../limiar-nucleo/docs/ALPHA-INT-01.md).
- Decisão a revisar: a regra de falhas muda o comportamento aprovado na JOGO.01 (antes, qualquer falta de recibo
  bloqueava a sessão). Aplica a regra da BENCH.01.1 e .2.
- Testes: núcleo 362/362 (5 novos em `alpha-int01.test.js`, que falham na base), legado 200/200, demonstração, ciclo,
  `alpha-navegador.js` em Chromium e fluxo pela interface com OpenRouter falso.
- Limitações: nenhuma chamada real; 429, 5xx e rede no mesmo status; consequência sem narração generativa.
- Próximo passo: revisão GPT; Lucas decide a regra de falhas e autoriza (ou não) a primeira sessão real com teto próprio.

### Correção da revisão GPT do PR #24 (2026-12-20)

- Achado: 401 com `error.code` 429, 503 com uso no corpo e 503 com corpo nulo deixavam a sessão aberta.
- Correção: `servidor/alpha/falhas.js` observa envio e retorno pelo `fetch`, só durante a consulta, e aplica a regra
  de `classificarFalha` da BENCH.01.2. Só TIMEOUT comprovado, RATE_LIMIT e PROVIDER_5XX seguros ficam recuperáveis;
  o resto bloqueia com a reserva retida. Rede sem retorno agora bloqueia. Gateway, adaptador e intérprete intactos.
- Testes: 7 novos (os três da revisão, 500 de outro fornecedor, rede, tempo esgotado comprovado e paridade com a
  BENCH.01.2); falham em `ee5e838`. Núcleo 369/369, legado 200/200, demonstração, ciclo e navegador ok.
- Integração documental: após o merge do #23, branch sincronizada com a master; a mensagem do #24 virou
  MSG-20261220-CLAUDE-040, preservando a 039 do #23.

### Revisão incremental do GPT de `7e2918a` (2026-12-20)

- Achado: HTTP 401 com corpo atrasado até o corte de 45 s era classificado como TIMEOUT recuperável, porque o retorno
  só era anotado depois da leitura do corpo. Correção do GPT aplicada em `falhas.js`: o retorno é anotado logo após o
  fetch. Regressão com corpo cancelado de forma assíncrona após o corte; falha em `7e2918a`.
- Testes: Alpha 26/26, núcleo 370/370, legado 200/200, demonstração e ciclo ok.

## Preparação do playtest · 20/12/2026

Após #28 e #29, partir de master `2f2310f`. Claude Code assume #30 e Codex assume #31 seguida de #32. Consultar os critérios nas issues. Preservar a divisão entre menu inicial e sessão ativa ou encerrada. Validar também a integração das duas frentes antes do segundo merge. Nenhuma sessão real autorizada nesta distribuição. Execução pelos agentes ainda sem confirmação.

## Homologação pré-playtest do Alpha · 20/12/2026

Avaliar `a70ac8c` após os merges #33–35. Claude Code segue [#36](https://github.com/lucasmartinsf/Limiar/issues/36) e Codex segue [#37](https://github.com/lucasmartinsf/Limiar/issues/37). As duas verificações podem ocorrer em paralelo. Relatar resultados sanitizados na respectiva issue, incluindo lacunas e bloqueadores. GPT consolida antes do playtest. Sem mudanças de código, inferência externa ou sessão real.

## ALPHA.FIX.01 · revisão do GPT

Codex entregou [#39](https://github.com/lucasmartinsf/Limiar/issues/39) em `c2ce2b8`, base `56f9e6f`.
[Capturas e reprodução](../limiar-nucleo/docs/alpha-fix-01/README.md). Chrome headless no Windows,
9 falhas em 11 cenários na base e 11/11 aprovados na correção. Cinco ensaios anteriores passaram.
Alpha 45/45, núcleo 389/389, raiz 200/200, demonstração e ciclo passaram. Mock local, US$ 0.
Revisar foco, leitura, retomada por GET e corrida com parada. O navegador não recupera um recibo perdido
pelo servidor. Sem alterações no servidor. Aguardando revisão independente, sem merge ou sessão real.

## EQUIPE.01 · configuração do projeto

Base `679ab22`. Começar pelo [guia](EQUIPE.md) e pela [visão](VISAO.md).
Conferidos YAML de cinco perfis, TOML de dois, nomes, destinos de delegação, soma dos pontos e diff.
Checkout parcial via conector. Sem execução da suíte do jogo ou ativação dos perfis em sessões reais.
Validar os dois exemplos de leitura do guia antes de depender da delegação. Nenhuma inferência do jogo.
A base já contém o merge do PR #41, posterior ao registro de espera acima.

## Registro preservado do PR #40 (encerrado sem merge em 21/12/2026)

O PR #40 (`db2b1e4`, branch `coord/alpha-fix-01`) registrava a atribuição da #39 ao Codex, já coberta pelo PR #41.
Fato preservado: nas evidências das issues #36 e #37, com complementação do Claude, nenhum P0/P1 foi observado no
fluxo normal offline e três P2 foram consolidados. Esses três P2 originaram a ALPHA.FIX.01 (#39).
