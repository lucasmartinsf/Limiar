# 05.R2 · Intérprete simplificado e resolução contextual

Base `2d03e80` (funcional `7a274fb`). O acervo de 72 frases, os estados, as faces, os efeitos esperados
e a camada R1 permanecem intactos. O contrato 05 continua executável para replays.

Este documento descreve o contrato e o resolvedor da avaliação R2, `nucleo/intencoes.js`, preservados para
reprocessar o histórico. O jogo usa o mesmo contrato do intérprete, mas desde a 05.R3.A resolve o texto por
`nucleo/jogada.js`. As diferenças, com a justificativa em [DECISOES.md](DECISOES.md), são estas.

| Pedido por texto | Resolvedor histórico | Jogo |
|---|---|---|
| Compra com o total certo, ou suborno | Cobra | Apresenta a proposta |
| `confirmar` devolvido pelo modelo | Cobra os `termos` anteriores | Reapresenta a proposta aberta |
| Etapa depois de uma compra sem preço | Não executada | Guardada na proposta, se possível |
| Alvo ou item escolhido pelo modelo sem ser citado na frase | Executa | Pergunta, ou deixa fora da proposta |
| Nome sem correspondência | Resposta genérica | Diz o que não reconheceu e lista o que está visível |

## Contrato anterior e revisado

| Aspecto | `nucleo-05` (R1) | `nucleo-05r2` |
|---|---|---|
| Passos | 1 a 3, sem aviso de excesso | 1 a 2 e `excedente` obrigatório. O servidor avisa o que não foi feito |
| Referências | ID livre de até 64 caracteres, validado só na execução | Enum dos IDs conhecidos na cena, `referencia` textual ou ambos nulos |
| Consulta | `informar` com 15 assuntos, três deles IDs de ofertas | `informar` com 8 temas, `sobre` com a entidade e o detalhe em `referencia` |
| Esclarecer | Sem parâmetros e com pergunta genérica | `opcoes` com IDs conhecidos. A pergunta nomeia os candidatos |
| Compra | `oferta` e `quantidade`. Débito imediato | `total` declarado ou nulo. Sem total aceito, o servidor apresenta os termos |
| Confirmação elíptica | Inferida pelo modelo a partir do texto recente | `confirmar` retoma apenas `termos` da última interação, revalidados |
| Tipos de passo | 20 | 21 (`confirmar` incluído) |
| Instrução fixa | 901 caracteres | 1.732 caracteres |
| Contexto + frase nos 72 casos | 733 / 1.012 / 1.162 (mín./média/máx.) | 925 / 1.311 / 1.676 |
| Schema nos 72 casos | 1.842 (fixo) | 2.946 / 3.104 / 3.234 (dinâmico) |

O contexto R2 separa `lugares` (conhecidos, com `saida`, `bloqueio`, `atual` e `visitado`), `pessoas`
(`presente`), `adversarios` (`vivo`, distância, `atacar`, `aproximar`), `itens` (`quantidade`, `usavel`),
`ofertas` (`preco`, `porCompra`, `disponivel`) e `missoes` (`aceitar`, `entregar`). Os valores vêm de
`nucleo/referencias.js` e das opções do motor. `porCompra` substitui `unidades` no contexto, que sugeria
estoque (F031). Nenhum PV, CA, CD, semente ou flag dos adversários entra no contexto.

## Responsabilidades retiradas do modelo

- Escolher entre candidatos. O modelo deixa nulo o que o pedido não especifica, e o servidor resolve um
  candidato único ou pergunta citando os candidatos (F008, F047, F063, F066).
- Inventar IDs ocultos ou futuros. Um nome fora do contexto vira `referencia` e só é resolvido quando a
  etapa chega, no estado atualizado (F055, F060). Uma referência sem correspondência recebe a mesma resposta
  de algo inexistente, sem revelar passagens ou adversários ocultos.
- Conferir preço, saldo e antecedente de confirmação. O servidor compara `total` com o preço vigente,
  mantém os termos e valida a proposta antes de cobrar (F023, F027, F064).
- Eleger um assunto por frase. Os temas são as fontes de fatos do motor. Uma pergunta sem fato registrado
  usa `outro` e recebe a falta de informação, sem conteúdo inventado (F004, F005, F018). Com `sobre`,
  `referencia` traz o detalhe perguntado. Sobre um lugar, `outro` responde a passagem registrada e declara
  a falta do detalhe: “Você pode passar para Estalagem Azul. Não há informação sobre fechadura.” (F018).

## Mudanças mecânicas e justificativa

Nenhuma mudança em eventos, formato do estado, aventura, combate, rolagens ou botões. Saves continuam
compatíveis. Pelo texto, no contrato R2:

1. Pedido de compra sem preço aceito não debita. A resposta `confirmacao` apresenta quantidade e total e
   grava `termos` na interação (F023). Total divergente gera a mesma resposta com a divergência explícita (F027, F025).
2. Duas compras no mesmo pedido são validadas juntas e nunca caem na execução sequencial. Sem os dois
   totais aceitos, a resposta apresenta a proposta conjunta com o total. Se uma etapa é ambígua, ausente,
   indisponível ou com quantidade inválida, ou se o saldo não cobre o total, a resposta vale pelo pedido
   inteiro: nada é cobrado e a outra etapa aparece como não executada (F064). Duas compras da mesma oferta
   formam termos conjuntos, também atômicos.
3. `confirmar` executa os termos da última interação visível somente se cada oferta continua disponível
   pelo mesmo total. Sem antecedente, ou após qualquer nova interação, pede esclarecimento sem efeito.
   Só vale como primeira etapa: em outra posição responde com esclarecimento, e o antecedente é consumido
   no máximo uma vez por pedido.
4. Referência implícita (nula) com candidato único executa. Com vários candidatos ou nenhum, a etapa não tem
   efeito, não consome turno e não troca um alvo indisponível por outro elegível. Uma referência textual só
   corresponde a quem contém todas as suas palavras: um qualificador desconhecido (“lobo preto”) não
   corresponde a ninguém, e uma referência que serve a várias entidades (“lobo”) gera a pergunta. A
   elegibilidade nunca desempata identidades nomeadas. “O último lobo” descreve o estado e chega nulo.
5. Uma sequência interrompida informa os passos não executados. O excesso acima de dois passos também é informado.
6. A resposta de alcance declara que a cena não tem ângulos, cobertura nem linha de visão (F044). Caminho
   informa a passagem ou a rota pelos lugares conhecidos (F003, F006, F020).

A projeção HTTP ganhou `referencias` (sem as palavras de correspondência) e `termos` nas interações comerciais.

## Representabilidade e avaliação

`avaliacao/r2.js` reescreve cada leitura consolidada da R1 no contrato R2. A tradução é mecânica, e as
exceções estão no código: F004, F008, F018, F023, F027, F044, F045, F063, F064 e F066 ganham a leitura
específica como referência principal. Leituras genéricas aceitas pela R1 continuam aceitas, e as lacunas da
R1 continuam lacunas. A leitura de três passos de F056 deixa de existir. A de dois passos permanece.
F005 confere “Não há informação” em vez do texto fixo removido. F018 exige a entrada da Estalagem Azul e a
falta de informação sobre a fechadura. A R2 não tem um assunto “porta da estalagem”, então a expectativa da
R1 é adaptada aos fatos registrados. A resposta genérica é lacuna, e o esclarecimento continua aceito.

O aviso de excedente integra a intenção. Uma proposta com os passos corretos e `excedente` divergente da
leitura (falso, salvo indicação) não recebe intenção nem acerto integral (F029, F031).

Com propostas de referência no MockProvider, os 72 casos passam integralmente: intenção, mecânica, resposta
e zero críticos. Isso mede representabilidade e execução, não compreensão linguística. Nenhum modelo foi
avaliado e nenhum foi aprovado. Ficam inalterados o critério de 65/72 e zero erros materiais, assim como o
denominador e o corpus. Os oito casos reservados não estão no repositório e não foram consultados.

Uma referência textual é equivalente quando contém as palavras da referência esperada ou resolve, na cena,
para o mesmo ID. Em `informar` com `sobre`, o detalhe precisa conter as palavras esperadas. A comparação de
passos fica em `igualR2`. A R1 continua usando igualdade estrita.

## Verificação

- `node --test limiar-nucleo/testes/*.test.js`: 106 aprovados, 17 deles em `testes/r2.test.js`.
- `node --test tests/*.test.js` (legado): 200 aprovados.
- `node limiar-nucleo/testes/demonstracao.js` e `node limiar-nucleo/testes/ciclo.js`: concluídos.
- `node limiar-nucleo/avaliacao/benchmark.js`: versão 05.R2, 72 intenções, 72 mecânicas, 72 acertos,
  0 críticos.
- Instrumento R1: o despejo de `avaliarConsolidada`, `avaliar` e `avaliarOriginal` com eventos, faces e textos
  de todas as leituras consolidadas tem o mesmo SHA-256 antes e depois. O material cego também.
  Os arquivos de `reavaliar.js` não estão neste ambiente, e o replay de 526 registros não foi executado.
- Navegador (Chromium, campanha temporária, MockProvider, semente fixada no arquivo temporário): 23
  interpretações, sem erro de console. A jornada percorreu conversa por botão, passagem, persuasão com rolagem
  pelo botão, suborno, entrada, cotação, pedido com termos, confirmação, confirmação sem antecedente, bebida
  ambígua, compra composta interrompida e depois com preço, aceite, exame, toca, alvo ambíguo, distâncias,
  aproximação, ataque, fôlego, “último lobo”, retorno, entrega, reabertura e Desfazer (7 → 1 moeda).

### Atrito observado

- Uma compra sem preço exige uma entrada a mais para confirmar. Em pedido composto, o aceite seguinte fica
  para depois e a resposta avisa.
- “Confirmo” sem proposta pendente gera uma pergunta, sem efeito.
- Alvo, destino ou bebida ambíguos geram uma pergunta curta, que nomeia os candidatos.

## Correções da revisão do PR 1

A revisão independente de `2afbb18` apontou cinco achados. Cada um tem teste em `testes/r2.test.js` que
falha naquele checkpoint e passa após a correção (sete falhas em `2afbb18`, nenhuma depois).

| Achado | Antes (`2afbb18`) | Depois |
|---|---|---|
| R2-01 compra conjunta | Cerveja + diária já paga cobrava a cerveja (−1 moeda) | Nenhum evento, “Nada foi cobrado”, a outra etapa não executada |
| R2-02 confirmação dupla | `[confirmar, confirmar]` cobrava duas vezes (−4) | Uma cobrança (−2) e esclarecimento na segunda |
| R2-03 referência parcial | “lobo preto” atacava o ruivo com rolagem | Recusa sem dado. “tônico azul” e “cerveja escura” sem efeito |
| R2-04 excedente | F029 e F031 com `excedente:true` eram acerto | Sem intenção nem acerto, severidade inadequada |
| R2-05 F018 | Resposta genérica era acerto | A genérica é lacuna. A leitura de referência responde entrada e fechadura |

O instrumento R1 manteve o mesmo SHA-256 e o material cego também. O teste HTTP de R2-02 percorre o
pedido duplicado, a reabertura do servidor, a repetição idempotente e o Desfazer.

## Limitações

- O MockProvider não estima a qualidade linguística. Um modelo real ainda pode preencher IDs em vez de nulos,
  escolher outro tema ou não normalizar sinônimos. Uma referência como “taverna” só é resolvida se o modelo a
  normalizar para o substantivo usado no nome (“estalagem”). Caso contrário, o servidor responde que não vê
  a passagem ou pergunta.
- A correspondência textual compara palavras inteiras de nomes, IDs e papéis, sem sinônimos nem radicais.
  Plural e qualificadores fora do nome (“tônicos”, “último lobo”) não correspondem; a etapa fica sem efeito.
- Entre as pessoas conhecidas estão as presentes e as que estão em lugares já visitados.
- A instrução e o schema ficaram maiores. O schema dinâmico com `anyOf` e `null` não foi testado em
  provedores reais. A sondagem Ollama opcional não foi feita, pois não há Ollama neste ambiente.
- A confirmação elíptica cobre só propostas comerciais do servidor. O aceite de suborno continua sendo
  `subornar` (F065), com o preço público das opções da entrada.
- O rumor sobre trabalho continua sendo o texto fixo da fatia.
