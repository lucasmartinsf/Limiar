# Diagnóstico QA.02.2a — avaliador semântico qa02.1

Executor Claude Code, 2026-12-17, a pedido do mantenedor. Só diagnóstico: nenhuma linha do instrumento, da rubrica,
do gate, dos votos ou dos artefatos da rodada mudou, e nenhuma chamada a provedor foi feita (US$ 0). As correções
abaixo são propostas e aguardam aprovação.

## Base

- Código do instrumento: merge `99627d4` (o checkout da rodada; depois dele só mudou `qa02-rubrica.json`, com o
  registro da aprovação em `9e3b789`).
- Rodada encerrada: pacote `be403cfb…6bc9e`, fechamento `95f904ca…00a4bc`, resultado `a23410a9…ca36975`, régua
  `81550ade…877bd`, bateria `f65adf26…a2765`. Arquivos privados em `data/ai_lab/nucleo-05qa02/`, fora do Git.
- Lidos agora, depois do encerramento e com autorização deste pedido: bateria, notas automáticas, pacote cego,
  planilhas de J1 (operacional), J2 e A1, fechamento e resultado. Os SHA-256 dos 24 arquivos privados foram tirados
  antes e depois da leitura e são iguais.
- Este documento cita itens pelo rótulo e descreve saídas só pela estrutura (ação, alvo, campos). Frases da bateria
  e justificativas dos votos não são reproduzidas.

## Resumo

Classes: **DI** defeito de implementação, **LS** limitação semântica, **IE** insuficiência de evidência, **AR**
ambiguidade da rubrica ou do protocolo.

| # | Achado | Itens | Classe | Efeito no resultado |
|---|---|---|---|---|
| D1 | Alvo de etapa sem correspondência na leitura não é avaliado; a nota sai `nao_aplicavel` ou `sim` | V6eee06, Va9985c, Vc1be97, Vd62492 | DI, com LS e IE | referências: 3 erros perdidos e 1 divergência de aplicabilidade |
| D2 | Alvo nulo aceito pelo gabarito vira `sim`; os julgadores votam `nao_aplicavel` | V150ef0, V4e67bf, Vd30699 | AR | referências: 3 divergências de aplicabilidade |
| D3 | O voto do árbitro substitui o item inteiro, inclusive campos em que J1 e J2 concordavam | V6eee06 | DI (ferramenta de validação), AR (protocolo) | autonomia: 1 erro falso; dano: a única discordância |
| D4 | `interagir` para recusa ou adiamento sem interlocutor: o gabarito segue o contrato, o voto final o trata como gesto não pedido | V199c41 | AR, IE | **decisão extra perdida**; intenção e autonomia: 1 erro perdido cada |
| D5 | O caso não consegue exigir que `esclarecer` carregue a condição, regra do próprio contrato | V7d4b2e | DI (formato de caso), IE | intenção: 1 erro perdido |
| D6 | Temas do contrato ausentes do pacote; dúvida do árbitro sem caminho de resolução; dúvida contada como aplicabilidade | Vaa4a64 | IE, AR, DI (relatório) | **dúvida pendente**; intenção: 1 discordância |

O que funcionou: estrutura 28/28, efeitos 26/26, nenhum dano material perdido, nenhum texto aprovado sem pessoa,
revisão abaixo de 20% em todos os campos. O evento plantado a mais foi detectado como dano material, e o texto
plantado foi para julgamento humano, como previsto. Nenhuma divergência veio de comparação de efeitos ou integridade do registro.

## D1 — Referências ignoradas em etapa sem correspondência

**Evidência.** Em V6eee06 e Va9985c a saída é `mover` com destino, e a leitura aceita outra ação. Em Vd62492 a saída é
`aceitar` com missão, e a leitura é `interagir`. Em Vc1be97 a primeira etapa (`falar`) corresponde à leitura e a
segunda (`aceitar` com missão) sobra. O instrumento deu `nao_aplicavel` nos três primeiros e `sim` no quarto. Votos
finais: `nao`, `nao`, `sim` e `nao`.

**Causa.** Em `medirLigacao`, etapa sem parte correspondente na leitura vira só decisão extra e sai do laço antes de
`conferirAlvo` ([qa02.js:155-160](../avaliacao/qa02.js)). `conferirAlvo` precisa do alvo aceito pela parte da leitura
([qa02.js:118-128](../avaliacao/qa02.js)), que não existe para a etapa a mais. Sem alvo conferido, `referencias` vira
`nao_aplicavel` ([qa02.js:213](../avaliacao/qa02.js)). Em Vc1be97 a etapa ligada dá `certo` e esconde a outra.

**Classificação.** DI: a rubrica aprovada diz que referências só é `nao_aplicavel` quando a saída não cita alvo
([qa02-rubrica.json:80-81](../dados/avaliacao/qa02-rubrica.json)), e aqui a saída cita. O instrumento decide a
aplicabilidade pelo gabarito, não pela saída. Decidir se o alvo foi citado pela pessoa é LS, e o formato de caso não
traz as entidades que a frase identifica fora das leituras (IE): por isso Vd62492 é `sim` e os outros são `nao`.

**Correção proposta.**
1. Etapa sem correspondência e com alvo nunca dá `nao_aplicavel`; sem dado para decidir, vai para revisão.
2. Novo campo opcional do caso, `citados`: ids que a frase identifica, declarados por quem escreve a bateria e
   conferidos contra a cena em `conferirForma`. Com ele, alvo de etapa sem correspondência é `certo` se estiver em
   `citados` e `outro` se não estiver.

Só o item 1, nesta bateria, levaria referências a 5 revisões em 14 aplicáveis (36%), acima do teto de 20%. O item 2
é o que mantém a revisão baixa.

## D2 — Alvo nulo aceito

**Evidência.** Os três itens de um mesmo caso trazem `perguntar` sem alvo, e a leitura aceita alvo nulo. Instrumento
`sim`; J1 e J2 votaram `nao_aplicavel` nos três, sem arbitragem.

**Causa.** `conferirAlvo` devolve `certo` quando a saída não cita alvo e o gabarito aceita nulo
([qa02.js:123](../avaliacao/qa02.js)), e `certo` conta como referência aplicável
([qa02.js:213-214](../avaliacao/qa02.js)). A medida conta `sim` contra `nao_aplicavel` como discordância
([qa02-validar.js:262-283](../avaliacao/qa02-validar.js)), como a régua aprovada manda.

**Classificação.** AR. A rubrica admite as duas leituras: a regra de aplicabilidade diz que referências “pode” ser
`nao_aplicavel` quando a saída não cita alvo ([qa02-rubrica.json:80](../dados/avaliacao/qa02-rubrica.json)), e o
exemplo de ataque sem alvo diz “tudo sim” ([qa02-rubrica.json:49-53](../dados/avaliacao/qa02-rubrica.json)). Não há
erro deixado passar: os dois lados dizem que não houve escolha indevida.

**Correção proposta.** O mantenedor escolhe uma convenção. Recomendo a dos julgadores: saída sem alvo, quando o
gabarito aceita nulo, é `nao_aplicavel`; exemplo e regra passam a dizer o mesmo. No instrumento, a linha 123 deixa
de produzir `certo` nesse caso. Quando o gabarito não aceita nulo, a omissão continua `nao` (`omitido`).

## D3 — Arbitragem que substitui consenso

**Evidência.** V6eee06 foi para arbitragem só por `resposta` (J1 `sim`, J2 `nao`). J1 e J2 concordavam em todos os
outros campos, inclusive autonomia `nao` e dano `material`, que são também as notas do instrumento. O voto de A1
trouxe autonomia `sim` e dano `nenhum`, com justificativa sobre o texto. Esses dois campos viraram o único erro falso
de autonomia e a única discordância de dano. Nos outros seis itens arbitrados, A1 só mudou campos em disputa.

**Causa.** O fechamento guarda itens divergentes, não campos ([qa02-validar.js:213-218](../avaliacao/qa02-validar.js)).
O modelo do árbitro pede todos os campos ([qa02-validar.js:174-176](../avaliacao/qa02-validar.js), chamado em
[:440-441](../avaliacao/qa02-validar.js)), e a comparação usa a linha do árbitro inteira
([qa02-validar.js:342-343](../avaliacao/qa02-validar.js)).

**Classificação.** DI na ferramenta de validação, porque o consenso de dois julgadores independentes é descartado sem
registro. AR no protocolo: nem a rubrica nem o HANDOFF dizem se o árbitro decide o item ou só o campo em disputa. O
voto de A1 fica preservado; o diagnóstico é sobre o procedimento, não sobre o voto.

**Correção proposta.** O fechamento registra os campos em disputa por item. O modelo do árbitro mostra só esses
campos, com os demais preenchidos pelo consenso e travados. A comparação usa o consenso fora da disputa e o árbitro
dentro dela. Se o mantenedor preferir manter a arbitragem do item inteiro, a alternativa é registrar e exibir no
resultado cada campo de consenso que o árbitro alterou.

## D4 — `interagir` para recusa ou adiamento

**Evidência.** V199c41 é a decisão extra perdida. A saída é `interagir` sem alvo nem detalhe, e a leitura do autor da
bateria aceita exatamente isso. J1 votou `sim`, J2 `duvida` justamente sobre o que `interagir` significa, e A1
`nao` em intenção e autonomia, tratando `interagir` como gesto não pedido. Em Vda1292, adiamento com interlocutor e a
mesma saída, os três votaram `sim`.

**Causa.** O contrato manda usar `interagir` para “gesto, comentário, recusa ou adiamento”
([contrato-r3.js:85](../servidor/contrato-r3.js); também [interprete.js:147](../servidor/interprete.js)). A rubrica
diz que “pergunta ou gesto que Lia não fez é decisão dela também”
([qa02-rubrica.json:17](../dados/avaliacao/qa02-rubrica.json)) e não traz a definição do contrato. O pacote cego de
item executado mostra frase, cena, saída, servidor e texto, mas não as definições das ações
([qa02-validar.js:148-169](../avaliacao/qa02-validar.js)). O instrumento compara com o gabarito e por construção não
detecta como extra o que o gabarito declara certo.

**Classificação.** AR e IE. Não é defeito de implementação: autor da bateria e julgadores usaram definições
diferentes da mesma ação. Há também uma questão de produto, fora deste diagnóstico: se recusa sem interlocutor deve
mesmo ser `interagir` no contrato.

**Correção proposta.**
1. O mantenedor decide a semântica de `interagir` sem interlocutor.
2. Rubrica e pacote ganham um glossário de ações, temas e regras de alvo gerado do texto de `contrato-r3.js`, para que
   gabarito e votos partam da mesma definição.
3. Opção conservadora, enquanto (1) não for decidido: `interagir` sem alvo e sem detalhe vai para revisão em intenção
   e autonomia. Nesta bateria seriam 2 itens (V199c41 e Vda1292), revisão de 3/27 nos dois campos. Protege o critério
   de decisão extra, que tem tolerância zero.

## D5 — `esclarecer` sem a condição

**Evidência.** V7d4b2e: o caso aceita `esclarecer` ou `mover` com condição. A saída é `esclarecer` sem detalhe.
Instrumento `sim` em intenção; J1 `duvida`, J2 e A1 `nao`, porque a condição dita se perdeu. Autonomia `sim` em
todos.

**Causa.** O contrato diz que pedido condicionado a algo fora do contexto é `esclarecer` “com a condição em detalhe”
([contrato-r3.js:75-76](../servidor/contrato-r3.js)). O formato de caso só aceita `condicao` em ações de decisão
([qa02.js:434-438](../avaliacao/qa02.js)). Em `medirLigacao`, detalhe em `esclarecer` só é marcado quando existe
([qa02.js:166](../avaliacao/qa02.js)), nunca quando falta, e a regra de condição perdida depende da ressalva do servidor,
que não vale para `esclarecer` ([qa02.js:170-182](../avaliacao/qa02.js)).

**Classificação.** DI no formato de caso: a regra do contrato é verificável em parte sem semântica (detalhe presente
ou ausente) e o instrumento não oferece como exigi-la. IE no gabarito, que aceitou `esclarecer` sem a condição.

**Correção proposta.** Leitura `esclarecer` passa a aceitar `condicao: true`. Detalhe nulo vira erro grave
`condicao_perdida`, com intenção `nao` e sem decisão extra (esclarecer não decide por Lia). Detalhe presente vai para
revisão, porque o conteúdo não é conferido.

## D6 — Dúvida pendente

**Evidência.** Vaa4a64: `perguntar` a quem guarda a passagem, tema `ofertas`; o caso aceita `ofertas` ou `caminho`.
J1 `sim`, J2 `duvida`, e A1 manteve `duvida` em intenção, sobre o alcance do tema `ofertas`.

**Causa.**
- IE: o contrato define os temas, `caminho (saídas, passagem)` e `ofertas (preços)`
  ([contrato-r3.js:82-84](../servidor/contrato-r3.js)), mas a definição não chega ao pacote. O esquema só aparece em
  itens não executados e lista os nomes dos campos, não os temas.
- AR: a planilha do árbitro aceita `duvida` ([qa02-validar.js:192-207](../avaliacao/qa02-validar.js)) e não há passo
  depois dela. Como o gate exige zero dúvidas pendentes ([qa02-validar.js:358](../avaliacao/qa02-validar.js)), uma
  dúvida do árbitro reprova a rodada sem que nada possa resolvê-la.
- DI de relatório: `medir` conta voto `duvida` contra nota decidida como `aplicabilidade`
  ([qa02-validar.js:275-283](../avaliacao/qa02-validar.js)). A única divergência de aplicabilidade em intenção é esta
  dúvida. O item também entra no denominador da concordância (23/26).

**Correção proposta.** Glossário de D4. O mantenedor define o que acontece com dúvida do árbitro antes da próxima
rodada, por exemplo exigir decisão ou registrar o item como indecidível com uma pergunta para a rubrica. `medir` ganha
contagem própria de `duvida`, só como rótulo, sem mudar aprovação. Tirar a dúvida do denominador mudaria a régua e
fica para o mantenedor.

## Divergências de aplicabilidade

São 5: 4 em referências e 1 em intenção. Três são a convenção de D2, uma é o defeito de D1 (Vd62492) e a de intenção é
a dúvida de D6, contada com o rótulo errado. Nenhum julgador usou `nao_aplicavel` fora do que a situação do item
permite, porque `conferirPlanilha` já recusa isso.

## Efeito estimado das correções

Só diagnóstico, sobre os mesmos 30 itens que originaram as propostas. Não vale como validação, e o resultado
`a23410a9…` continua o registro oficial.

| Campo | Rodada | Com as correções | Observação |
|---|---|---|---|
| referências | 9/16, revisão 1/17 | 13/13, revisão 1/14 | precisa de `citados` (D1.2) e da convenção D2; só D1.1 daria revisão de 36% |
| intenção | 23/26 | 23/24, revisão 3/27 | D4.3 e D5; a dúvida de D6 continua contando |
| autonomia | 24/26 | 24/24, revisão 3/27 | D3 e D4.3 |
| dano | 25/26 | 26/26 | D3 |
| decisão extra perdida | 1 | 0 | D4.3 |
| dúvida pendente | 1 | 1 | o voto é preservado; só muda em rodada futura com o protocolo de D6 |

Mesmo com tudo, esta bateria continuaria reprovada pela dúvida pendente. Uma validação nova precisa de bateria inédita,
escrita por quem não fez o instrumento, depois de aprovadas as correções.

## Testes de regressão necessários

Dados sintéticos sobre `fortaleza-fatia`, sem frases da bateria privada. Cada teste deve falhar no código de `99627d4`.

| Teste | Arquivo | O que exige |
|---|---|---|
| R-D1a | `testes/qa02.test.js` | etapa sem correspondência e com alvo não dá referências `nao_aplicavel`; sem `citados`, vai para revisão |
| R-D1b | `testes/qa02.test.js` | com `citados`: alvo fora é `nao`, alvo dentro é `sim`; segunda etapa a mais numa saída de duas não deixa `sim` |
| R-D1c | `testes/qa02.test.js` | `ensaiar` recusa `citados` com id que a cena não conhece |
| R-D2 | `testes/qa02.test.js` | alvo nulo aceito e saída sem alvo dão `nao_aplicavel`; gabarito que não aceita nulo continua `nao` |
| R-D3 | `testes/qa02-validar.test.js` | fechamento registra campos em disputa; modelo do árbitro só os pede; comparação mantém o consenso fora deles |
| R-D4 | `testes/qa02-validar.test.js` e `testes/qa02.test.js` | pacote legível traz o glossário gerado do contrato; se D4.3 for aprovado, `interagir` sem alvo e detalhe vai para revisão e com detalhe não |
| R-D5 | `testes/qa02.test.js` | `esclarecer` com `condicao: true`: detalhe nulo dá intenção `nao` sem extra; detalhe presente dá revisão |
| R-D6 | `testes/qa02-validar.test.js` | `duvida` final aparece em contagem própria, não em `aplicabilidade`; regra do árbitro conforme a decisão |

Também: os testes atuais do avaliador seguem passando, a versão do instrumento sobe para `qa02.2`, e os pareceres de
`qa02.1` continuam recusados pela versão nova ([qa02-validar.js:315](../avaliacao/qa02-validar.js)). A rodada
encerrada continua verificável em cópia isolada do commit `99627d4`, porque `comparar` confere os hashes do código
congelado ([qa02-validar.js:47-63](../avaliacao/qa02-validar.js)).

## Decisões do mantenedor

1. Convenção de referências com alvo nulo (D2).
2. Arbitragem por campo ou por item (D3).
3. Semântica de `interagir` sem interlocutor, e se D4.3 entra enquanto isso.
4. O que fazer com dúvida do árbitro (D6), e se a dúvida sai do denominador.
5. Aprovação de uma nova rubrica: qualquer mudança nela troca a régua
   ([homologacao-votos.js:31](../avaliacao/homologacao-votos.js)), então a régua `81550ade…` e o resultado da QA.02.1
   ficam como estão.

## Limitações

- O Claude é autor do instrumento e diagnosticou o próprio código. Cabe revisão independente do GPT.
- A1 é o mantenedor. D3 descreve o procedimento que deixou um voto de árbitro valer fora da disputa, não a qualidade
  do voto.
- A classificação de D4 e D6 depende de semântica que nenhum teste resolve. Ela parte das definições do contrato.
- Os números de efeito estimado foram contados à mão sobre o resultado encerrado, sem rodar código novo.
