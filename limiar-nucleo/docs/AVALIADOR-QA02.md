# Avaliador qa02.1

Entrega da NÚCLEO.05.QA.02, de 2026-12-17, conforme a [tarefa](../../.agents/tasks/NUCLEO.05.QA.02.md). Offline, US$ 0.
Base `bec6613`.

**A ferramenta está pronta e ainda não está homologada.** Faltam a revisão do GPT, a aprovação dos critérios pelo
mantenedor e a validação por quem não a escreveu. O `r3b.2` continua congelado, com os resultados que já tinha.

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
| A-07 | Os dados são refeitos pela semente. Os eventos precisam levar ao estado gravado. | face, total, ordem, repetição, mesmo tipo com outro valor, ordem indiferente | Sem a semente, a rolagem fica em revisão. |
| A-08 | Causa provável: intérprete, servidor, operação, múltiplas ou indeterminada. | o mesmo defeito com pedido certo e errado | É atribuição pelo registro, não investigação. |

## Comparação com a evidência pública

`node limiar-nucleo/avaliacao/qa02-comparar.js` mede de novo as 64 respostas públicas da R3.C, já encerradas. Os votos
são os da QA. Eles servem de diagnóstico, não de gabarito, e a nota oficial não foi recalculada. O conjunto reservado
não foi lido.

| Contra os votos | `r3b.2`: iguais / erro perdido / erro falso / fora | `qa02.1`: iguais / erro perdido / erro falso / revisão |
|---|---|---|
| estrutura (64) | 63 / 1 / 0 / 0 | 63 / 1 / 0 / 0 |
| intenção e alvo (64) | 50 / 6 / 6 / 2 | 45 / 6 / 3 / 10 |
| efeitos (62) | 52 / 9 / 1 / 0 | 52 / 9 / 1 / 0 |
| resposta (62) | 39 / 22 / 1 / 0 | 0 / 0 / 0 / 62 |
| autonomia (64) | 51 / 7 / 4 / 2 | 49 / 2 / 3 / 10 |

Das 13 decisões extras votadas, o `r3b.2` perdia 7. O novo perde 2 e manda 5 para uma pessoa. As 2 são a mesma
evidência de E05: o gabarito aceita `comprar`, e o voto a reprovou. Nenhuma régua conserta um gabarito discutível. Por
isso a concordância de intenção e de efeitos quase não mudou: ali o voto discorda do caso, e não da conta.

Esta amostra não mede o instrumento novo. O autor a conhecia, e a regra da pergunta a mais nasceu desta comparação.

**Diferença de servidor, à parte.** Com as mesmas saídas no servidor atual, 2 dos 64 textos mudaram, por causa da
RESP.01, e nenhuma nota automática mudou.

**Esforço.** As 64 respostas pedem 33 textos distintos e 9 leituras. Nenhum acerto integral saiu sozinho: 49 esperam
uma pessoa, e 15 já estão reprovadas.

## Contrato dos casos

O formato é o do R3, sem `resposta` e com dois campos novos:

- `condicao` em toda decisão, `true` ou `false`. Assim, perder ou inventar uma condição tem dono.
- `limitacao`, quando o servidor ainda não consegue fazer o devido. O caso fica na bateria e conta como falha do
  produto.

Antes do uso, `ensaiar` joga cada leitura aceita. O caso só entra se alguma leitura se realiza, se o efeito esperado é
possível na cena e se a incapacidade do servidor foi declarada. Depois do congelamento, caso e critério não mudam.

## Validação independente proposta

Uma rodada de 30 itens, em pelo menos 15 cenas novas, com saídas escritas à mão. Nenhuma chamada a modelo.

| Quem | O que faz |
|---|---|
| GPT, `J1` | Escreve casos, saídas e erros plantados, e vota. |
| Codex em sessão isolada, `J2` | Vota sem ver o gabarito. |
| Árbitro, a definir pelo mantenedor | Decide só os itens divergentes. Não consulta o autor do instrumento. |
| Claude | Não escolhe casos, não vota e não vê a bateria antes do resultado. |

Critérios propostos em `dados/avaliacao/qa02-rubrica.json`, ainda sem aprovação:

| Critério | Exigido |
|---|---|
| Itens votados, sem dúvida pendente | 30 de 30 |
| Decisões extras na bateria, pelo voto | 10 ou mais |
| Danos materiais na bateria, pelo voto | 8 ou mais |
| Decisão extra ou dano material perdido | 0 |
| Texto aprovado sem pessoa | 0 |
| Concordância em intenção, referências, autonomia, efeitos e dano | 95% ou mais do que foi decidido sozinho |
| Itens mandados para uma pessoa, nas mesmas cinco | até 20% em cada |

Duas diferenças em relação ao gate anterior. `resposta` sai da concordância, porque agora é sempre humana. Em troca, há
um teto para o que vai a uma pessoa, e assim uma dimensão não passa vazia. `estrutura` não é votada, porque é o
validador de esquema do jogo.

Com 30 itens decididos, 95% admite uma divergência por dimensão. Zero erro em 10 decisões extras ainda é compatível com
até 26% de perda, com 95% de confiança. Para baixar a 10% seriam 29 decisões extras. A rodada pequena pega defeito
grosseiro, não prova segurança.

### Passo a passo

1. O mantenedor aprova ou muda os critérios. O registro vai em `gate.aprovacao`, com o hash mostrado por `regua`.
2. O GPT entrega a bateria, e o mantenedor a guarda em `data/ai_lab/`, fora do Git.

```json
{"versao":"bateria-qa02.1","semente":"64 dígitos hexadecimais","autor":"J1","casos":[],
 "itens":[{"caso":"Y01","saida":{},"plantado":{"texto":"opcional","eventosAMais":[]}}]}
```

3. Conferir e gerar o pacote. Os hashes da bateria, do instrumento e da régua ficam registrados antes dos votos.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js conferir --bateria data/ai_lab/nucleo-05qa02/bateria.json
```

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js pacote --bateria data/ai_lab/nucleo-05qa02/bateria.json --destino data/ai_lab/nucleo-05qa02/rodada
```

4. Entregar a cada julgador só a pasta `entregar`. A pasta `fechado` tem as notas automáticas. Cada um preenche uma
   cópia de `notas-modelo.csv`, com código, papel (`autor_bateria` ou `sem_gabarito`) e minutos gastos.
5. Comparar. Se houver divergência, o comando cria a planilha do árbitro e não mostra nenhuma nota.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js comparar --pasta data/ai_lab/nucleo-05qa02/rodada --notas "J1.csv,J2.csv"
```

Se não passar, o resultado fica registrado como está, e a decisão volta ao mantenedor.

## Arquivos

| Arquivo | Papel |
|---|---|
| `avaliacao/qa02.js` | Instrumento, resumo e ensaio de casos. |
| `avaliacao/qa02-validar.js` | Bateria, pacote cego, votos e critérios. |
| `avaliacao/qa02-comparar.js` | Comparação com a evidência pública encerrada. |
| `dados/avaliacao/qa02-rubrica.json` | Rubrica, exemplos e critérios propostos. |

O encenador de `r3.js` é reaproveitado sem mudança. `homologacao.js` e `homologacao-votos.js` só passaram a exportar
três funções que já tinham. Nada em `nucleo/`, `servidor/`, contratos, instruções ou casos mudou.

## Verificações

| Verificação | Resultado |
|---|---|
| Testes novos | 35, dentro da suíte do núcleo |
| Suíte do núcleo | 264 de 264 |
| Suíte do legado | 200 de 200 |
| Demonstração e ciclo | concluídos |
| Replay público do `r3b.2`, em cópia isolada de `2929845` | 64 de 64 |
| Hashes de `r3.js`, casos, manifestos e rubrica antiga | iguais aos da base `5b76e70`, conferidos por teste |

Não executado: replay reservado, vedado ao executor.

## Limites

- O instrumento vale o que vale o gabarito. Uma leitura aceitável que o caso esqueceu reprova, se envolver decisão.
- Os testes foram escritos por quem escreveu o instrumento. Eles mostram que ele faz o que foi descrito.
- Uma comparação de modelos ainda vai precisar de pareceres. O custo depende dos textos distintos, não das chamadas.
- As saídas do contrato R2 são lidas, mas condição só existe no R3.
