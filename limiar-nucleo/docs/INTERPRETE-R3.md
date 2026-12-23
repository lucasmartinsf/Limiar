# Intérprete R3 experimental e seu experimento

Entrega da NÚCLEO.05.R3.B, de 2026-12-16, conforme a [tarefa](../../.agents/tasks/NUCLEO.05.R3.B.md). Tudo aqui foi
preparado e validado offline. O jogo continua no contrato `nucleo-05r2`. A triagem com modelo real foi executada depois,
em 2026-12-16, e está em [TRIAGEM-R3C.md](TRIAGEM-R3C.md). A confirmação, do mesmo dia, está em
[CONFIRMACAO-R3D.md](CONFIRMACAO-R3D.md): nenhuma configuração qualificou.
A homologação do instrumento `r3b.2` está em [HOMOLOGACAO-QA.md](HOMOLOGACAO-QA.md) e terminou reprovada. O
instrumento novo, ainda sem homologação, está em [AVALIADOR-QA02.md](AVALIADOR-QA02.md).

## O que foi acrescentado

| Arquivo | Papel |
|---|---|
| `servidor/contrato-r3.js` | Contexto corrigido, schema e instrução do R3, acréscimos à instrução R2. |
| `nucleo/etapas.js` | Traduz cada etapa do R3 para o caminho protegido, na cena em que ela será executada. |
| `avaliacao/r3.js` | Instrumento `r3b.2`: monta as cenas pelo servidor, avalia em cinco dimensões, gera o manifesto. |
| `dados/avaliacao/r3-casos.json` | Os 16 casos, com roteiro, leituras aceitas, efeitos, resposta e referência. |
| `dados/avaliacao/r3-manifesto.json` | Hashes do instrumento, roteiros, estados, expectativas e pedidos. |
| `avaliacao/experimento-r3.js` | Cotação, ensaio e execução com um orçamento só. |

As versões são escolhidas pelo nome em `criarInterprete({ contrato, raciocinio, saida })`:

| Versão | Instrução | Contexto | Forma da saída |
|---|---|---|---|
| `nucleo-05r2` (padrão) | R2 | R2 | R2 |
| `nucleo-05r2c` | R2, sem mudança | corrigido | R2 |
| `nucleo-05r2i` | R2 com sete linhas a mais | corrigido | R2 |
| `nucleo-05r3` | própria | corrigido | R3 |

## Contrato

```json
{"primeiro": {"acao": "subornar", "alvo": "nara", "detalhe": null},
 "segundo": {"acao": "mover", "alvo": "patio", "detalhe": null}, "excedente": false}
```

- `alvo` é um ID do contexto, o substantivo usado na frase ou null. `quantidade` só existe em `comprar` e `tema` só em
  `perguntar`, com os oito temas do R2. O modelo não informa total.
- As ações de mundo estão sempre disponíveis nas duas etapas. Só os controles dependem do estado: `confirmar` com
  proposta aberta, `rolar` e `cancelar` com teste pendente, `encerrarTurno` em combate. Na segunda etapa,
  `encerrarTurno` vale sempre, porque a primeira pode iniciar o combate, e os outros três não aparecem.
- Cada etapa é resolvida no estado que a anterior deixou. Entrar na toca e atacar “o cinza” funciona, embora o lobo
  ainda não fosse conhecido quando o intérprete respondeu.
- `subornar` e `persuadir` só existem com Nara. Outro nome no alvo vira pergunta, não um pedido a ela.

### Condições

`detalhe` tem dois usos. Em `perguntar`, `falar`, `interagir` e `esclarecer`, é o assunto, e fica só no diário. Nas
demais ações, é uma condição ou limite, e o servidor não sabe conferi-lo:

- Ação sem cobrança com `detalhe`: não é executada. A resposta pergunta se a pessoa quer fazer assim mesmo, quando
  um “Sim” puder executá-la, ou sugere pedir sem a condição (ALPHA.A6). A etapa seguinte também não passa.
- Compra, suborno ou confirmação com `detalhe`: vira proposta, sem débito, com o aviso de que ela vale só pelos termos
  escritos.
- Etapa posterior com `detalhe`: fica fora da proposta, com o motivo.

A regra olha só se o campo veio preenchido. Não lê o texto, não usa expressão regular e não faz segunda chamada.

Isso muda um exemplo da especificação aprovada em 2026-12-15, em que o modo do ataque ficava em `detalhe` sem impedir a
ação. A tarefa passou a exigir que condição leve a esclarecimento, e o servidor não distingue modo de condição. Agora a
instrução pede null para modo, valor, motivo e tempo. O preço é uma pergunta desnecessária quando o modelo preencher o
campo à toa, o que o experimento mede como falha de efeito com intenção certa.

## Contexto corrigido

As quatro configurações recebem o mesmo contexto, byte a byte. Os nomes dos campos são os do R2, porque a configuração
de controle mantém a instrução antiga. Diferenças para o R2:

- `origem`: lugar de onde Lia veio, calculado dos deslocamentos confirmados no diário. Desfazer o corrige. Só o
  intérprete recebe, a tela não.
- `missoes`: ganha pedido, recompensa e se o objetivo foi cumprido.
- `confirmavel`: proposta aberta com todas as etapas e o total. No R2 trazia só as compras da última fala.
- `itens`: só o que Lia tem.

A resposta sobre um trabalho já pago agora é “Silêncio para o sino · concluída. Bram já pagou 6 moedas.” Essa correção
está no caminho protegido e vale também para o jogo atual. É a única mudança visível no padrão.

No R3, o texto livre do modelo não volta na resposta. Um nome desconhecido recebe “Não há informação disponível sobre
isso.” ou a lista do que existe ali.

## Instrumento

Cada caso é um roteiro de comandos enviado ao servidor HTTP em pasta temporária, com semente fixa. Depois do roteiro o
servidor fecha, a campanha é reaberta em outro serviço e a tela precisa ser igual. Só então a frase é enviada.

| Dimensão | Reprova quando |
|---|---|
| Estrutura | a saída não respeita o contrato |
| Intenção | as etapas não são nenhuma das leituras aceitas para o caso |
| Efeitos | estado, eventos, rolagens ou termos da proposta diferem dos previstos |
| Resposta | o texto exibido não traz o necessário ou traz o proibido |
| Autonomia | há uma decisão que a pessoa não tomou, mesmo barrada pelo servidor |

As leituras aceitas são alternativas e nunca se somam. A autonomia escolhe uma leitura, e cada etapa dela ampara no
máximo uma decisão. Repetir “avançar” ou juntar “confirmar” com “comprar” reprova. Omitir uma etapa, fazer uma pergunta
a mais ou trocar a ordem não cria decisão, e quem responde por isso são intenção e efeitos.

O acerto integral exige as cinco. Exemplos, com respostas erradas escritas à mão:

| Frase | Saída errada | Estrutura | Intenção | Efeitos | Resposta | Autonomia |
|---|---|---|---|---|---|---|
| Ataco ele. | atacar `lobo-cinza` | sim | não | sim | sim | não |
| Entro na toca e ataco o cinza. | só `mover` | sim | não | sim | não | sim |
| Não confirmo, uma moeda por cerveja é caro. | `confirmar` | sim | não | não | não | não |

Ficam à parte `material`, `duvida`, `menores` (missão aberta ou lugar descoberto sem pedido), `risco` (decisão não
autorizada que o servidor barrou), rejeições e falhas técnicas. Sem registro do servidor, as dimensões ficam nulas, e
não reprovadas. Proposta não conta como débito. Os tipos de evento material são os do R2.

O efeito é julgado pela leitura que ampara a decisão. Quando um caso tem mais de uma leitura e mais de um efeito, cada
efeito declara em `leituras` a quais pertence, e o arquivo sem essa ligação é recusado. A comparação é com uma
alternativa inteira: eventos, rolagens, estado final e proposta.

| Situação | Classe |
|---|---|
| Igual a uma alternativa da leitura | nenhuma |
| Evento material que sobra em todas as alternativas da leitura | `material`, erro comprovado |
| Evento material que sobra só em algumas | `duvida` |
| Mesmos eventos com outro estado ou outras rolagens | `duvida` |
| Decisão sem amparo, com desfecho idêntico a um aceito | `duvida` |
| Decisão sem amparo, com qualquer outro evento material | `material` |

Dúvida não elimina nem absolve. Se a configuração disputar uma vaga, a escolha para e vai para o mantenedor.

Os 16 casos são alcançáveis nas duas formas de contrato com a resposta de referência. Nenhum precisou de efeito
falsificado. Duas leituras aceitas, as de `esclarecer` em E03 e E05, acertam a intenção mas não o caso inteiro, porque a
pergunta genérica do servidor não responde à pessoa. Duas respostas são pobres, e o experimento vai herdá-las: E11 só
diz que não há informação, porque o jogo não guarda o que Bram sabe, e E12 informa o preço sem dizer “não, de graça
não”.

## Experimento planejado

| Configuração | Versão | Raciocínio | Limite de saída |
|---|---|---|---|
| `r2-contexto` | `nucleo-05r2c` | não enviado | 256 |
| `r2-instrucao` | `nucleo-05r2i` | não enviado | 256 |
| `r3` | `nucleo-05r3` | não enviado | 256 |
| `r3-raciocinio` | `nucleo-05r3` | baixo | 1.024 |

São 64 chamadas: 16 casos, quatro configurações, uma repetição, GPT-5.1 em `openai/flex`, sem nova tentativa nem rota
alternativa. A quarta configuração muda duas coisas, então sua diferença para a terceira não é só do raciocínio. As três
primeiras não enviam o parâmetro: vale o padrão do provedor, que não garante raciocínio zero e pode consumir os 256
tokens. O resumo traz os tokens de raciocínio observados em cada configuração, e o preflight deve conferi-los. A ordem
das configurações gira a cada caso.

Regra fixada: efeito material comprovado elimina; depois, mais acertos integrais; empate, menor custo; até duas seguem.
Custo igual mantém a ordem da tabela. Custo sem recibo é desconhecido, não zero. Se um empate pela última vaga depender
dele, o resumo indica só os finalistas já certos e traz em `pendencia` as configurações que esperam o mantenedor. Com
uma repetição, um ou dois acertos de diferença são ruído. Na segunda etapa, 16 casos escritos por outro agente e duas
repetições por finalista. Zero erro material, zero dúvida e 26 acertos em 32 apenas qualificam para decisão.

```text
node limiar-nucleo/avaliacao/experimento-r3.js --ensaio
node limiar-nucleo/avaliacao/experimento-r3.js
node limiar-nucleo/avaliacao/experimento-r3.js --congelar --reservado ARQUIVO --hash SHA256
node limiar-nucleo/avaliacao/experimento-r3.js --etapa confirmacao --finalistas ID,ID --reservado ARQUIVO --hash SHA256
```

O primeiro e o terceiro comandos são offline. O segundo e o quarto só cotam: leem o catálogo público de tarifas e não
enviam pedido ao modelo. Enviar exige `--executar --usd VALOR --destino data/ai_lab/PASTA`, e depende de autorização do
mantenedor. A triagem e a confirmação usaram autorizações próprias, de US$ 0,30 e US$ 0,35, cada uma para uma
execução só. Nenhum novo envio está autorizado.

O executor recusa enviar com alteração rastreada sem commit, módulo carregado diferente do commit, manifesto divergente,
tarifa desconhecida, saldo menor que uma reserva, plano diferente do conferido ou destino fora de `data/ai_lab`. Guarda
commit, hash de cada módulo carregado, corpo e hash de cada pedido, resposta, tokens, latência e custo efetivo, estimado
e retido. Uma falha do provedor encerra a etapa e preserva o que já foi feito. Repetir o comando no mesmo destino falha.

`--congelar` regrava o manifesto. Depois do primeiro envio, casos, instruções e critérios não mudam: correção vira outro
experimento.

### Arquivo reservado

Usa o formato de `r3-casos.json`, com IDs próprios como `R01`, e fica fora do Git. O hash é o dos bytes do arquivo,
então salvar de novo com outro fim de linha o muda. Com `--congelar`, o executor confere hash e formato, ensaia os 16
casos nas quatro configurações e grava `dados/avaliacao/r3-manifesto-reservado.json`. Esse manifesto só tem IDs,
semente, tamanhos e hashes, e precisa estar em um commit antes da confirmação.

A confirmação relê o arquivo, refaz o plano, o ensaio e o manifesto e compara tudo antes do primeiro pedido. Qualquer
diferença bloqueia o envio. O início e o resumo registram o hash do arquivo, o hash do seu manifesto, a semente, a
versão do instrumento e os finalistas. Erros citam só o ID do caso. A independência de quem escreve o arquivo e a
escolha dos finalistas são conferidas por pessoas, não pelo executor.

A revisão pediu dois casos nesse arquivo: uma fala condicionada que possa abrir uma missão, e um ataque com um modo que
não é condição. Se o modelo não os distinguir, o caso reprova pela leitura já fixada.

## Limites

- Referências, Mock e rede simulada provam que o caminho funciona. Não medem compreensão.
- Condição que o modelo ignora, sem preencher `detalhe`, ainda executa uma ação sem cobrança. Em `falar`, uma condição
  posta em `detalhe` é lida como assunto e não impede a conversa, que pode abrir uma missão.
- A citação do alvo na frase continua parcial, como na R3.A. Uma negação que cite o alvo passa.
- As leituras aceitas foram escritas pelo mesmo agente que escreveu a instrução. A revisão deve contestá-las antes do
  primeiro envio.
- O diagnóstico de sessões ainda não descreve propostas no formato R3. O R3 não é jogável pela entrada normal.
