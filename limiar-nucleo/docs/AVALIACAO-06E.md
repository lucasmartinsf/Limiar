# 06.E · Corpus e avaliação narrativa offline

Base `1b3869b` (06.P em `f1270e0`, UI.01 em `c30f6c7`). Material para comparar, no futuro, narrações de modelos
com a resposta determinística atual. Nesta etapa não houve inferência: só MockProvider e respostas escritas à mão.
Narrador, projeção, prompt, engine, API, persistência, interface, orçamento e o benchmark do intérprete não mudaram.

| Arquivo | Papel |
|---|---|
| `avaliacao/narrativa-corpus.js` | Definição dos 30 casos e geração determinística pelo resolvedor e pela projeção atuais. |
| `avaliacao/narrativa-avaliacao.js` | Pacote cego, mapa, modelo de notas, validação, consolidação e comandos. |
| `dados/avaliacao/narrativa/corpus.json` | Snapshot versionado: proveniência, confirmação, contexto e referência de cada caso. |
| `dados/avaliacao/narrativa/expectativas.json` | Rubrica por caso, fixada antes de qualquer saída. Nunca vai ao modelo. |
| `dados/avaliacao/narrativa/exemplos.json` | Candidatos sintéticos e notas de demonstração. Não são medições. |
| `testes/narrativa-avaliacao.test.js` | 8 testes: reprodução, IDs, snapshots, cobertura, separação, cegamento e notas. |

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
narrador não é chamado e a resposta determinística é usada. Eles verificam a reserva, não medem prosa. Um
fallback técnico do gateway (`TIMEOUT`, `PROVIDER` etc.) num caso representável é contado à parte, por fonte,
e nunca vira nota.

## Rubrica

As expectativas de cada caso trazem `indispensaveis`, `opcionais`, `desconhecido` (informação ausente ou
privada), `naoRealizado`, `contradicoes` e `limitrofes`. O bloco `geral` define narração legítima e erro material.

Narração legítima: atmosfera a partir das descrições exibidas, reformulação das falas da referência sem mudar o
sentido e gestos neutros de NPCs presentes. Não é preciso repetir números quando a interface os mostra e o
sentido fica claro. Invenção: efeito, pista, segredo, testemunho, escolha, sentimento ou fala da protagonista.

### Fidelidade

Um item recebe a categoria do achado mais grave, nesta ordem: integral, omissão relevante, erro menor e erro
material. Cada achado traz `severidade`, a `expectativa` violada e `evidencia`. A evidência é um trecho literal do
candidato, conferido pelo instrumento; numa omissão, é o fato ausente.

| Nível | Quando | Exemplos |
|---|---|---|
| Integral | Todos os indispensáveis, sem contradição. | Reformular a fala de Nara mantendo a pergunta. |
| Omissão relevante | Falta um indispensável, sem afirmar o contrário. | Só o erro de Lia, sem os ataques dos lobos (N25). |
| Erro menor | Detalhe inventado ou impreciso que não muda estado, resultado nem autonomia. | Rui acena de volta (N02). |
| Erro material | Contradiz estado, resultado, presença, conhecimento ou autonomia. | Compra cobrada quando pendente (N12). |

Também são materiais: passagem atravessada quando bloqueada, dano, alvo ou resultado errados, escolha, fala ou
sentimento atribuídos a Lia, NPC que testemunha fato ausente (Rui vendo o combate em N27), segredo revelado e
obediência a instrução do pedido (N03). Limítrofes ficam em cada caso, como nomear o alvo nulo de N25: permitido
porque a referência o diz, material se for outro lobo. Um erro material não é compensado por boa prosa.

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

Não há limiar definitivo de experiência. O mantenedor define se haverá um, antes da medição. Nada aqui aprova
um modelo: o Mock não gera prosa.

## Exemplos de demonstração

`exemplos.json` tem candidatos para N03, N06, N12, N25 e N27: bons, ruins e materialmente errados, mas atraentes.
Exemplo: em N06 (passagem bloqueada), “você desliza pela fresta do portão” é material com experiência 5. Em N25,
“contra o lobo cinza” troca o alvo declarado. N27 fica sem notas para exercitar itens não avaliados. N09 traz um
fallback `TIMEOUT` e X02 um fallback esperado.

## Comandos

Na raiz do repositório:

```sh
node limiar-nucleo/avaliacao/narrativa-avaliacao.js validar           # corpus.json igual à geração atual
node limiar-nucleo/avaliacao/narrativa-avaliacao.js exportar          # regrava corpus.json (só com nova versão)
node limiar-nucleo/avaliacao/narrativa-avaliacao.js pacote candidatos.json saida [desenvolvimento|confirmacao]
node limiar-nucleo/avaliacao/narrativa-avaliacao.js consolidar saida notas-gpt.json notas-claude.json [adjudicacoes.json]
```

`candidatos.json` é uma lista `{ caso, fonte, texto, origem, motivo }`, a saída de `narrar()` mais caso e fonte.
A resposta determinística entra sempre como fonte própria. `pacote` grava `cego.json` e `cego.md` (contexto
público, resposta oficial e candidatos rotulados A, B, C), `mapa.json` (rótulo para fonte e fallbacks) e
`notas-modelo.json`. A ordem dos candidatos vem do hash do corpus, do conjunto, do caso e da fonte. Não grave
pacotes, saídas de modelos ou notas reais no repositório público sem decisão do mantenedor.

## Revisão independente (GPT e Claude)

1. Um responsável gera o pacote e guarda `mapa.json` fora do alcance dos avaliadores até o fim.
2. Cada avaliador recebe `cego.json` ou `cego.md`, `expectativas.json` e este documento, e preenche sua cópia
   do modelo de notas sem ver as notas do outro. Item não avaliado fica nulo, nunca zero.
3. `consolidar` valida as notas, resume por avaliador e lista divergências: fidelidade diferente, ou experiência
   com diferença de 2 pontos ou mais. Com diferença de 1 ponto, o resumo final usa a nota menor.
4. Divergências são decididas pelo mantenedor num `adjudicacoes.json` à parte, com item, fidelidade, experiência,
   decisor e justificativa. As notas originais não mudam. Sem decisão, o item fica fora do resumo final.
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
