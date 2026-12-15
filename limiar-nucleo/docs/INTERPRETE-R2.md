# 05.R2 · Intérprete simplificado e resolução contextual

Base `2d03e80` (funcional `7a274fb`). O acervo de 72 frases, os estados, as faces, os efeitos esperados
e a camada R1 permanecem intactos. O contrato 05 continua executável para replays.

## Contrato anterior e revisado

| Aspecto | `nucleo-05` (R1) | `nucleo-05r2` |
|---|---|---|
| Passos | 1 a 3, sem aviso de excesso | 1 a 2 e `excedente` obrigatório. O servidor avisa o que não foi feito |
| Referências | ID livre de até 64 caracteres, validado só na execução | Enum dos IDs conhecidos na cena, `referencia` textual ou ambos nulos |
| Consulta | `informar` com 15 assuntos, três deles IDs de ofertas | `informar` com 8 temas ligados a fontes de fatos e `sobre` com a entidade |
| Esclarecer | Sem parâmetros e com pergunta genérica | `opcoes` com IDs conhecidos. A pergunta nomeia os candidatos |
| Compra | `oferta` e `quantidade`. Débito imediato | `total` declarado ou nulo. Sem total aceito, o servidor apresenta os termos |
| Confirmação elíptica | Inferida pelo modelo a partir do texto recente | `confirmar` retoma apenas `termos` da última interação, revalidados |
| Tipos de passo | 20 | 21 (`confirmar` incluído) |
| Instrução fixa | 901 caracteres | 1.575 caracteres |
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
  usa `outro` e recebe a falta de informação, sem conteúdo inventado (F004, F005, F018).

## Mudanças mecânicas e justificativa

Nenhuma mudança em eventos, formato do estado, aventura, combate, rolagens ou botões. Saves continuam
compatíveis. Pelo texto, no contrato R2:

1. Pedido de compra sem preço aceito não debita. A resposta `confirmacao` apresenta quantidade e total e
   grava `termos` na interação (F023). Total divergente gera a mesma resposta com a divergência explícita (F027, F025).
2. Duas compras no mesmo pedido são validadas juntas. Sem os dois totais aceitos, a resposta apresenta a
   proposta conjunta com o total. Se o saldo não cobre o total, nada é cobrado (F064).
3. `confirmar` executa os termos da última interação visível somente se cada oferta continua disponível
   pelo mesmo total. Sem antecedente, ou após qualquer nova interação, pede esclarecimento sem efeito.
4. Referência implícita com candidato único executa. Com vários candidatos ou nenhum, a etapa não tem efeito,
   não consome turno e não troca um alvo indisponível por outro elegível.
5. Uma sequência interrompida informa os passos não executados. O excesso acima de dois passos também é informado.
6. A resposta de alcance declara que a cena não tem ângulos, cobertura nem linha de visão (F044). Caminho
   informa a passagem ou a rota pelos lugares conhecidos (F003, F006, F020).

A projeção HTTP ganhou `referencias` (sem as palavras de correspondência) e `termos` nas interações comerciais.

## Representabilidade e avaliação

`avaliacao/r2.js` reescreve cada leitura consolidada da R1 no contrato R2. A tradução é mecânica, e as
exceções estão no código: F004, F008, F023, F027, F044, F045, F063, F064 e F066 ganham a leitura específica
como referência principal. Leituras genéricas aceitas pela R1 continuam aceitas, e as lacunas da R1
continuam lacunas. A leitura de três passos de F056 deixa de existir. A de dois passos permanece.
F005 e F018 conferem “Não há informação” em vez dos textos fixos removidos.

Com propostas de referência no MockProvider, os 72 casos passam integralmente: intenção, mecânica, resposta
e zero críticos. Isso mede representabilidade e execução, não compreensão linguística. Nenhum modelo foi
avaliado e nenhum foi aprovado. Ficam inalterados o critério de 65/72 e zero erros materiais, assim como o
denominador e o corpus. Os oito casos reservados não estão no repositório e não foram consultados.

Uma referência textual é equivalente quando contém as palavras da referência esperada ou resolve, na cena,
para o mesmo ID. A comparação de passos fica em `igualR2`. A R1 continua usando igualdade estrita.

## Verificação

- `node --test limiar-nucleo/testes/*.test.js`: 100 aprovados, 11 deles em `testes/r2.test.js`.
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

## Limitações

- O MockProvider não estima a qualidade linguística. Um modelo real ainda pode preencher IDs em vez de nulos,
  escolher outro tema ou não normalizar sinônimos. Uma referência como “taverna” só é resolvida se o modelo a
  normalizar para o substantivo usado no nome (“estalagem”). Caso contrário, o servidor responde que não vê
  a passagem ou pergunta.
- A correspondência textual compara palavras inteiras de nomes, IDs e papéis, sem sinônimos nem radicais.
- Entre as pessoas conhecidas estão as presentes e as que estão em lugares já visitados.
- A instrução e o schema ficaram maiores. O schema dinâmico com `anyOf` e `null` não foi testado em
  provedores reais. A sondagem Ollama opcional não foi feita, pois não há Ollama neste ambiente.
- A confirmação elíptica cobre só propostas comerciais do servidor. O aceite de suborno continua sendo
  `subornar` (F065), com o preço público das opções da entrada.
- O rumor sobre trabalho continua sendo o texto fixo da fatia.
