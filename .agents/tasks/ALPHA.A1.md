# ALPHA.A1 — "Vou até Bram" não pode tirar Lia do lugar

Bloco A, primeira frente. Dono: Prometeu (Claude), em conversa própria. Revisão: Têmis, em outra conversa.
Base: master depois do merge da COORD.01, ou `679ab22`. Offline, mock, US$ 0. Modo fluido continua desabilitado.

## Evidência do primeiro playtest (20/12/2026)

Lida em 21/12 com autorização de Lucas, somente leitura, de uma cópia do armazenamento local da sessão Alpha.
Nada foi alterado nem versionado. Só os campos abaixo foram extraídos.

| Diário | Local | Pedido | Ação | Resultado |
|---|---|---|---|---|
| 33 de 55 | Pátio | "Vou até Bram" | revisada | esclarecimento: "Não reconheci esse lugar. Saídas visíveis: …" |
| 51 de 55 | Estalagem Azul, Bram presente, após descansar e consultar o inventário | "Vou até Bram" | revisada | sucesso, etapa `mover`, evento `mover → patio` |

- Confirmado: no turno 51 a proposta passou pela revisão e foi aprovada, e o motor moveu Lia ao pátio. O texto
  exibido foi a descrição do pátio, sem narrador generativo.
- Não persistido: a etapa bruta do intérprete (o `alvo`) e o cartão de revisão. O diário guarda só tipo e resultado.
- Inferência: o cartão é montado por `descrever()` em `servidor/alpha/revisao.js`, que usa a mesma resolução de
  referência do motor. Ele deve ter mostrado "Pátio da fortaleza" como destino, como se a pessoa o tivesse pedido.
- O turno 33 é compatível com alvo textual "Bram", que não corresponde a lugar e vira esclarecimento.
  O turno 51 só é compatível com alvo nulo (resolvido para a única saída) ou com o modelo escolhendo `patio`.

## Reprodução sintética (21/12, base `679ab22`)

Cenário público da estalagem em `avaliacao/cenarios.js`, `jogada.resolver` com R3 `{ acao: 'mover' }`:

| alvo | Resultado |
|---|---|
| `null` | evento `mover → patio` |
| `bram` | esclarecimento, sem evento |

Causa provável: o contrato R3 diz "mover … sem destino dito, alvo null". Bram é pessoa, então o modelo tende ao alvo
nulo. `referencias.escolher` aceita o único candidato de uma referência implícita, e a estalagem tem uma só saída.
A proteção por citação de `jogada.preparar` (NUCLEO-R3A-004) cobre itens e adversários, não o movimento.
Esta reprodução mostra um caminho suficiente. Não prova que foi o caminho da sessão real.

## Critérios de aceite

1. Na estalagem com Bram presente, "Vou até Bram" com alvo nulo, `bram` ou `patio`: nenhum evento, nenhuma
   cobrança e resposta clara de que Bram está ali. Não abrir conversa ou oferta automaticamente.
2. O cartão de revisão não apresenta um destino que a frase não citou.
3. Contraprovas: "Saio da estalagem" (alvo nulo, saída única) vai ao pátio; "Volto até a fortaleza" vai ao pátio;
   "Vou à estalagem procurar Bram", a partir do pátio, entra na estalagem.
4. "Vou até Bram" a partir do pátio entra na estalagem ou pede esclarecimento. Nunca outro destino.
5. Comparação só por palavras inteiras, como na R3A-004. Sem expressões regulares de linguagem e sem mudar o contrato
   R3, os exemplos ou o intérprete sem decisão de Lucas.
6. Regressões que falham em `679ab22`. Núcleo, demonstração, ciclo e `node --test tests/*.test.js` verdes. Fluxo
   conferido no Alpha com mock.
