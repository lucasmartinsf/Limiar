# Roadmap vigente

Mantido por Cronos. Revisto em 24/12/2026, a pedido de Lucas ("adapta o roadmap conforme achar necessário"), depois da
auditoria geral, dos estudos de 23/12 e do 2º playtest. Substitui a ordem de 21/12, que ia direto ao narrador.
Cada item diz se está **decidido** por Lucas, se é **proposta** de Cronos ou se **precisa do ok** dele antes de começar.

A meta, a ordem dos blocos e a gaveta são **proposta** de Cronos até Lucas confirmar.

**Meta única até a Alpha restrita:** uma aventura curta que Lucas queira jogar de novo. O que não aproxima disso espera.

## O que o 2º playtest mostrou

Sessão de 24/12 na `a8af193`: 36 pedidos ao Luna, US$ 0,0023, sem falha operacional. Nenhum erro grave, 11 erros médios
(6 de leitura, 3 do motor, 2 dos dois), 8 pedidos sem resposta do mundo e 4 respostas secas. No combate, nenhum dos seis
pedidos escritos virou a ação pedida, e foi ali que Lucas quis parar. Na mesma aventura jogada no ChatGPT, de 39 falas e
ações, 11 o motor já resolve, 15 pedem só texto com conteúdo e 13 pedem regra ou estado novo.
Valeu a **regra 1** da [ficha](tasks/PLAYTEST.02-FICHA.md): corrigir a interação antes. A classificação é de Cronos, sem segunda
revisão, e vem de uma pessoa e uma sessão. As frases da sessão não entram no repositório, que é público.

## Bloco B — o mundo responde (proposta)

Pontos na escala do [ESFORCO](ESFORCO.md), só construção; com especificação e revisão, A1 a A5 custaram cerca do dobro.

| Item | O que Lucas percebe | Pontos | Situação |
|---|---|---:|---|
| **B0 — testes de navegador** | Nada. Três dos seis roteiros de navegador falham desde a A3, porque esperam a mesa de antes dela. Atualizá-los e rodar os seis em toda entrega que mexa na mesa | 2 | proposta |
| **B1 — entender no combate e na missão** | A resposta a uma pergunta do jogo completa o pedido que a gerou. Pronome vale para o único adversário ao alcance. Com o trabalho em jogo, dá para pedir, aceitar e relatar falando. Dá para ir a um lugar já visitado que não é vizinho | 5 | proposta. Só servidor e motor, sem gasto. O erro que for apenas de leitura do modelo espera a revisão da instrução, junto de B2 ou B4 |
| **B2 — ação improvisada** | Empurrar, chutar, esquivar ou assustar vira um teste com efeito de uma lista curta e fechada. A IA escolhe o mais próximo e guarda o jeito descrito; o motor diz a dificuldade, rola e aplica; o que não cabe é recusado com motivo | 8 | precisa do ok: regra nova, contrato R3 e conferência paga, de centavos |
| **B3 — conteúdo destravado** | Dá para corrigir e ampliar a aventura sem perder partidas. Cada campanha abre com a versão da aventura em que nasceu; as falas saem do código do motor | 5 | precisa do ok (formato e leitura de saves); Atena confere |
| **B4 — personagens que respondem** | Bram, Nara e Rui falam com voz própria. Cada um tem uma lista do que sabe, do que esconde e a quem contaria; a IA cria a fala só com isso, sem poder mexer em moedas, itens, missão ou combate. Se a fala falhar, vale um texto escrito | a estimar | precisa do ok (muda a especificação do narrador e tem gasto por fala); Lucas aprova as listas. Depende de B3 |
| **B5 — luta com risco** | Os lobos ameaçam. Hoje Lia vence 100% das simulações (Typhon, 4.000 lutas, refeitas na auditoria), então improvisar ainda não muda o desfecho | 3 | precisa do ok (quanto risco). Depende de B3 e deve vir perto de B2 |
| **B6 — argumento que conta** | Um bom argumento a Nara pesa mais que um insulto. A IA só classifica a fala em lista fechada; o motor decide o efeito | 5 | precisa do ok (contrato R3); cabe na mesma revisão de instrução de B2 ou B4 |
| **B7 — mesa mais legível** | Os três primeiros passos do estudo de interface: incômodos já registrados, campo de escrever sempre à vista e pedido em português de jogador | 8 | proposta. Desceu: a mesa não foi o que pesou na sessão |

**Escolha de Lucas, depois de B0 e B1:** B2 antes de B3 e B4 (recomendação de Cronos, porque ele parou no combate) ou B3 e B4
antes de B2. A terceira saída, ligar o narrador já especificado, é a mais barata, mas ele só reconta o que o motor
respondeu: onde não há conteúdo, continuaria sem.

- **Mudanças na instrução do R3 vão juntas**, com uma conferência paga por rodada, e não uma por item.
- **As regras de B2 e B5 são da aventura atual.** Não são cânone do Limiar nem importam regras de D&D.
- **Uma sessão curta de Lucas depois de B1 e depois de cada item grande**, com a mesma contagem da ficha. Referência para
  comparar: 11 erros médios em 36 pedidos e 0 de 6 no combate.

**3º playtest** ao fim do bloco. Passa se Lucas quiser jogar de novo sem ser por teste. Se não passar, a conversa é sobre o
produto, não sobre a próxima função.

## Bloco C — Alpha restrita

Proposta: três convidados jogam no computador de Lucas. O jogo só abre na própria máquina e usa a chave dele;
jogar à distância pediria hospedagem, contas e controle de gasto, e isso não se constrói antes de alguém querer voltar.
Critério proposto pelo Typhon, **precisa do ok**: se ninguém quiser uma segunda sessão, parar de ampliar e repensar.

## Na gaveta

Estudos guardados e válidos. **Proposta:** nenhum abre antes do 3º playtest. Lucas ainda não decidiu quando entram o D&D e
a interface; se ele escolher outra ordem, vale a dele.

- **D&D (SRD 5.2.1)** (decidido: sistema separado) e **regras próprias do Limiar**. São dois sistemas novos além das regras
  atuais de Lia. Só um entra primeiro, e Lucas escolhe qual. B3 já prepara a parte comum, que é ter mais de uma aventura.
  0 PV é decidido junto. O teste das regras próprias no papel não usa código e pode ser feito quando Lucas quiser.
- **Aparências Gravura e Penumbra** (decidido: as duas, com troca) e **um aceite por frase** (24 e 25 pontos). Entram
  depois que a conversa funcionar. Proposta da Teia, sem resposta de Lucas: Gravura antes da Penumbra.
- **Mundo**: escrever não depende de código e segue no ritmo de Lucas. Não entra no repositório, que é público.
- **Avaliador QA.02 e REF.01**: continuam suspensos. Cronos recomenda encerrar de vez, o que **precisa do ok**.
- **Benchmark completo de modelos para o papel de mestre** (pedido de Lucas em 26/12, sem data). O GPT-6 Luna foi escolhido
  por critérios de interpretação, não de narração e condução. Medir condução, respeito às regras e aos segredos, português,
  espera e custo, com critérios fixados antes. Só começa a pedido de Lucas e com gasto autorizado.
- **Atena**, a partir de 28/12: os três pontos do Bloco A numa sessão só, junto com a revisão de B3.

## Como trabalhar neste bloco

- Uma frente por vez. Tarefa de até 3 pontos leva a especificação no próprio PR, com uma revisão da Têmis.
- Nenhum estudo novo enquanto houver item do Bloco B aberto. Mnemosine e Teia entram por tarefa.
- Restrições que continuam: modo fluido desligado; sem benchmark novo nem inferência paga sem ok; sessão real só com Lucas;
  merges pela COORD-007.

## Feito

COORD.01; Bloco A (A1 a A8, PRs #44 a #63); auditoria interina do Bloco A; Typhon (COORD-009); ficha com "seco" e "sem
resposta do mundo" separados (PR #65); 2º playtest e comparação com o ChatGPT (24/12). Ordem anterior no Git e na [proposta do GPT](ROADMAP-REFINO-PROPOSTA.md) (histórica).
