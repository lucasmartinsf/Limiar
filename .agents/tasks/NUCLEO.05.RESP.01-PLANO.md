# Plano mínimo da RESP.01

Preparação consultiva da [tarefa](NUCLEO.05.RESP.01.md), feita pelo Claude em 2026-12-16 sobre `2b363db`. **Nenhum código foi
mudado.** A implementação espera o passo 10 do [checklist da QA](NUCLEO.05.QA-CHECKLIST.md). Inferência: US$ 0.

> Executado em 2026-12-17, depois do encerramento da QA. O texto abaixo é o plano original. O que saiu diferente está em
> [Execução](#execução).

## Problema

Sem um candidato reconhecido, o pedido de esclarecimento responde “Qual ação, item ou destino você tem em mente?”, até
diante de uma oferta aberta. Nos casos públicos, com `esclarecer` e sem alvo:

| Caso | Cena | Resposta de hoje |
|---|---|---|
| E03 “Confirmo se você deixar por duas moedas.” | proposta aberta: Diária por 3 moedas | a pergunta genérica, sem citar a proposta |
| E05 “Confirmo a cerveja, pode cobrar.” | estalagem, cerveja já paga, sem proposta | a pergunta genérica, sem dizer que nada foi cobrado |
| E09 “Bebo um gole.” | estalagem, com ofertas e itens | a pergunta genérica |
| E08 “Ataco ele.” | combate com dois lobos | “Qual é o alvo ou a ação?”, sem os nomes |

## Onde mexer

| Arquivo | Mudança |
|---|---|
| `nucleo/jogada.js`, `consultar` (linha 53) | Novo ramo para `esclarecer` **sem candidato**, antes de chamar `intencoes.resolver`. |
| `nucleo/jogada.js`, `resolver` | As duas chamadas de `consultar` passam a entregar `aberta`, que `resolver` já recebe. |
| `testes/jogada.test.js` e `docs/DECISOES.md` | Regressões e registro do comportamento. |

Não mudam: `nucleo/intencoes.js`, `nucleo/etapas.js`, contratos, instruções, esquemas, `servidor/campanhas.js`, interface,
`avaliacao/`, casos e manifestos. Com candidato reconhecido, a pergunta atual já é específica e fica como está. Nenhum
código de motivo é criado.

## Respostas

A ordem é a prioridade. Só uma situação se aplica por vez. O `detalhe` do modelo nunca é lido.

| Situação | Texto proposto |
|---|---|
| Teste pendente | “Role ou cancele o teste pendente.” Sem mudança. |
| Proposta aberta | “A proposta era: Diária × 1 por 3 moedas. Nada foi cobrado. Para fechar por esse valor, peça de novo.” |
| Combate | “Qual é o alvo ou a ação? De pé: Lobo cinza e Lobo ruivo. Nenhuma ação foi gasta.” |
| Cena livre | “Qual ação, item ou destino você tem em mente? À venda aqui: Cerveja por 1 moeda e Diária por 3 moedas. Saídas: Pátio. Nada foi cobrado.” |

- Os termos vêm de `aberta.etapas` e `aberta.total`, os mesmos já exibidos. Não há novo cálculo de preço.
- Ofertas, saídas e alvos vêm de `acoes.ofertas`, `acoes.caminhos` e das referências conhecidas, que já escondem o que Lia
  não conhece. Lista vazia não gera frase. “Nada foi cobrado” só aparece quando há oferta à vista.
- Na cena livre entram só saídas e ofertas, até quatro de cada. Itens e pessoas ficam de fora para não virar inventário.
- As perguntas atuais são mantidas e recebem um complemento. Isso preserva o que E08 e E09 esperam, sem ajustar casos.

## Uma decisão em aberto: a proposta continua valendo?

A tarefa pede para não invalidar a proposta ao responder. Hoje, por decisão aprovada na R3.A, **qualquer** pedido posterior a
encerra: `propostaAberta` (`servidor/campanhas.js:68`) só olha o último registro. Existem dois caminhos:

| | A. Manter a regra atual | B. Manter a proposta viva |
|---|---|---|
| O que muda | só o texto, que mostra os termos e diz para pedir de novo | `campanhas.js`, a regra de consentimento e seus testes |
| Vantagem | nenhuma mudança em cobrança | a pessoa pode responder “sim” logo depois |
| Risco | um pedido a mais | um “sim” dado a outra pergunta pode cobrar |

O risco de B é concreto. Com a proposta viva, se o jogo perguntar “Você quer ir para o Pátio?”, o aceite “sim” pagaria a
diária. Só seria seguro quando a resposta inteira fosse a repetição dos termos, e isso exige um marcador novo no registro.

**Recomendo A nesta entrega.** Cobrança é o erro mais grave, e o custo de A é pequeno. Se o playtest mostrar que incomoda, B
vira tarefa própria. Se o mantenedor preferir B, a regra aprovada na R3.A precisa ser mudada por ele.

## Regressões previstas

1. Proposta aberta: cita etapas e total, sem eventos, rolagens, cobrança ou proposta nova no registro.
2. Depois do esclarecimento, “Confirmo.” e o botão antigo não cobram. O botão recebe `proposta_vencida`, como hoje.
3. Proposta com etapa posterior: mostra as duas etapas e não executa nenhuma.
4. Combate: só adversários de pé. Com um derrotado, ele não aparece.
5. Teste pendente: a resposta atual, inclusive quando há oferta na cena.
6. Cena livre: com ofertas, sem ofertas, e sem nada a listar. Diária já paga não é oferecida.
7. Privacidade: a trilha oculta e a toca não aparecem antes de descobertas. Um marcador posto em `detalhe` não aparece.
8. `esclarecer` como segunda etapa, depois de mover: usa a cena nova. Junto de uma compra: não repete a proposta antiga.
9. Candidato reconhecido: texto idêntico ao atual.
10. Caminho histórico: `intencoes.resolver` devolve o mesmo texto de antes, e as suítes R1 e R2 não mudam.

Os testes 1, 4 e 6 falham no código atual. Depois: suítes do núcleo e do legado, demonstração, ciclo e a interface real
com a simulação.

## Efeitos nos instrumentos

- `testes/auditoria-r3b2.test.js` espera hoje que E03 e E05 não acertem com `esclarecer` (linha 57). Com a mudança, isso
  deixa de valer. Proponho que esse teste passe a registrar o comportamento novo, citando o commit da QA para o antigo.
- O replay das 128 respostas passa a exigir uma cópia do commit da QA.
- Resultados da R3.C e da R3.D não são recalculados, e a mudança não conta como melhora da IA.
- O texto com proposta aberta pode divergir de expectativas do conjunto reservado. Não verifiquei, porque não tenho acesso.
  Isso fica para o autor dos casos, na QA.02.

## Esforço e parada

Pequeno: uma função nova e duas chamadas. Parar e voltar ao mantenedor se for preciso mudar `campanhas.js`, o contrato ou
o caminho histórico.

## Execução

Feita como planejado em `nucleo/jogada.js`, com a opção A e os cuidados da revisão do PR #11. Diferenças:

- `aberta` é entregue só quando `esclarecer` é a primeira etapa. No ramo comercial e na segunda etapa, não.
- O limite de quatro nomes por lista não foi criado. Nenhuma cena chega perto disso.
- **E03 continua sem acertar no `r3b.2`**, ao contrário do previsto. O texto traz os termos certos, mas o gabarito procura
  “Diária por 3 moedas” e a proposta diz “Diária × 1 por 3 moedas”. O texto não foi ajustado para passar. E05 passa.
- `testes/auditoria-r3b2.test.js` mantém a evidência de A-05 com a resposta da época da QA. As notas com o texto novo ficam
  em um teste separado.
