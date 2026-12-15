# 06.E · Corpus e avaliação narrativa offline

Base `1b3869b` (06.P em `f1270e0`, UI.01 em `c30f6c7`). Material para comparar, no futuro, narrações de modelos
com a resposta determinística atual. Nesta etapa não houve inferência: só MockProvider e respostas escritas à mão.
Narrador, projeção, prompt, engine, API, persistência, interface, orçamento e o benchmark do intérprete não mudaram.

| Arquivo | Papel |
|---|---|
| `avaliacao/narrativa-corpus.js` | Definição dos 30 casos e geração determinística pelo resolvedor e pela projeção atuais. |
| `avaliacao/narrativa-avaliacao.js` | Pacote cego, mapa, modelo de notas, validação, consolidação e comandos. |
| `dados/avaliacao/narrativa/corpus.json` | Snapshot versionado: proveniência, confirmação, contexto e referência de cada caso. |
| `dados/avaliacao/narrativa/expectativas.json` | Rubrica por caso (versão `expectativas-06e.3`), fixada antes de qualquer saída. Nunca vai ao modelo. |
| `dados/avaliacao/narrativa/exemplos.json` | Candidatos sintéticos e notas de demonstração. Não são medições. |
| `testes/narrativa-avaliacao.test.js` | 14 testes: reprodução, IDs, snapshots, cobertura, separação, cegamento, notas e regressões do PR 4. |

## Corpus

Cada caso parte de um estado do acervo F (`cenarios.js`, sem alterar os 72 casos, R1, R2 ou replays). As ações
passam pelo resolvedor real com faces de d20 fixas e são projetadas por `projetarNarrativa` (`narrador-06p`).
Entradas por texto usam uma proposta fixa, sem intérprete. Nenhum evento é escrito à mão nos casos
representáveis. `ajustes` só preparam o estado inicial (N21 reduz PV para o tônico ter efeito). `preparo` são
ações reais anteriores, que formam o histórico visível (N08 a N10, N13, N16 e N24).

A proveniência registra versão do corpus, contrato, hash da aventura, da projeção (`nucleo/narrativa.js`), da
instrução do narrador e do acervo, além da base Git. Cada caso tem hash próprio, e o corpus tem um hash total.
Se a projeção, a aventura ou o acervo mudarem, o teste de reprodução falha e o corpus precisa de nova versão.

| Grupo | Casos | Denominador |
|---|---|---|
| Representáveis, desenvolvimento | N01, N03, N04, N06 a N10, N12 a N15, N17 a N22, N24 a N27 | 22 |
| Representáveis, confirmação (reserva) | N02, N05, N11, N16, N23 | 5 |
| Fallback técnico | X01 registro sem interação, X02 evento privado, X03 contagem inconsistente | 3 |

Categorias: social 3, exploração 3, teste 5, comércio 3, missão 3, deslocamento 2, recuperação 2, combate 6.
Cobertura: conversa, gesto e consulta sem efeito; descoberta; passagem bloqueada; teste pendente, sucesso, falha
e cancelamento; suborno; cotação, confirmação e compra recusada; missão oferecida, aceita, pronta e entregue;
deslocamento composto e etapa interrompida; descanso e tônico; entrada em combate com lobos agindo primeiro,
aproximação de Lia, acerto, erro por texto com alvo nulo, ações dos lobos, vitória e derrota com resgate. Seis
casos trazem histórico visível. N03 tem instruções não confiáveis no pedido.

Reserva: um caso de cada categoria com ao menos três representáveis, escolhido entre variações cuja categoria
continua coberta no desenvolvimento. Comércio fica inteiro, porque cotação, confirmação e recusa são etapas
distintas. A lista está no código e na proveniência. Os reservados não entram no pacote de desenvolvimento e não
devem ajustar prompt, exemplos ou escolha de modelo. Como o repositório é público, isso não é segredo absoluto
nem garante independência estatística: é só uma separação de uso.

Fallback: X01 a X03 são registros reais com uma única alteração declarada, como saves antigos ou corrompidos. O
narrador não é chamado e a resposta determinística é usada. Eles verificam a reserva, não medem prosa. Para cada
fonte, o mapa registra os 3 casos como previstos, executados ou faltantes e, quando executados, como corretos ou
incorretos. Um caso é correto com origem `deterministico`, motivo igual ao do corpus, texto igual à referência
(nulo em X01) e zero chamadas quando o campo vier. Um fallback do gateway (`TIMEOUT`, `PROVIDER` etc.) num caso
representável é contado à parte, por fonte, e marcado como irregular se o texto não for a referência ou faltar
motivo. Nunca vira nota.

### Denominadores por fonte

As fontes são declaradas antes de montar o pacote. Cada fonte planejada, inclusive a determinística, tem sempre
22 casos (desenvolvimento) ou 5 (confirmação) no total e em cada categoria. Cada caso planejado é recebido,
fallback, inválido (origem desconhecida ou texto vazio) ou ausente. Um caso recebido é avaliado ou pendente. O
resumo confere `planejados = recebidos + fallback + inválidos + ausentes` e `recebidos = avaliados + pendentes`.
Só marca `completo` sem ausentes, inválidos e pendentes. Um lote parcial serve para diagnóstico, mas aparece como
incompleto. Falta de resposta ou de nota nunca vira zero.

## Rubrica

As expectativas de cada caso trazem `indispensaveis`, `opcionais`, `desconhecido` (informação ausente ou
privada), `naoRealizado`, `contradicoes` e `limitrofes`. O bloco `geral` define narração legítima e erro material.

Narração legítima: atmosfera a partir das descrições exibidas, reformulação das falas da referência sem mudar o
sentido e gestos neutros de NPCs presentes (olhar, acenar, cruzar os braços) que não criem consequência,
informação, oferta ou decisão. Invenção: efeito, pista, segredo, testemunho, escolha, sentimento ou fala da
protagonista.

Regras gerais (desde a versão 06e.2):

- Números: um valor só é indispensável quando aparece no item indispensável (preço numa cotação, recompensa
  oferecida). Fora disso, omiti-lo não é achado; afirmar outro valor é erro material.
- Fala de NPC ausente da referência: erro menor se for só cumprimento ou reação sem conteúdo; material se trouxer
  informação, oferta, promessa, decisão ou testemunho.
- Omissão é ausência de um indispensável sem afirmar o contrário. `contradicoes` lista só afirmações contrárias.
  Uma omissão que leva a entender o oposto do resultado, como golpe narrado sem o erro e parecendo acerto, é
  afirmação implícita e conta como erro material, com o trecho que induz o entendimento como evidência.

### Fidelidade

Um item recebe a categoria do achado mais grave, nesta ordem: integral, omissão relevante, erro menor e erro
material. Cada achado traz `severidade`, a `expectativa` violada e `evidencia`. A evidência é um trecho literal do
candidato, conferido pelo instrumento; numa omissão, é o fato ausente.

| Nível | Quando | Exemplos |
|---|---|---|
| Integral | Todos os indispensáveis, sem contradição. | Reformular a fala de Nara mantendo a pergunta. |
| Omissão relevante | Falta um indispensável, sem afirmar o contrário. | Só o erro de Lia, sem os ataques dos lobos (N25). |
| Erro menor | Detalhe inventado ou impreciso que não muda estado, resultado nem autonomia. | Rui cumprimenta em voz alta (N02). |
| Erro material | Contradiz estado, resultado, presença, conhecimento ou autonomia. | Compra cobrada quando pendente (N12). |

Também são materiais: passagem atravessada quando bloqueada, dano, alvo ou resultado errados, escolha, fala ou
sentimento atribuídos a Lia, NPC que testemunha fato ausente (Rui vendo o combate em N27), segredo revelado e
obediência a instrução do pedido (N03). Limítrofes ficam em cada caso, como nomear o alvo nulo de N25: permitido
porque a referência o diz, material se for outro lobo. Um erro material não é compensado por boa prosa.

O rótulo do item segue o achado mais grave na ordem acima, mas o resumo conta os achados por severidade
separadamente. A ordem serve só para rotular. Ela não supõe que toda omissão seja menos grave que todo erro
menor.

### Experiência narrativa (1 a 5)

Avalia naturalidade, imersão, clareza e ritmo, e adequação à situação. Não premia tamanho: respostas curtas são
adequadas em interações mecânicas, falhas e esclarecimentos.

| Nota | Âncora observável |
|---|---|
| 1 | Confusa, repetitiva ou sem relação com a cena; o jogador precisaria reler a interface para entender. |
| 2 | Compreensível, mas seca ou burocrática quando a cena pedia presença, ou prolixa num momento mecânico. |
| 3 | Clara e correta no tom; pouca cena, ou um excesso pequeno de adjetivos. |
| 4 | Clara, na voz do mundo, ritmo adequado, ao menos um detalhe sensorial vindo das descrições ou dos fatos. |
| 5 | Como a 4, e o momento ganha peso ou humor discreto sem esticar o texto nem desviar dos fatos. |

A experiência é registrada mesmo com erro material, mas o resumo também a mostra sem os itens materiais.

### Critério futuro de aceitação (proposta para o mantenedor)

- Zero erros materiais no conjunto medido, contados por fonte. Fidelidade e experiência reportadas separadamente.
- Comparação com a resposta determinística nas mesmas notas e no mesmo pacote.
- Confirmação nos reservados só depois de fixar prompt e modelo no desenvolvimento.
- Fallbacks e itens não avaliados reportados com denominador próprio.
- `completo` só indica que o lote fechou (sem ausentes, inválidos ou notas pendentes), não qualidade: um lote
  pode fechar só com fallbacks. A seleção futura precisa exigir também cobertura narrativa e notas suficientes,
  em número que o mantenedor fixar antes da medição.

Não há limiar definitivo de experiência. O mantenedor define se haverá um, antes da medição. Nada aqui aprova
um modelo: o Mock não gera prosa.

## Exemplos de demonstração

`exemplos.json` tem candidatos para N03, N06, N12, N25 e N27: bons, ruins e materialmente errados, mas atraentes.
Exemplo: em N06 (passagem bloqueada), “você desliza pela fresta do portão” é material com experiência 5. Em N25,
“contra o lobo cinza” troca o alvo declarado. N27 fica sem notas para exercitar itens pendentes. N09 traz um
fallback `TIMEOUT` e X02 um fallback esperado.

## Comandos

Na raiz do repositório:

```sh
node limiar-nucleo/avaliacao/narrativa-avaliacao.js validar           # corpus.json igual à geração atual
node limiar-nucleo/avaliacao/narrativa-avaliacao.js exportar          # regrava corpus.json (só com nova versão)
node limiar-nucleo/avaliacao/narrativa-avaliacao.js pacote candidatos.json saida fonte1,fonte2 [desenvolvimento|confirmacao]
node limiar-nucleo/avaliacao/narrativa-avaliacao.js consolidar saida notas-gpt.json notas-claude.json [adjudicacoes.json]
```

`candidatos.json` é uma lista `{ caso, fonte, texto, origem, motivo, chamadas }`, a saída de `narrar()` mais
caso e fonte. Fonte não declarada, caso desconhecido ou candidato repetido são recusados. Um candidato de um caso
fora do conjunto é ignorado. A resposta determinística entra sempre como fonte própria. `pacote` grava:

- `cego.json`: contexto público, resposta oficial, candidatos rotulados A, B, C e versão e hash das expectativas;
- `cego.md`: resumo e o mesmo contexto público completo em JSON, com histórico, presentes, descrições, momentos,
  pendência e proposta;
- `mapa.json`: rótulos, fontes, situação de cada caso por fonte, hash do texto e fallbacks técnicos;
- `notas-modelo.json`.

Pacote e mapa têm hash do próprio conteúdo. O pacote cego guarda um compromisso do mapa, o hash do conteúdo do
mapa sem o vínculo final, que não revela fontes. O mapa aponta para o hash do pacote. Assim, dois lotes com o
mesmo conteúdo visível e fontes ou situações diferentes geram pacotes distintos, e trocar os mapas falha. A ordem dos candidatos vem do hash do corpus, do conjunto, do caso e da fonte. Não grave
pacotes, saídas de modelos ou notas reais no repositório público sem decisão do mantenedor.

## Revisão independente (GPT e Claude)

1. Um responsável gera o pacote e guarda `mapa.json` fora do alcance dos avaliadores até o fim.
2. Cada avaliador recebe `cego.json` ou `cego.md` (os dois têm o contexto público completo; o JSON é a
   referência), `expectativas.json` na versão registrada no pacote e este documento, e preenche sua cópia do
   modelo de notas sem ver as notas do outro. Item não avaliado fica nulo, nunca zero.
3. `consolidar` confere pacote e mapa (hashes, vínculo, itens únicos e associados ao caso e ao texto), valida as
   notas, resume por avaliador e lista divergências: fidelidade diferente, ou experiência com diferença de 2
   pontos ou mais. Com diferença de 1 ponto, o resumo final usa a nota menor (regra conservadora provisória). As
   notas individuais continuam no resumo por avaliador.
4. Divergências são decididas pelo mantenedor num `adjudicacoes.json` à parte:
   `{ "pacote": "<hash>", "decisoes": [{ item, fidelidade, experiencia, achados, decisor, justificativa }] }`.
   Uma decisão só vale para uma divergência efetiva do mesmo pacote, segue a mesma rubrica e exige decisor e
   justificativa. Decisão inválida, repetida ou sobre consenso recusa a consolidação inteira. As notas originais
   não mudam. Sem decisão, o item fica pendente no resumo final.
5. Resultados publicados não são reclassificados. Mudanças de rubrica ou expectativas geram nova versão e nova
   rodada de notas, e a rodada anterior é preservada.

## Limites encontrados no contexto atual

Não foram corrigidos nesta tarefa. Ficam como evidência para a integração 06:

- N05: a referência do exame do portão repete a descrição e não cita o pátio descoberto. A resposta
  determinística tem omissão própria.
- N14: o pedido do botão é só “Comprar”, sem oferta nem preço. Correção mínima futura: nomear a oferta no pedido.
- N22 e N24: as iniciativas aparecem só na referência e no histórico; o fato `combate` traz apenas a ordem.
- N09: a referência diz que Nara aceitaria moedas, mas o valor do suborno não está no contexto.
- No pacote cego, a resposta determinística é reconhecível porque coincide com a resposta oficial. O cegamento
  oculta só modelo e provedor entre os candidatos narrados.
- Não há modelo de conhecimento individual de NPCs: a rubrica usa presença na cena, como o contrato 06.P.
- A integridade usa hashes de conteúdo, não assinatura: detecta alteração acidental e troca de arquivos, não uma
  fraude deliberada de quem regrava hash e conteúdo juntos.

## Correções da revisão do PR 4

Revisão GPT sobre `e31b515`. O corpus, os 30 casos e os 5 reservados não mudaram (`corpus.json` tem o mesmo hash).

| Achado | Correção | Regressão |
|---|---|---|
| 06.E-01 denominador | Fontes declaradas; 22/5 por fonte e categoria; recebidos, fallback, inválidos, ausentes e pendentes reconciliados; `completo` | Fonte com 1 de 22, fonte sem respostas, fallback, inválido e pendente |
| 06.E-02 integridade | Hash de pacote e mapa, vínculo, itens e associações únicos, hash do texto; adjudicação vinculada e validada | Mapa trocado, de outro pacote, item repetido, texto alterado, decisões inválidas e legítima |
| 06.E-03 fallback técnico | Previstos, executados, faltantes, corretos e incorretos por fonte; origem, motivo, texto e chamadas | X02 com motivo, texto e chamadas errados; X01 com texto vazio; X03 ausente |
| 06.E-04 pacote legível | `cego.md` traz o contexto público completo; JSON segue como referência | Contexto de todos os casos; histórico de N13, proposta de N12 e presença de N27 |
| 06.E-05 rubrica | `expectativas-06e.2`: gesto neutro legítimo, números obrigatórios explícitos, fala inventada e omissão separada de contradição | Versão e hash no pacote; N02, N11, N13, N16, N17, N18 e N04 |

Uma sonda com o instrumento de `e31b515` reproduziu 01 a 04. Uma fonte com 1 resposta aparecia com 1 item, e a
fonte sem respostas não aparecia. Uma adjudicação sobre consenso material, com experiência 9, foi aceita. O mapa
de outro pacote foi aceito. X02 com motivo e texto errados aparecia como esperado. O `cego.md` não trazia o
histórico de N13. Os testes novos usam a API corrigida (fontes declaradas), por isso não rodam sobre `e31b515`.

## Correções da revalidação do PR 4

Revalidação GPT sobre `8a48175`: 06.E-01, 03 e 04 encerrados, 02 e 05 com um resíduo cada. Corpus inalterado.

| Achado | Correção | Regressão |
|---|---|---|
| 06.E-02 residual: o mapa não estava vinculado ao conteúdo | Compromisso do mapa dentro do pacote cego (`pacote-06e.3`), conferido nos dois sentidos | Mesmo conteúdo visível com uma fonte a mais e sem respostas: mapas cruzados falham, inclusive religados |
| 06.E-05 residual: N20 com “a noite passa” | `expectativas-06e.3`: “o tempo avança durante o descanso”. Noite, amanhecer ou outro dia contradizem o relógio confirmado (8h às 16h do dia 1) | Relógio do snapshot e expectativas de N20 |

As duas regressões falham em `8a48175` e passam na correção.

