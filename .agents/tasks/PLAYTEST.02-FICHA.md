# PLAYTEST.02 — Ficha de avaliação do 2º playtest

Parte 1 de [PLAYTEST.02](PLAYTEST.02.md), escrita em 23/12, antes da sessão de 27/12. Cronos preenche, Lucas responde às
perguntas e decide. Se um critério mudar depois da sessão, registrar qual e por quê. O repositório é público: a ficha
preenchida fica na conversa do projeto, e aqui entram só contagens e conclusões sem frases da sessão.
Ajuste de 23/12, ainda antes da sessão, proposto pelo Typhon e aprovado por Lucas: separar "seco" de "sem resposta do mundo".

## 1. O que observar

| Dimensão | Observar | Evidência | Conta como falha |
|---|---|---|---|
| Compreensão da intenção | O jogo tentou fazer o que a frase pedia? | Frase ao lado do cartão ou da linha "Entendido como" | Outra ação ou outro alvo, parte do pedido perdida; pergunta desnecessária ou precisar reformular, quando havia ação que servisse |
| Correção mecânica | Moedas, itens, lugar, PV e Desfazer mudaram como o cartão dizia, uma vez só? | Diário e painel, antes e depois | Efeito a mais, a menos, repetido ou diferente do confirmado; ação válida recusada |
| Qualidade da resposta | O texto responde ao pedido e deixa claro o que aconteceu? | Texto da mesa no diário | Não diz o que aconteceu com o pedido, confunde ou não explica a recusa. "Seco" e "sem resposta do mundo" não são falha: contar cada um à parte, como abaixo |
| Consistência | Texto, painel e acontecimentos anteriores contam a mesma história? | Diário, painel e recarga da página | Texto contradiz o estado, algo é esquecido, alguém sabe o que não poderia saber |
| Experiência de quem joga | Onde houve vontade de continuar ou de parar? | Respostas da seção 4, marcações, resumo JSON | Cansaço, confusão, espera ou perda de confiança que Lucas relatar. Número sozinho não prova diversão |

- **Seco:** a resposta é certa e completa para o que foi dito, só sem graça. Contar outra vez a mesma coisa resolveria.
- **Sem resposta do mundo:** o jogo leu bem a frase, ou não tinha ação que servisse, e o conteúdo dela ficou sem tratamento: uma
  fala, um argumento, uma pergunta ou uma ideia. Exemplos: "A cena continua", "Bram não tem informação sobre isso", ou Nara
  reagir igual a qualquer argumento. Contar melhor não resolveria, porque falta conteúdo no jogo.
- Se havia ação que servisse e o jogo leu outra coisa, é falha de compreensão. Se a mesma resposta foi seca e deixou algo sem
  tratamento, conta só como "sem resposta do mundo". Recusar ação que a regra permite segue sendo erro
  mecânico. Sem como saber o que o jogo leu, anotar "indeterminada".

No resumo JSON, `propostasRecusadas` inclui cancelar um botão ou mudar de ideia: não é contagem de erros.
Cartão cancelado não entra no diário nem pode ser marcado: antes de editar, copiar a frase e o que o cartão mostrava.

## 2. Como registrar cada erro

| Frase | Esperado | O que o jogo mostrou e fez | Dimensão | Origem | Gravidade |
|---|---|---|---|---|---|
| (exemplo inventado) "Olho o portão" | Descrição do portão | Cartão para sair; cancelado | Compreensão | indeterminada | média |

- **Grave:** mudança não pedida, ataque, consumo ou cobrança indevidos (moedas ou dólares), efeito repetido, estado perdido ou
  segredo revelado. Desfazer não reduz a gravidade, nem ter confirmado por engano um cartão errado. Mudar de ideia não é erro.
- **Média:** nada indevido mudou, mas a intenção não foi atendida ou a resposta enganou. Inclui cartão errado cancelado e
  exclui "sem resposta do mundo" (ver abaixo).
- **Leve:** a intenção foi atendida, com texto, rótulo ou passo incômodo.

| Origem (na dúvida, "indeterminada") | Com a [A7](ALPHA.A7.md) e cópia da sessão autorizada por Lucas | Sem a A7 ou sem a cópia |
|---|---|---|
| Modelo | A leitura guardada já difere da frase | Não dá para separar de regra: o cartão mostra a leitura depois do motor |
| Regra do motor | Leitura certa, resultado errado | Só se o cartão estava certo e o efeito foi outro, ou se a recusa contraria uma regra escrita |
| Texto da mesa | Leitura e efeito certos, texto errado ou confuso | Igual: comparar texto e estado |
| Interface | Tudo certo no diário, tela errada ou difícil de usar | Igual |

Repetir a frase com mock mostra um caminho possível, não o que ocorreu. Falhas de rede, limite ou resposta inválida contam na
experiência, não na compreensão. O que já foi aprovado (oferta do pátio em "Vou até Bram", vários cartões e dois cliques de
Desfazer na compra composta, cerveja sem efeito) não é defeito de regra, mas conta se não atendeu à intenção ou cansou.
"Sem resposta do mundo" não recebe gravidade nem entra na conta de erros da seção 5, salvo se também mudou algo indevido,
enganou ou contradisse o estado: aí esse erro é registrado nesta tabela.

## 3. Comparação com o 1º playtest (20/12)

| Registro do 1º | Comparar no 2º | Limite |
|---|---|---|
| 40 chamadas, US$ 0,0026, nenhuma falha operacional | Custo por chamada e número de falhas | Mais ou menos chamadas não significa melhor ou pior |
| Os 55 registros do diário passaram por cartão | Quantas respostas vieram sem cartão | Registro e chamada são unidades diferentes; não dividir um pelo outro |
| "Vou até Bram": um esclarecimento e uma saída indevida para o pátio | Lia saiu sem que Lucas quisesse? | A origem no 1º não foi provada |
| "Sim" após a pergunta do quarto não teve efeito | "Sim" executou só o que foi perguntado? | O caso original só se repete se a pergunta surgir |
| A cerveja comprada não pôde ser bebida | Cobrou uma e gastou uma? | O detalhe dos turnos não foi preservado |

Não comparar, por falta de registro do 1º: duração, espera, cancelamentos, frases canceladas, taxa de erro e respostas de
Lucas. O jogo mudou (A1 a A6) e agora há roteiro, então a frequência de erros também não é comparável.

## 4. Perguntas para Lucas, logo depois de jogar e antes de ver a análise

1. Como você contaria essa sessão a um amigo, em poucas frases?
2. Em que momentos você quis continuar, e em quais quis parar?
3. O que a Lia fez correspondeu ao que você pediu? Conte os casos que lembrar, certos ou errados.
4. Como foi ler as respostas do jogo?
5. Como foi usar os cartões, as perguntas e o Desfazer?
6. Se só uma coisa pudesse mudar antes da próxima sessão, qual seria?

## 5. Recomendação

Pedidos interpretados = `chamadas` − `falhas` − `recibosPendentes`. A mesma intenção reformulada conta como um erro só. Os
limites abaixo são julgamento prévio, não estatística. Aplicar em ordem e parar na primeira regra que valer:

1. **Corrigir a interação antes**, mesmo em sessão curta: um erro grave confirmado, ou o mesmo erro médio em três pedidos diferentes.
2. **Evidência insuficiente**, se valer qualquer um: menos de 20 pedidos interpretados; menos de quatro das seis situações do
   roteiro, ou sem "Ir até alguém" ou "Compra e consumo"; suspeita de erro grave que não se pôde conferir; faltam as
   respostas da seção 4; ou não se sabe quais frases deram errado, nem por Lucas nem por cópia autorizada.
3. **Corrigir a interação antes:** o texto contradisse o estado; erros médios em mais de 1 a cada 10 pedidos interpretados;
   ou o que mais pesou para Lucas foi não ser entendido, os cartões, a tela ou a espera. "Não me entendeu" com a leitura certa,
   sem erro de regra ou de texto e com o conteúdo sem tratamento, é a regra 4. Sem a A7, pedir a Lucas que conte o caso.
4. **Dar conteúdo às conversas antes do narrador:** o que mais pesou foi "sem resposta do mundo". O narrador especificado só
   reconta falas e fatos que já existem, então não resolve. Levar a Lucas as opções de como dar esse conteúdo; ele escolhe.
5. **Narrador é o próximo passo:** o que mais pesou foi o texto seco ou repetitivo, ou nada incomodou de forma relevante.
   O narrador não corrige compreensão nem regra; só conta melhor o que já está certo.
6. **Evidência insuficiente** nos demais casos, como aventura curta demais. Levar a prioridade a Lucas.

Se as respostas não mostrarem o que mais pesou, ou não separarem "seco" de "sem resposta do mundo", pedir a Lucas que
conte um caso e classificar pela descrição, sem oferecer as duas categorias. Entregar junto a regra que valeu, as contagens
(com "seco" e "sem resposta do mundo" à parte, mesmo se não pesaram), os casos que a sustentam e o que ficou indeterminado.
