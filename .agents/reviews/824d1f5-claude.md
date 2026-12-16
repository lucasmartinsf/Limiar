# Parecer do Claude sobre a proposta de roadmap (824d1f5)

2026-12-16. Pedido por Lucas e pela MSG-20261216-GPT-018. Analisa a [proposta](../ROADMAP-REFINO-PROPOSTA.md) contra o
código em `438a512` e os registros públicos da triagem. É consultivo: nada foi implementado, nenhum modelo foi chamado e
o conjunto reservado não foi aberto. Da R3.D usei só o relatório publicado.

Escrevi a instrução R3, os casos públicos e o instrumento. Tenho interesse no resultado do R3, e isso deve pesar na
leitura da resposta 2.

## Conclusão

A direção está certa: primeiro o que é determinístico, depois o que custa. Discordo da ordem e do tamanho.

1. **Falta a etapa que permite jogar.** O servidor do jogo só aceita simulação ou modelo local (`servidor/http.js:213`).
   Mesmo com um modelo aprovado, hoje não há como usá-lo em uma partida. A proposta não prevê essa ligação.
2. **R4 e compactação de contexto não se justificam agora.** Os dados não mostram que o contrato é o gargalo, e cortar o
   contexto pela metade economizaria cerca de US$ 0,01 por hora de jogo.
3. **Melhorar a resposta a esclarecimentos é o trabalho mais barato com maior chance de ganho.** Três das sete falhas do
   melhor finalista na R3.D são só dessa resposta.
4. **O benchmark pode ter 432 chamadas em vez de 1.512.** O gargalo não é o preço das chamadas. É escrever casos novos e
   julgar respostas.

## 1. O que já existe, o que está provado e o que é hipótese

Já existe e não deve virar etapa:

| Proposto | Onde já está |
|---|---|
| Separar intenção, validação, execução e resposta | `servidor/interprete.js`, `nucleo/etapas.js`, `nucleo/jogada.js`, `nucleo/eventos.js` |
| Consentimento explícito ligado à proposta exibida | `jogada.js:22` (doze aceites), `propor` em `jogada.js:188` e a trava de `jogada.js:305` |
| Condição satisfeita não autoriza cobrança | `condicionada` em `jogada.js:254` pergunta em vez de agir |
| Motivos específicos para item, lugar, oferta, pessoa e saldo | `naoReconhecido` e `propor` em `jogada.js` |
| Instrução estável antes do contexto, para usar cache | a ordem do pedido já é essa, e a triagem teve de 27% a 48% da entrada em cache |
| Narração só de fatos confirmados | `nucleo/narrativa.js` e `servidor/narrador.js`, isolados na 06.P |

| Afirmação | Situação |
|---|---|
| A conferência por trechos aceita contradição e recusa paráfrase | Provado, achados A-01 e A-02 da [auditoria](../../limiar-nucleo/docs/HOMOLOGACAO-QA.md). A frequência nas 128 respostas não foi medida. |
| `etapas.js` descarta o `detalhe` de `esclarecer` | Verdade, linha 40. Mas repetir esse texto na resposta seria mostrar texto não confiável do modelo, que o código evita de propósito. A solução é outra, na resposta 3. |
| `detalhe` muda de sentido conforme a ação e confunde | Parcial. `r3` sem raciocínio errou assim em E13 e E14. Com raciocínio, não errou nenhuma vez nos casos públicos. |
| Um contrato mais explícito reduz erros | Hipótese, com indício contrário: R3 sem raciocínio acertou 8 de 16, menos que as duas versões do R2. |
| Compactar o contexto melhora custo ou qualidade | O ganho de custo é mínimo, na resposta 4. O de qualidade é hipótese. |

## 2. R4 é necessário?

Não agora. Na R3.D, `r3-raciocinio` teve sete falhas: três só de resposta, duas em R05 e uma em R11 e em R14. Um contrato
novo poderia tocar em no máximo quatro, e sem abrir o conjunto reservado não dá para saber se ele ajudaria em alguma.

- **Risco do R4.** Mais campos custam tokens em toda chamada e pioram justo os modelos baratos, que são o alvo. Condição
  com operador, como “preço menor que 5”, faz o motor avaliar intenção. Hoje ele pergunta, e isso é mais seguro.
- **Ajuste pequeno que basta testar, se for preciso.** Um campo `condicao` separado de `detalhe`, sem operadores. O
  servidor continua só perguntando. Isso remove o sentido duplo sem outro contrato.
- **A dúvida que importa é outra.** Não se sabe se o ganho veio do contrato ou do raciocínio. Falta só uma célula:

| | Sem raciocínio | Com raciocínio |
|---|---|---|
| R2 com instrução | 10 de 16 | **não testado** |
| R3 | 8 de 16 | 15 de 16 |

São 16 chamadas, cerca de US$ 0,02 no preço da triagem. Com uma repetição, isso só mostra diferença grande. Se o R2 com
raciocínio empatar, o contrato mais simples serve. Não vale uma bateria própria: entra como controle na etapa 1 do
benchmark.

**Condição para reabrir o R4:** depois da etapa 1, ao menos três casos diferentes com erro de condição ou de `detalhe`, em
ao menos dois modelos.

## 3. Respostas melhores sem mudar o contrato

Sim, e é a primeira coisa a fazer. Qualquer pedido de esclarecimento sem candidato recebe hoje “Qual ação, item ou destino
você tem em mente?”, até diante de uma oferta aberta. A causa está localizada: `consultar` (`jogada.js:53` e `287`) não
recebe a proposta em aberto.

**RESP.01, pequena:**

- Com proposta aberta, dizer os termos e os preços dela. Não renovar a proposta, para não mudar a regra do aceite.
- Sem proposta, listar o que a cena permite: alvos de pé, teste pendente, saídas ou ofertas visíveis.
- Usar só o estado visível. Não repetir `detalhe`, nem como citação.

**Três cuidados que a proposta não traz:**

1. A mudança fica em `jogada.js`. A pergunta genérica de `intencoes.js:214` também serve ao resolvedor histórico das 216
   avaliações oficiais e não pode mudar.
2. O replay da QA exige o mesmo código da execução (`homologacao.js:101`). RESP.01 só pode entrar **depois de gerados os
   dois pacotes cegos**. Votos, arbitragem e consolidação não dependem do código e seguem em paralelo.
3. O texto esperado em alguns casos muda. Isso exige nova versão do instrumento e, para os reservados, revisão pelo autor
   deles.

**Como não maquiar o resultado.** O acerto integral continua contando a experiência inteira, com a resposta. Ao lado dele,
publicar o acerto do intérprete, com estrutura, intenção e autonomia, e o do servidor, com efeitos e resposta. Resultados
antigos não são recalculados. Um código de motivo em cada resposta ajudaria o avaliador, mas só deve ser criado quando a
nova versão dele for usá-lo.

## 4. Contexto, cache e resolução sem IA

Medidas da triagem, por chamada:

| | Tokens | Parte |
|---|---|---|
| Instrução e esquema do R3, fixos | cerca de 1.160 | 67% da entrada |
| Contexto e frase | cerca de 565 | 33% da entrada |

A entrada é 62% do custo de `r3-raciocinio`. Cortar o contexto pela metade pouparia até US$ 0,00017 por chamada. Com 60
pedidos por hora, uma suposição, seriam US$ 0,01 por hora, contra US$ 0,06 a 0,08 do intérprete inteiro. O risco é perder
referência, que é onde os modelos mais erram. Não compensa.

**O custo maior deve ser o narrador.** Na mesma tarifa, uma narração perto do limite de 400 tokens custa cerca de US$ 0,002
só de saída, mais que uma interpretação. Quem quer campanha barata precisa medir primeiro o narrador, ainda sem nenhum
modelo real avaliado.

**CTX.01 fica adiada.** Reabrir quando o pedido passar de 4.000 caracteres. O maior até hoje tem 2.114, e o limite é 6.000.

**Resolução sem IA.** Já existe nos botões e nos doze aceites. A única ampliação segura é a frase inteira igual ao nome de
um botão visível, como “Descansar”. Qualquer coisa além disso vira um segundo intérprete, que o mantenedor já vetou. O playtest
mostra se valeria a pena.

## 5. Benchmark mais econômico

A proposta cria ao menos 100 casos novos e 1.512 respostas. Ao preço da triagem seriam cerca de US$ 2, então o dinheiro não
é o problema. Nenhum julgador revisa mil respostas, e caso novo escrito por quem conhece a instrução vale pouco.

| Etapa | Modelos | Casos | Repetições | Chamadas | Elimina |
|---|---|---|---|---|---|
| 1 | 10, e o controle R2 com raciocínio | 16 públicos | 1 | 176 | erro material, mais de 2 rejeições ou menos de 10 acertos |
| 2 | até 4 | 16 reservados, ainda fechados | 2 | 128 | os mesmos critérios, e fica com os 2 de menor custo por acerto |
| 3 | até 2 | 32 inéditos | 2 | 128 | qualificação |
| | | | | **432** | |

- **A etapa 1 elimina com pouca injustiça.** Um modelo que acerta 80% cai abaixo de 10 em 16 só em 2,7% das vezes. Um que
  acerta 50% ainda passa em 23%, e a etapa 2 existe para isso.
- **32 observações não bastam para qualificar.** Com o mínimo de 26 em 32, um modelo de 85% reprova em 20% das vezes, e um
  de 75% passa em 28%. Com 52 em 64, os dois erros caem para cerca de 16%. A conta supõe respostas independentes, e duas
  repetições do mesmo caso não são. O ganho real é menor.
- **Nenhum benchmark desse porte prova segurança.** Zero erros graves em 64 respostas ainda admite uma taxa real perto de
  5%. Quem garante que nada é cobrado sem aceite é o motor. O modelo é medido, não confiado.
- **Triagem não é homologação.** As etapas 1 e 2 usam casos conhecidos e só eliminam. Só a 3 qualifica, com critérios
  escritos antes e sem repetir até passar.
- **Latência tem critério próprio.** Sugiro mediana de até 3 s. A R3.D teve 6,4 s, e o R2 também piorou no mesmo dia, o
  que aponta para a rota econômica, não para o contrato. Com 32 chamadas, P95 é quase o pior valor: informar, sem reprovar
  por ele.
- **Cache.** Informar o custo real e o custo sem cache. Comparar modelos pelo segundo.
- **Modelos.** Oito econômicos, um local e um premium de referência. O local custa zero e já é aceito pelo jogo, mas depende
  da máquina, que não verifiquei.
- **Casos inéditos.** De preferência com frases reais do playtest, escolhidas e rotuladas por quem não escreveu a instrução.

## 6. Menor caminho até jogar

| Ordem | Etapa | Esforço | Custo de inferência | Por quê |
|---|---|---|---|---|
| 1 | **QA**, em andamento | julgamento | zero | Os votos humanos valem mais que o selo: servem de gabarito para a próxima versão do instrumento. |
| 2 | **RESP.01**, após gerar os pacotes | pequeno | zero | Melhora a experiência com qualquer modelo. |
| 3 | **JOGO.01**, rota paga no jogo | médio | zero | Teto por sessão, contrato configurável e botões quando o modelo falhar. Reaproveita a reserva de orçamento do laboratório. Testada com simulação. |
| 4 | **QA.02**, reduzida | pequeno | zero | Corrige A-03, A-06 e o que os votos provarem. Confere contra os votos humanos. |
| 5 | **PLAY.01**, playtest só com o mantenedor | pequeno | teto próprio | Mostra se é divertido e produz frases reais. |
| 6 | **Benchmark** em três etapas | médio | teto próprio | Escolhe o modelo, com casos melhores. |
| 7 | **NÚCLEO.06**, narrador | médio | teto próprio | Deve ser a maior parte do custo e da graça do jogo. |

**Unir, adiar e eliminar:**

- R4.A e R4.B: adiar, com a condição da resposta 2.
- CTX.01: adiar, com a condição da resposta 4.
- BENCH.02: eliminar como bateria. A homologação operacional é o playtest com o finalista.
- QA.02 e RESP.01: manter separadas, porque uma muda o jogo e a outra muda a régua. Congelar a nova versão do instrumento só
  depois das duas.

**Um problema da sequência original.** A QA homologa o `r3b.2`, e a QA.02 cria outro instrumento. A aprovação não passa
de um para o outro. Com o A-03 crítico já demonstrado, o `r3b.2` não deve ser a régua do benchmark mesmo que passe no gate.
Por isso a QA.02 precisa ser conferida contra os votos humanos, e o benchmark precisa de uma amostra julgada por pessoas.

**A decisão mais importante é o playtest antes do benchmark.** O melhor finalista ficou em 25 de 32, abaixo do mínimo, e
isso não muda. Jogar com ele seria teste supervisionado, não aprovação. A favor: zero efeitos indevidos em 128 respostas,
nem materiais nem menores, cobrança impossível sem aceite, e Desfazer. Contra: mover, atacar, usar item ou aceitar missão sem pedido ainda pode ser
executado, e Desfazer não torna isso aceitável. Só o mantenedor pode aceitar esse risco, em campanha descartável.

**Quando parar:**

- Nenhum modelo passa da etapa 2: não criar R4 por reflexo. Manter botões e texto com simulação ou modelo local, e rever o
  desenho da entrada por texto.
- O playtest é chato mesmo sem erros: parar o refino do intérprete e ir para o narrador.
- O intérprete passa de metade do custo de campanha: só então otimizar contexto.

## Onde concordo com o GPT

Prioridade ao determinístico, segurança antes do custo, instrumentos com versão, critérios fixados antes, narrador só sobre
fatos e nada de roteamento que dependa de uma interpretação ainda não feita.

## Limites deste parecer

- Custos usam a tarifa flex do `openai/gpt-5.1` na triagem. Outros modelos têm outros preços e gastam raciocínio de outro
  jeito.
- “60 pedidos por hora” e o tamanho da narração são suposições. O playtest os mede.
- A divisão de tokens entre fixo e contexto é estimada por regressão sobre 16 pedidos.
- Esforço é relativo, sem prazo.
