# Roadmap vigente

Mantido por Cronos. Revisto em 24/12/2026, a pedido de Lucas ("adapta o roadmap conforme achar necessário"), depois da
auditoria geral e dos estudos de 23/12. Substitui a ordem de 21/12, que ia do 2º playtest direto ao narrador.
Cada item diz se está **decidido** por Lucas, se é **proposta** de Cronos ou se **precisa do ok** dele antes de começar.

A meta, a ordem dos blocos e a gaveta são **proposta** de Cronos até Lucas confirmar.

**Meta única até a Alpha restrita:** uma aventura curta que Lucas queira jogar de novo. O que não aproxima disso espera.

## Agora

1. **2º playtest** (decidido): Luna, teto de US$ 1,00, em 27/12 ou antes. Nada entra na master até Lucas jogar.
2. **Comparação com o ChatGPT** (em preparo por Lucas, com roteiro do Typhon): depois do Limiar e da ficha, nunca antes.

## Bloco B — o mundo responde (proposta)

B0 vem primeiro. O resto segue as regras da [ficha](tasks/PLAYTEST.02-FICHA.md), fixadas antes da sessão (tabela abaixo).
Sem B1, nem uma frase do arquivo da aventura pode mudar sem travar as partidas salvas.
Pontos na escala do [ESFORCO](ESFORCO.md), só construção; com especificação e revisão, A1 a A5 custaram cerca do dobro.

| Item | O que Lucas percebe | Pontos | Situação |
|---|---|---:|---|
| **B0 — testes de navegador** | Nada. Três dos seis roteiros de navegador falham desde a A3, porque esperam a mesa de antes dela. Atualizá-los e rodar os seis em toda entrega que mexa na mesa | 2 | proposta |
| **B1 — conteúdo destravado** | Dá para corrigir e ampliar a aventura sem perder partidas. Cada campanha abre com a versão da aventura em que nasceu; as falas saem do código do motor | 5 | precisa do ok (formato e leitura de saves); Atena confere |
| **B2 — perguntas com resposta** | Bram, Nara e Rui respondem sobre o que sabem. Cada um tem uma lista fechada de assuntos: o que sabe, o que esconde e a quem contaria. O motor escolhe a resposta, sem IA nova; assunto fora da lista continua sem resposta. As leituras do playtest (A7) mostram que assuntos o Luna devolve | 5 | proposta; Lucas aprova o texto |
| **B3 — argumento que conta** | Um bom argumento a Nara pesa mais que um insulto. A IA só classifica a fala em lista fechada; o motor decide o efeito | 5 | precisa do ok (muda o contrato R3 e exige conferência paga, de centavos) |
| **B4 — mesa mais legível** | Os três primeiros passos do estudo de interface: incômodos já registrados, campo de escrever sempre à vista e pedido em português de jogador | 8 | proposta |
| **B5 — luta com risco** | Os lobos ameaçam. Hoje Lia vence 100% das simulações (Typhon, 4.000 lutas, refeitas na auditoria) | 3 | precisa do ok (quanto risco); depende de B1 |
| **B6 — voz** | O narrador, ou a fala de Bram gerada dentro da ficha dele. Se B2 já existir, a instrução usa o que cada pessoa sabe | a estimar | precisa do ok (arquitetura e gasto) |

| O que a ficha disser | Ordem depois de B0 |
|---|---|
| Regra 1 ou 3, erro grave, não ser entendido, cartões, tela ou espera | A correção apontada; B4 se for a tela ou os cartões; depois B1 e B2 |
| Regra 4, o mundo não respondeu | B1; depois Lucas escolhe entre B2, B3 e a fala gerada de B6. Cronos recomenda B2, B3, B4, B5 e B6 |
| Regra 5, texto seco, ou nada incomodou | B6 com o narrador, com o ok de Lucas; depois B4 e B1 |
| Regra 2 ou 6, sem evidência | B1 e nova sessão curta, ou a prioridade que Lucas escolher |

**3º playtest** ao fim do bloco. Passa se Lucas quiser jogar de novo sem ser por teste. Se não passar, a conversa é sobre o
produto, não sobre a próxima função.

## Bloco C — Alpha restrita

Proposta: três convidados jogam no computador de Lucas. O jogo só abre na própria máquina e usa a chave dele;
jogar à distância pediria hospedagem, contas e controle de gasto, e isso não se constrói antes de alguém querer voltar.
Critério proposto pelo Typhon, **precisa do ok**: se ninguém quiser uma segunda sessão, parar de ampliar e repensar.

## Na gaveta

Estudos guardados e válidos. **Proposta:** nenhum abre antes do 3º playtest. Lucas ainda não decidiu se D&D e a interface
vêm antes ou depois do narrador; se ele escolher outra ordem, vale a dele.

- **D&D (SRD 5.2.1)** (decidido: sistema separado) e **regras próprias do Limiar**. São dois sistemas novos além das regras
  atuais de Lia. Só um entra primeiro, e Lucas escolhe qual. B1 já prepara a parte comum, que é ter mais de uma aventura.
  0 PV é decidido junto. O teste das regras próprias no papel não usa código e pode ser feito quando Lucas quiser.
- **Aparências Gravura e Penumbra** (decidido: as duas, com troca) e **um aceite por frase** (24 e 25 pontos). Entram
  depois que a conversa funcionar. Proposta da Teia, sem resposta de Lucas: Gravura antes da Penumbra.
- **Mundo**: escrever não depende de código e segue no ritmo de Lucas. Não entra no repositório, que é público.
- **Avaliador QA.02 e REF.01**: continuam suspensos. Cronos recomenda encerrar de vez, o que **precisa do ok**.
- **Atena**, a partir de 28/12: os três pontos do Bloco A numa sessão só, junto com a revisão de B1.

## Como trabalhar neste bloco

- Uma frente por vez. Tarefa de até 3 pontos leva a especificação no próprio PR, com uma revisão da Têmis.
- Nenhum estudo novo enquanto houver item do Bloco B aberto. Mnemosine e Teia entram por tarefa.
- Restrições que continuam: modo fluido desligado; sem benchmark novo nem inferência paga sem ok; sessão real só com Lucas;
  merges pela COORD-007.

## Feito

COORD.01; Bloco A (A1 a A8, PRs #44 a #63); auditoria interina do Bloco A; Typhon (COORD-009); ficha com "seco" e "sem
resposta do mundo" separados (PR #65). Ordem anterior no Git e na [proposta do GPT](ROADMAP-REFINO-PROPOSTA.md) (histórica).
