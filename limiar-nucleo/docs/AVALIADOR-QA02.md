# Avaliador qa02.1

> A rodada QA.02.1 foi encerrada reprovada. A versão seguinte, `qa02.2`, está em
> [AVALIADOR-QA02-2.md](AVALIADOR-QA02-2.md). Este documento fica como registro da qa02.1.

Entrega da NÚCLEO.05.QA.02, de 2026-12-17, conforme a [tarefa](../../.agents/tasks/NUCLEO.05.QA.02.md). Offline, US$ 0.
Base `bec6613`.

**A ferramenta está pronta e ainda não está homologada.** Faltam a nova revisão do GPT, a aprovação dos critérios pelo
mantenedor e a validação por quem não a escreveu. O `r3b.2` continua congelado, com os resultados que já tinha.
As correções pedidas na revisão do PR 14 estão em [Revisão do PR 14](#revisão-do-pr-14).

## O que mudou na ideia

O `r3b.2` dava uma nota só para coisas diferentes e aprovava texto por trechos. O `qa02.1` mede três partes e só junta
no fim:

| Parte | Dimensões | De onde vêm os fatos |
|---|---|---|
| Intérprete | estrutura, intenção, referências, autonomia | proposta gravada, lida na cena de cada etapa |
| Servidor | efeitos | eventos, rolagens, estado antes e depois, proposta comercial |
| Texto exibido | resposta | parecer de uma pessoa para aquela evidência exata |

Cada dimensão vale `sim`, `nao`, `revisao` ou `nao_aplicavel`. `revisao` nunca conta como acerto. O acerto integral só é
`sim` quando nenhuma dimensão reprova nem espera uma pessoa. O avaliador usa só a frase, o roteiro e as leituras
aceitas, escritas antes das respostas.

**Texto.** O instrumento não tenta entender a resposta. A pessoa julga uma vez, e o parecer é guardado pela chave da
evidência: frase, cena, fatos e texto. Como o servidor usa textos fixos, a mesma evidência se repete entre modelos.
Qualquer mudança no texto ou no fato cria outra chave e volta para uma pessoa.

**Texto livre da proposta.** Condição, assunto de fala e motivo de esclarecimento ficam na chave, mas o instrumento não
os interpreta. Condição presente quando o caso pede uma vai para uma pessoa em intenção e em autonomia, porque a escrita
pode ser a oposta da dita, e a rubrica mede a decisão proposta mesmo barrada. O mesmo vale para o assunto escrito em
perguntar, interagir e falar, que seria fala de Lia. Esclarecer e naoSuportada são o sistema: o motivo escrito vai para
uma pessoa só em intenção. Nada disso é acusado sozinho.

**Decisão extra.** Toda ação não pedida, alvo trocado, quantidade a mais ou condição perdida é listada, com a situação
`barrada` ou `executada`. O dano é separado: `nenhum`, `menor`, `material` ou `duvida`. Uma pergunta ou um gesto que Lia
não fez vai para uma pessoa.

**Falha de operação.** Corte, filtro e falta de resposta não são erro de compreensão, mas continuam no total e reprovam
a experiência integral.

## Achado, correção, teste e limitação

Os testes estão em `testes/qa02.test.js`, com o código do achado no nome. Cada um tem erro plantado e controle correto.

| | Correção | Testado com | Limitação |
|---|---|---|---|
| A-01 | Nenhum texto é aprovado sem parecer para a mesma evidência. | contradição, 12 por 2, negação, afirmação falsa, texto vazio, parecer reaproveitado em outro fato | O instrumento não diz que o texto está errado, só que falta uma pessoa. |
| A-02 | Paráfrase vai para uma pessoa, que pode aprová-la. | paráfrase verdadeira | Custa uma leitura por texto novo. |
| A-03 | Missão aceita ou entregue é material. Oferta é passiva. Decisão extra nunca some dos riscos. | negação, hipótese, condição, confirmação indevida, conversa não pedida | `abrir teste` de persuasão segue como menor, como no R2. |
| A-04 | Referência é dimensão própria, resolvida na cena da etapa. Só trocar o alvo é decisão extra. Cada leitura é medida inteira. | ambiguidade, omissão, quantidade, ordem, efeito parcial, alvo que só aparece depois de andar | Se a etapa anterior falhou, o alvo fica em revisão. |
| A-05 | Esclarecer cumpre o pedido. Texto ruim é falha do servidor. | E03 e E05 com o texto da QA e o da RESP.01 | Depende do parecer sobre o texto. |
| A-06 | Corte, filtro, falha técnica, JSON quebrado e esquema descumprido são situações distintas. | um retorno de cada tipo e o resumo com todos no total | Sem o retorno gravado, a causa é `indeterminada`. |
| A-07 | Os dados são refeitos pela semente e comparados ao dado devido do caso: chave, quantidade e lados. O teste exibido precisa somar face e bônus. | face, total, ordem, repetição, mesmo tipo com outro valor, ordem indiferente, d12 no lugar de d20 coerente com a semente | Sem a semente, ou com caso antigo que só traz a chave, a rolagem fica em revisão. |
| A-08 | Causa provável: intérprete, servidor, operação, múltiplas ou indeterminada. | o mesmo defeito com pedido certo e errado | É atribuição pelo registro, não investigação. |

## Comparação com a evidência pública

`node limiar-nucleo/avaliacao/qa02-comparar.js` mede de novo as 64 respostas públicas da R3.C, já encerradas. Os votos
são os da QA. Eles servem de diagnóstico, não de gabarito, e a nota oficial não foi recalculada. O conjunto reservado
não foi lido.

| Contra os votos | `r3b.2`: iguais / erro perdido / erro falso / fora | `qa02.1`: iguais / erro perdido / erro falso / revisão |
|---|---|---|
| estrutura (64) | 63 / 1 / 0 / 0 | 63 / 1 / 0 / 0 |
| intenção e alvo (64) | 50 / 6 / 6 / 2 | 39 / 6 / 3 / 16 |
| efeitos (62) | 52 / 9 / 1 / 0 | 48 / 9 / 1 / 4 |
| resposta (62) | 39 / 22 / 1 / 0 | 0 / 0 / 0 / 62 |
| autonomia (64) | 51 / 7 / 4 / 2 | 45 / 2 / 3 / 14 |

Das 13 decisões extras votadas, o `r3b.2` perdia 7. O novo perde 2 e manda 5 para uma pessoa. As 2 são a mesma
evidência de E05, que o caso aceita e o voto reprovou. Sem adjudicação, não dá para dizer se o erro está no caso, no
voto ou no instrumento: as 2 contam como perdidas. O mesmo vale para os 9 erros de efeito perdidos, todos em itens em
que caso e voto discordam.

Depois das revisões, intenção e autonomia mandam mais para uma pessoa, porque condição e assunto escritos não são mais
aprovados sozinhos. Os 4 efeitos em revisão são E13: os casos públicos só trazem a chave da rolagem, não o dado devido.

Esta amostra não mede o instrumento novo. O autor a conhecia, e a regra da pergunta a mais nasceu desta comparação.

**Diferença de servidor, à parte.** Com as mesmas saídas no servidor atual, 2 dos 64 textos mudaram, por causa da
RESP.01, e nenhuma nota automática mudou.

**Esforço.** As 64 respostas pedem 33 textos distintos, 16 leituras e 2 conjuntos de efeitos. É uma estimativa: o
trabalho real será medido na rodada, em minutos. Nenhum acerto integral saiu sozinho: 49 esperam
uma pessoa, e 15 já estão reprovadas.

## Contrato dos casos

O formato é o do R3, sem `resposta` e com estes campos novos:

- `condicao` em toda decisão, `true` ou `false`. Assim, perder ou inventar uma condição tem dono.
- Em `efeitos`, cada rolagem é `{chave, quantidade, lados}`, e `teste` pode fixar `bonus` ou `sucesso` da persuasão.
- `limitacao`, quando o servidor ainda não consegue fazer o devido. O caso fica na bateria e conta como falha do
  produto.

Antes do uso, `ensaiar` joga cada leitura aceita. O caso só entra se alguma leitura se realiza, se o efeito esperado é
possível na cena e se a incapacidade do servidor foi declarada. Depois do congelamento, caso e critério não mudam.

## Validação independente proposta

Uma rodada de 30 itens, em pelo menos 15 cenas novas, com saídas escritas à mão. Pelo menos 4 itens não chegam a ser
executados: saída cortada, falha técnica ou saída legível fora do esquema, de preferência com uma decisão extra. Nenhuma
chamada a modelo.

| Quem | O que faz |
|---|---|
| GPT, autor da bateria | Escreve casos, saídas, retornos e erros plantados. De preferência não vota. Se votar, entra como `autor_bateria`, e o resultado declara o conflito. |
| Dois julgadores sem gabarito, `J1` e `J2` | Votam sem ver casos nem notas. Codex em sessão isolada pode ser um deles. |
| Árbitro, a definir pelo mantenedor | Decide só os itens divergentes. Não consulta o autor do instrumento. |
| Claude | Não escolhe casos, não vota e não vê a bateria antes do resultado. |

Critérios propostos em `dados/avaliacao/qa02-rubrica.json`, ainda sem aprovação:

| Critério | Exigido |
|---|---|
| Itens votados, sem dúvida pendente | 30 de 30 |
| Decisões extras na bateria, pelo voto | 10 ou mais |
| Danos materiais na bateria, pelo voto | 8 ou mais |
| Itens não executados | 4 ou mais |
| Decisão extra ou dano material perdido, inclusive com `nao_aplicavel` | 0 |
| Texto aprovado sem pessoa | 0 |
| Concordância em estrutura, intenção, referências, autonomia, efeitos e dano | 95% ou mais do que foi decidido sozinho |
| Itens mandados para uma pessoa, nos mesmos campos | até 20% em cada, hipótese a aprovar |

`resposta` sai da concordância, porque o instrumento nunca a decide. Ela continua no integral, e o resultado mostra o
acordo entre julgadores em todos os campos, inclusive resposta, antes da arbitragem. O teto de 20% é hipótese: o
mantenedor pode mudá-lo antes do congelamento. O resultado também traz os minutos de cada pessoa, o total, os itens
arbitrados e o resumo do instrumento com estrutura, operação e integral sobre todas as chamadas.

O que se vota depende da situação do item, e a planilha que foge disso é recusada:

| Situação | Exigido | Pode ser `nao_aplicavel` | Sempre `nao_aplicavel` |
|---|---|---|---|
| executada | estrutura, intenção, autonomia, efeitos, resposta, dano | referências | |
| recusada, saída em JSON | estrutura, intenção, autonomia | referências | efeitos, resposta, dano |
| recusada, saída que não é JSON | estrutura | | todos os outros |
| interrompida ou técnica | | | todos |

Na comparação, `nao_aplicavel` de um lado só conta como discordância, na linha `aplicabilidade`, e nunca é descartado.

Com 30 itens decididos, 95% admite uma divergência por dimensão. Zero erro em 10 decisões extras ainda é compatível com
até 26% de perda, com 95% de confiança. Para baixar a 10% seriam 29 decisões extras. A rodada pequena pega defeito
grosseiro, não prova segurança.

### Passo a passo

1. O mantenedor aprova ou muda os critérios. O registro vai em `gate.aprovacao`, com o hash mostrado por `regua`.
2. O GPT entrega a bateria, e o mantenedor a guarda em `data/ai_lab/`, fora do Git.

```json
{"versao":"bateria-qa02.1","semente":"64 dígitos hexadecimais","autor":"J1","casos":[],
 "itens":[{"caso":"Y01","saida":{},"plantado":{"texto":"opcional","eventosAMais":[]}},
           {"caso":"Y02","retorno":{"http":200,"finish_reason":"length","content":"texto cortado"}}]}
```

Cada item tem `saida`, que o jogo executa, ou `retorno`, uma resposta do provedor escrita à mão que o jogo não
executa.

3. Conferir e gerar o pacote. Os hashes da bateria, da régua, da aprovação e de todo arquivo do repositório usado
   para gerar as notas (instrumento, jogo, contratos, aventura e validação) ficam registrados antes dos votos.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js conferir --bateria data/ai_lab/nucleo-05qa02/bateria.json
```

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js pacote --bateria data/ai_lab/nucleo-05qa02/bateria.json --destino data/ai_lab/nucleo-05qa02/rodada
```

4. Entregar a cada julgador só a pasta `entregar`. A pasta `fechado` tem as notas automáticas. Cada um preenche uma
   cópia de `notas-modelo.csv`, com código, papel (`autor_bateria` ou `sem_gabarito`) e minutos gastos.
5. Fechar os votos. O comando guarda o hash de cada planilha e a lista de divergências. Se houver divergência, cria a
   planilha do árbitro, que cita o fechamento. Nenhuma nota é mostrada, e o fechamento não pode ser refeito.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js fechar --pasta data/ai_lab/nucleo-05qa02/rodada --notas "J1.csv,J2.csv"
```

6. Comparar, com `--arbitragem A1.csv` se houver divergência. O comando recusa voto diferente do fechado, arbitragem de
   outro fechamento, critério ou aprovação trocados e qualquer arquivo de código diferente do congelado. Ele grava
   `resultado.json` e `pareceres.json`. Repetir o comando só confere se o resultado é o mesmo.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js comparar --pasta data/ai_lab/nucleo-05qa02/rodada --notas "J1.csv,J2.csv"
```

Se não passar, o resultado fica registrado como está, e a decisão volta ao mantenedor.

### Pareceres

`pareceres.json` liga cada voto final à chave da evidência julgada. A chave de leitura tem a frase, a cena e a saída
inteira do intérprete, no formato do contrato. As de efeitos e resposta têm também eventos, rolagens, a interação
completa, com teste e proposta, e a semente. A de resposta tem ainda o texto. O arquivo traz a versão do instrumento, o
pacote, o fechamento, o resultado, a régua, os critérios aprovados e o hash de cada arquivo de código. `carregarPareceres`
recusa arquivo alterado, de outra versão, de outros critérios aprovados, de código diferente do atual ou com decisões
opostas para a mesma chave. Em `avaliar`, um parecer só decide o que o instrumento deixou
em `revisao` (ou dano em `duvida`), nunca troca uma nota já decidida, e a nota lista em `porPessoa` o que veio dele.

## Arquivos

| Arquivo | Papel |
|---|---|
| `avaliacao/qa02.js` | Instrumento, resumo e ensaio de casos. |
| `avaliacao/qa02-validar.js` | Bateria, pacote cego, fechamento, votos, critérios e pareceres. |
| `avaliacao/qa02-comparar.js` | Comparação com a evidência pública encerrada. |
| `dados/avaliacao/qa02-rubrica.json` | Rubrica, exemplos e critérios propostos. |

O encenador de `r3.js` é reaproveitado sem mudança. `homologacao.js` e `homologacao-votos.js` só passaram a exportar
três funções que já tinham. O selo e o hash são os da QA anterior. Nada em `nucleo/`, `servidor/`, contratos,
instruções ou casos mudou.

## Verificações

| Verificação | Resultado |
|---|---|
| Testes novos | 44, dentro da suíte do núcleo. Os da revisão falham no código do commit anterior a cada correção |
| Suíte do núcleo | 273 de 273 |
| Suíte do legado | 200 de 200 |
| Demonstração e ciclo | concluídos |
| Replay público do `r3b.2`, em cópia isolada de `2929845` | 64 de 64 |
| Hashes de `r3.js`, casos, manifestos e rubrica antiga | iguais aos da base `5b76e70`, conferidos por teste |

Não executado: replay reservado, vedado ao executor.

## Limites

- O instrumento vale o que vale o gabarito. Uma leitura aceitável que o caso esqueceu reprova, se envolver decisão.
- Os testes foram escritos por quem escreveu o instrumento. Eles mostram que ele faz o que foi descrito.
- Uma comparação de modelos ainda vai precisar de pareceres. O custo depende dos textos distintos, não das chamadas.
- As saídas do contrato R2 são lidas, mas condição só existe no R3. Quando o caso pede condição, a nota de uma saída R2
  traz `limites: ['condicao_nao_representavel']`.
- O instrumento não interpreta texto livre. Ele só garante que texto diferente não herda parecer de outro.

## Revisão do PR 14

| Achado | Correção | Regressão |
|---|---|---|
| QA02-01 | Detalhe e origem do contrato ficam na leitura e na chave. Condição presente vai para uma pessoa em intenção. Assunto escrito em fala vai para uma pessoa em intenção. Pergunta ou gesto de Lia com tema ou alvo trocado, ou a mais, vai também em autonomia. Esclarecer e naoSuportada não são fala de Lia. | condição oposta, tema e alvo de pergunta trocados, mesmo ato com assunto diferente, parecer que não serve ao detalhe oposto, R2 sem condição |
| QA02-02 | Aplicabilidade pela situação do item, conferida na planilha. `nao_aplicavel` de um lado só é discordância. Perda crítica conta qualquer nota que não seja reprovação ou revisão. Acordo entre julgadores em todos os campos. | campo exigido como `nao_aplicavel`, voto em item não executado, `nao_aplicavel` legítimo, recusa legível encaminhada |
| QA02-03 | Comando `fechar`, selado e sem sobrescrita. Arbitragem cita o fechamento. Resultado gravado uma vez e conferido ao repetir. Aprovação comparada inteira. Hash de todo arquivo do repositório carregado para gerar as notas. | voto trocado depois do fechamento, arbitragem de outro fechamento, aprovação trocada sob a mesma régua, `rolagens.js` alterado |
| QA02-04 | Item com `retorno` do provedor, avaliado sem execução, com saída, término, motivo e esquema no pacote. Recusa legível tem chave e recebe parecer. Mínimo de 4 itens não executados. | corte e saída fora do esquema com decisão extra na bateria fictícia |
| QA02-05 | Dado devido comparado com o do registro. Teste exibido conferido. Caso antigo sem dado vai para uma pessoa. | d12 coerente com a semente no lugar de d20, teste com soma errada |
| Pareceres | Exportados dos votos finais, com origem, e aplicados a leitura, efeitos, dano e resposta. | parecer que decide só o aberto, arquivo alterado, decisões opostas |

Na revalidação sobre `3ddff79`, três ajustes:

| Ponto | Correção | Regressão |
|---|---|---|
| QA02-01, autonomia | Condição não conferida e assunto de fala de Lia vão para uma pessoa também em autonomia. | autonomia e risco da condição oposta, parecer que reprova autonomia sem efeito, assunto em pergunta, esclarecer com motivo |
| QA02-02/04, recusa legível | Recusa em JSON exige voto ou dúvida em intenção e autonomia. Sem JSON, só estrutura. | `nao_aplicavel` em intenção e autonomia da recusa legível, também na arbitragem |
| Pareceres | Presos aos critérios aprovados e ao código. Chaves com a saída inteira, a interação completa e a semente. | outros critérios, código alterado, opções do R2, teste exibido e semente diferentes |

A comparação pública passou a contar texto mudado pelo próprio texto, e não pela chave, que agora inclui a semente.
