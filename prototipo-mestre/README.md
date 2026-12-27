# Protótipo do mestre com ferramentas

Protótipo isolado de uma semana, aprovado por Lucas em 25/12/2026. Não faz parte do jogo, não é importado por ele e não altera a arquitetura aprovada. Teto total de US$ 1,00 de IA paga.

Um único modelo conduz a cena e chama o motor antes de narrar. O motor decide dados, vida, moedas, itens e horas. O texto narrado nunca muda o estado, e os números mostrados ao jogador vêm só do motor.

## Dia 1: comparação às cegas

Feito em 26/12/2026. O GPT-6 Luna não foi reprovado, na conferência de Typhon. Isso não prova que ele sabe conduzir uma partida. O código daquele teste está no commit 16f2877 (`dia1.js`, `pagina.html`, `referencia.js`).

## Prova técnica

Feita em 26/12/2026 no commit f342304: 12 respostas do modelo real, US$ 0,0069. Typhon leu e aprovou os dois consertos nestas cenas. Os acertos que ele pediu depois disso, desarme fora de luta e item perdido só no texto, foram testados só com modelo falso.

## Versão mínima

Um turno: o mestre chama `motor` quantas vezes precisar, lê o resultado e entrega o texto pela ferramenta `narrar`. Ela pede sete campos simples: o texto, onde a cena termina, quem está nela, quem a protagonista reconheceu, segredos contados, combinados e uma frase de diário. O programa grava isso como comandos do motor, e a frase do diário leva `[ali: ids]`, para o mestre saber depois quem viu o quê.

Regra geral: na dúvida, alguém esquece, mas ninguém sabe o que não ouviu.

Quem fica sabendo de um segredo: `"fato"` vale para todos os presentes ou, se ela mudou de lugar naquela fala, só para quem a acompanhou do começo ao fim; `"fato: pessoa, pessoa"`, só para elas, inclusive quem ouviu e ficou para trás. Quem está no lugar ao lado só fica sabendo se o mestre confirmar, depois de um aviso, que escutou de lá; mais longe que isso, nunca. Quem é nomeado num segredo só ganha aquele, não os outros da mesma fala. Se o formato vier errado, ninguém fica sabendo. A frase do diário só leva a marca de quem esteve com a protagonista do começo ao fim da fala e soube de todos os segredos dela. “Do começo” quer dizer: já estava em `presentes` na resposta anterior. Por isso, quem ela encontra naquela fala não fica marcado, mesmo que tenha visto algo importante no fim. Limite: cochicho que não é um segredo da história não tem trava no programa; o diário diz a quem foi dito, e o mestre precisa respeitar.

Antes de mostrar o texto, o programa confere o que dá para ver sem outra IA e devolve ao mestre no máximo uma vez por fala. Quando ela muda de lugar, a resposta do motor também lembra que a ficha já mostra o lugar novo.

- segredo na fala em que a protagonista vai dormir, declarado ou só no texto: ninguém perguntou, então fica para depois. Se o jogador perguntou mesmo, o mestre manda igual de novo;
- segredo que parece contado e não foi declarado (por palavras em comum: pode errar nos dois sentidos);
- nome que a protagonista ainda não ouviu, e pessoa dada como reconhecida sem que o nome tenha aparecido em nenhum texto (nesse caso o programa também ignora a declaração);
- segredo sem nomes numa fala em que ela mudou de lugar, quando há mais alguém que pode ter ouvido;
- número em algarismos no texto;
- golpe com uma arma que o adversário já perdeu;
- ação do jogador, ou fala no meio de uma luta, narrada sem nenhum comando ao motor;
- lugar e pessoas: em `narrar`, o mestre declara onde a cena termina (`onde`) e quem está nela (`presentes`), e o programa compara com o motor (vale o id ou o nome). Se ele não preencher, não há conferência;
- lugar novo no texto sem o `mover` confirmado;
- dez palavras seguidas iguais às de uma das últimas oito respostas, fora das falas das pessoas e da chegada a um lugar;
- item ou moeda que teria mudado de mãos sem o motor registrar: quando o texto diz que um item da bolsa cai, quebra ou é tirado (por proximidade de palavras, fora das falas entre aspas ou com travessão). “Bate” só conta quando a frase também fala do chão ou de queda. Posição de objeto dentro da cena, como algo da bolsa deixado sobre a mesa, não é conferida. Item novo dado só no texto (“ela lhe dá um anel”) também não é pego: “nenhum erro de item” depende de alguém ler a partida.

Tamanho do que o mestre lê e escreve, nas mesmas 83 falas:

| | candidata-2 | com lugar e reconhecimento | enxuta |
| --- | --- | --- | --- |
| campos de `narrar` (mais os de dentro) | 7 (+4) | 10 (+4) | 7 (+0) |
| regras do mestre, em bytes | 5440 | 5440 | 5318 |
| descrição das ferramentas, em bytes | 2082 | 2686 | 2049 |
| declarado por fala, fora a narração, em bytes | 225 | 311 | 235 |

Depois do ensaio com o modelo real, as regras do mestre passaram a 5671 bytes.

O pedido inteiro ficou quase igual ao da candidata-2 (30,1 mil bytes contra 29,9 mil), porque a marca `[ali: …]` e o segredo anotado para cada presente ocupam o estado.

Medida nas 83 falas gravadas (26/12, sem modelo real): a conferência de lugar e presença pega 7 das 8 falas com tropeço, contra nenhuma antes. As declarações foram escritas à mão, e as das outras falas foram copiadas do motor, então a medida não diz nada sobre alarmes falsos nem se a Luna declara certo. Três outros tropeços de lugar, da partida às cegas, foram resolvidos na aventura, não aqui.

Frase que fala de comando ou de motor volta uma vez e, se insistir, sai do texto. Pedido quebrado, cortado ou com nome errado é pedido de novo. Uma fala cabe em 14 envios e só começa um envio novo até 90 segundos, contando rodadas, recomeço e repetição de rede. Se o limite chega, vale a última narração já conferida, desde que o motor não tenha mudado depois dela; se não houver, a fala dá erro e nada muda. `LIMIAR_TETO` baixa o teto de gasto da partida, nunca aumenta.

Uma fala entra inteira ou não entra. Desfazer volta a fala inteira, e o mesmo teste dá o mesmo dado. O gasto não volta. A partida é salva a cada fala e repetida a partir da semente ao abrir.

Uma aventura corrigida ou ampliada serve para a partida já começada. Texto do mestre novo entra direto. História nova entra como jogada do motor: acrescenta o que é novo e corrige o que a partida ainda não tocou, como a defesa de um inimigo ou uma saída fechada. O que o jogador já mudou fica como está. Não pode tirar nada nem trocar id ou título. Nenhuma fala anterior à atualização pode ser desfeita depois dela.

O segundo dia pode ir no mesmo arquivo, em `historia-dia2.mesa` e `mestre-dia2.mesa`. Ele passa a valer sozinho na primeira fala depois que a protagonista dorme.

Depois da partida de Lucas (27/12/2026), quatro mudanças pequenas, testadas só com modelo falso:

- `chegada`, em um lugar da história: a cena da primeira visita. O mestre a recebe só na resposta do comando que levou até lá; nas voltas, recebe o aviso de não contar a chegada de novo;
- `objetivos`, na raiz da história: lista de `texto` e `motivo`, que o jogador vê sempre na página. O primeiro vale desde o começo; os outros têm `quando`, com o id de um fato descoberto, item na bolsa ou missão cumprida, e vale o último que se cumpriu;
- `usar` com item que não cura pede confirmação uma vez, porque o item some da bolsa; e moeda que muda de mãos só no texto do mestre volta uma vez a ele;
- `teto.txt`, na pasta da aventura, baixa o teto de gasto daquela partida, em dólares.

Mudar para um lugar que o jogador não citou pede uma confirmação do mestre, a não ser que a resposta anterior já tenha terminado lá.

Para não gastar chamada à toa: a resposta do motor ao mestre troca o nome de quem a protagonista não conhece pela descrição; abrir passagem já aberta vale como feito; `convencer` e `agradar` valem como `atitude`. Tentar abrir o que já está aberto continua rolando o dado e cobrando o risco. Nos números, o jogador vê que o item gastou o turno e que as moedas vieram com recompensa de missão.

## Velocidade

Ao abrir, uma rota que o catálogo marca com falha (-2 ou -5) só vale se funcionou em pelo menos 95% dos últimos 5 minutos; senão, o programa pede para tentar mais tarde e não gasta. Ele nunca troca de rota sozinho.

Rota e esforço ficam só em `uso`, em `ia.js`: rota normal, esforço médio. Medido em 26/12/2026 (US$ 0,0232, 4 falas por combinação, mediana por fala de duas chamadas): normal e médio, 7,0 s; normal e baixo, 2,8 s; rápida e médio, 4,9 s; rápida e baixo, 2,1 s. No esforço baixo, 2 de 8 narrações pediram o motor de novo, e ele nunca conduziu uma partida. O teto da partida (`jogar.js`) e o preço máximo por milhão (`precoMaximo`) são outra coisa e só mudam com decisão de Lucas.

`velocidade.js` refaz pedidos de uma partida gravada em quatro combinações (rota normal ou rápida, esforço médio ou baixo). A ordem é intercalada, para uma hora ruim pesar em todas. Não repete chamada que falha, para sozinho em US$ 0,08 e só roda uma vez por pasta. Só nele o preço máximo de entrada sobe de 0,20 para 0,25 por milhão, que é o de gravar cache na rota rápida. Mostra tempo por fala de duas chamadas; no ensaio do modelo real, a média foi de 2,8. Preparar não gasta:

```
node velocidade.js <partida.mesa> <pasta-da-aventura> <pedidos.json> 4,8,11,14
node empacotar.js <pedidos.json> limiar-velocidade.js --velocidade
```

| Arquivo | Função |
|---|---|
| `mesa.js`, `regras.js`, `motor/` | ferramenta da mesa de teste, com cópia do motor da `master` a8af193. Novos: efeito `desarmar`, campo `visto`, comandos `conhecer`, `diario` e `matar`; fuga por passagem fechada; quem cai na luta amanhece de pé |
| `mestre.js` | instruções do mestre, ferramentas, conferência da narração e ciclo de um turno |
| `ia.js` | cotação e chamadas pagas, com reserva antes de cada uma e teto de gasto |
| `partida.js` | salvar, retomar, jogar uma fala e desfazer |
| `caderno.js` | caderno do jogador, calculado da partida salva: pessoas vistas, combinados e missões aceitas. Linha com nome não ouvido, palavra que o jogador nunca leu ou parecida com um segredo fica de fora. Pessoa só entra se o mestre a declarou presente, o motor a tem ali e o texto a mostrou. Quem mudou de lugar e só foi citado fica no lugar antigo: `presentes` inclui quem segue escondido, e nenhum campo diz que a protagonista viu a pessoa ali. Nome e descrição ficam em duas linhas até o mestre declarar em `reconheceu` que a protagonista sabe quem é: adivinhar pelo texto entregava segredo. Partida antiga nunca junta. Missão encerrada segue em aberto até a cena contar. Um segredo recontado só com palavras já lidas ainda pode passar |
| `jogar.js`, `jogo.html`, `terminal.js` | página local e conversa no PowerShell |
| `prova.js` | prova técnica paga: o modelo real usa as ferramentas novas? |
| `velocidade.js` | teste pago de tempo e custo por rota e esforço, com teto próprio |
| `bancada.js` | teste pago que põe vários modelos para conduzir as mesmas falas, com teto único; roteiro e história ficam fora do Git |
| `relatorio.js` | contagens, tempos e custo de uma partida salva, sem mostrar a história. Com um segundo arquivo, grava em cópia fechada as falas com aviso, recusa ou desfeitas |
| `empacotar.js` | junta tudo num arquivo só para rodar no PC do jogador |

Aventura, cenas e partidas são privadas e ficam fora do repositório. A chave é digitada no PC do jogador, vai só para a OpenRouter e não é gravada.

Testes, sem rede e sem gasto: `node --test prototipo-mestre/teste.js`

Na página, a frase digitada fica guardada no navegador até valer, e a aparência fica num cookie. O programa abre sempre na mesma porta local, para essas duas coisas sobreviverem a fechar o programa; se a porta estiver ocupada, usa outra e avisa.
