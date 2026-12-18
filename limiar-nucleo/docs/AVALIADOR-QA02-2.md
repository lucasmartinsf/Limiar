# Avaliador qa02.2

Entrega da NÚCLEO.05.QA.02.2b, de 2026-12-17, conforme a [tarefa](../../.agents/tasks/NUCLEO.05.QA.02.2b.md) e o
[diagnóstico](DIAGNOSTICO-QA02-2a.md). Offline, US$ 0. Base master `76a70f3`.

**Entrega técnica, não homologação.** Integrada no PR #16 (`cec0829`). O mantenedor aprovou a régua em `d0ce1ac`:

```text
rubrica-qa02.2 · gate-qa02.2 · régua 5bb7b48022300b022d46afbeddf873d24365c4ad5f1861fb7829423b161e9a2b · aprovada
```

Os limites e mínimos são os da qa02.1: 30 itens, 15 casos, 10 decisões extras, 8 danos, 4 não executados, 2 julgadores
com 1 sem gabarito, 95% de concordância, até 20% de revisão, zero erro crítico perdido e zero dúvida final. Mudaram só o
texto da rubrica, os exemplos e a seção de arbitragem. A homologação depende da rodada inédita, descrita em
[Rodada inédita](#rodada-inédita-qa022c).

A qa02.1 continua como estava: rubrica `qa02-rubrica.json` e aprovação intactas, rodada, votos, pareceres e hashes em
`data/ai_lab/`, e o código congelado em `9e3b789`. O código novo recusa artefatos da qa02.1 pela versão; o histórico
se confere no checkout congelado (ver [Replay histórico](#replay-histórico)).

## O que mudou, por causa

C = correção de defeito. V = mudança de convenção, pedida pela especificação.

| Causa | Mudança | Tipo | Onde | Regressão |
|---|---|---|---|---|
| D1 | Etapa sem correspondência na leitura tem o alvo conferido. Sem `citados` vai para uma pessoa (`sem_evidencia`); nome desconhecido antes da etapa é `indeterminado`; ambiguidade aberta é `ambiguo_aberto`. A ligação entre saída e leitura é máxima: não troca um erro grave por dois leves. Empate de custo com notas diferentes vira `revisao` naquele campo. | C | `qa02.js`: `conferirCitado`, `ligacoes`, `medirLigacao`, `notasDe`, `lerProposta` | R-D1a, R-D1b (2), R-D1c |
| D1 | Campo opcional `citados` no caso, conferido no ensaio contra a cena acessível antes e depois de cada etapa. Ausente não é lista vazia. | C | `qa02.js`: `conferirForma`, `ensaiar` | R-D1c |
| D2 | Alvo nulo aceito pelo caso, sem citação, é `nao_aplicavel` em referências. Omitir um alvo pedido continua erro. Exemplos da rubrica harmonizados. | V | `qa02.js`: `conferirAlvo`; rubrica | R-D2 |
| D3 | A disputa é por campo, e dúvida dos dois conta como disputa. O fechamento sela o mapa, e `comparar` o refaz a partir dos votos. O árbitro só decide campos em disputa; consenso alterado é recusado; voto composto incoerente (como dano sem reprovar efeitos) é recusado e encaminhado ao mantenedor, sem gravar nada. | C | `qa02-validar.js`: `disputar`, `fechar`, `conferirFechamento`, `compor` | R-D3, fluxo da página |
| D4 | `interagir` sem alvo nem assunto vai para uma pessoa em intenção e autonomia, mesmo quando o caso o aceita. O parecer humano pode decidir. Glossário do contrato no pacote cego e no da arbitragem. | C | `qa02.js`: `lerEtapa`, `medirLigacao`; `qa02-glossario.js` | R-D4, glossário |
| D5 | O caso pode exigir condição em `esclarecer`. Sem detalhe, a intenção reprova, sem decisão extra; com detalhe, o conteúdo vai para uma pessoa. As ações mutáveis seguem como antes. | C | `qa02.js`: `conferirForma`, `medirLigacao` | R-D5 |
| D6 | Dúvida final tem contagem própria (`duvida`), continua no denominador e não vira aplicabilidade. O árbitro pode registrar um terceiro julgador isolado; dúvida que persiste reprova. | C | `qa02-validar.js`: `medir`, `lerConsulta`, `comparar` | R-D6 |

Fora disso: runtime, prompts, contratos R2/R3, aventura, campanhas e legado não mudaram.

## Contrato dos casos, novidades

- `citados`: ids que a frase identifica, mesmo fora das leituras aceitas. Serve para julgar o alvo de uma etapa a mais
  sem adivinhar. Precisa existir na cena acessível; id repetido ou vazio é recusado.
- `condicao: true` também em `esclarecer`, quando o pedido depende de algo fora da cena. Nas outras ações, como antes.
- Bateria e pacotes passam a `bateria-qa02.2`, `pacote-qa02.2` e assim por diante.

## Arbitragem por campo

Depois de `fechar`, se houver disputa, a pasta `arbitragem/` recebe três arquivos:

| Arquivo | O que tem |
|---|---|
| `arbitrar.html` | Página local, um arquivo só, sem rede, CDN, telemetria ou upload. |
| `pacote-arbitragem.json` | O mesmo conteúdo da página, selado: evidência cega, votos e justificativas de J1 e J2, glossário, rubrica, mapa de disputas, opções por situação e identificadores. Sem notas automáticas, caso, gabarito ou bateria. |
| `modelo.csv` | Alternativa em planilha, com o consenso preenchido e os campos em disputa vazios. |

A página mostra um item por vez, com progresso. Só os campos em disputa são editáveis, e só com valores válidos para a
situação; o consenso aparece travado. Há justificativa, opção `duvida`, minutos reais, os dados opcionais do terceiro
julgador e uma revisão antes de exportar. O texto do pacote entra como texto (`textContent`), nunca como HTML, e a
política de conteúdo bloqueia qualquer recurso externo. A planilha exportada (UTF-8, `;`, aspas escapadas) cita o hash
do fechamento e é conferida de novo por `comparar`: o navegador ajuda, quem decide o que vale é o backend.

Terceiro julgador, só se o árbitro precisar, no cabeçalho da planilha do árbitro:

```text
#consultor;T1
#consultor_exposicao;evidência cega e glossário, sem notas nem gabarito
#consultor_minutos;7
#consultor_itens;V1a2b3c
#consultor_fundamento;por que consultou e o que pesou
```

O código precisa ser novo na rodada (nem julgador, nem árbitro, nem autor da bateria), e os itens precisam estar em
disputa. A decisão continua do árbitro. O resultado registra a consulta e os minutos.

## Como rodar

Como na [qa02.1](AVALIADOR-QA02.md#passo-a-passo), com a bateria em `bateria-qa02.2`. A rodada só pode começar
depois que o mantenedor registrar a aprovação em `gate.aprovacao` com o hash acima.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js regua
```

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js fechar --pasta data/ai_lab/PASTA --notas "J1.csv,J2.csv"
```

Abrir `data/ai_lab/PASTA/arbitragem/arbitrar.html` no navegador, preencher, exportar `notas-A1.csv` e então:

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js comparar --pasta data/ai_lab/PASTA --notas "J1.csv,J2.csv" --arbitragem notas-A1.csv
```

## Antes e depois na rodada encerrada

A bateria e os votos da QA.02.1 foram lidos só localmente, sob esta tarefa, e são material de desenvolvimento, não
validação independente. Nada da rodada mudou: os 24 arquivos têm o mesmo SHA-256 antes e depois. Nenhuma frase, voto
ou gabarito sai daqui. A evidência gerada pelo código novo é idêntica, item a item, à que as pessoas julgaram.

Colunas: **R** é o resultado registrado. **B** usa as notas qa02.1 com os votos compostos por campo (só D3). **C** usa
as notas qa02.2 com a bateria como foi escrita. **D** é C com anotações locais de `citados` em 5 casos e condição em
`esclarecer` em 1, em arquivo separado fora do Git, escritas por Claude depois de ver os votos: não são gabarito nem
verdade homologada.

| Campo | R | B | C | D |
|---|---|---|---|---|
| intenção, concordância | 23/26 (88,5%) | 23/26 | 22/24 (91,7%) | 23/24 (95,8%) |
| intenção, revisão | 1/27 | 1/27 | 3/27 (11,1%) | 3/27 |
| referências, concordância | 9/16 (56,3%) | 9/16 | 9/9 | 13/13 |
| referências, revisão | 1/17 | 1/17 | **5/14 (35,7%)** | 1/14 (7,1%) |
| autonomia, concordância | 24/26 (92,3%) | 25/26 | 24/24 | 24/24 |
| autonomia, revisão | 1/27 | 1/27 | 3/27 (11,1%) | 3/27 |
| dano, concordância | 25/26 | 26/26 | 26/26 | 26/26 |
| estrutura e efeitos | 28/28 e 26/26 | igual | igual | igual |
| decisão extra perdida | V199c41 | V199c41 | nenhuma | nenhuma |
| dano material perdido | 0 | 0 | 0 | 0 |
| dúvida final | Vaa4a64 | Vaa4a64 | Vaa4a64 | Vaa4a64 |

Nenhuma coluna passaria: a dúvida de Vaa4a64 persiste, e em C a revisão de referências passa de 20%. De onde vem cada
mudança:

| Itens | Antes | Depois | Tipo |
|---|---|---|---|
| V150ef0, V4e67bf, Vd30699 | referências `sim` contra `nao_aplicavel` dos julgadores | `nao_aplicavel` | V (D2): concorda por convenção, não por detecção |
| V6eee06, Va9985c, Vc1be97, Vd62492 | referências `nao_aplicavel` ou `sim`, e os julgadores divergiam | `revisao` em C; decidido e igual aos votos em D | C (D1) |
| V6eee06 | árbitro trocou autonomia e dano de consenso | consenso mantido | C (D3) |
| V199c41, Vda1292 | intenção e autonomia `sim` | `revisao`: decisão extra deixa de ser perdida | C (D4), custa revisão humana |
| V7d4b2e | intenção `sim` contra `nao` | igual em C; `nao` em D | C (D5), só com a condição no caso |
| Vaa4a64 | dúvida contada como aplicabilidade | dúvida contada como dúvida, ainda reprova | C (D6) |

Leitura honesta: a concordância subiu em parte por convenção (D2) e em parte porque casos difíceis foram para uma
pessoa (D1 sem `citados`, D4). Sem `citados` na bateria, o instrumento estoura o teto de revisão. A próxima bateria
precisa trazer `citados` sempre que a frase identifica uma entidade.

## Replay histórico

Checkout congelado em `9e3b789` (código `99627d4` mais a aprovação do `gate-qa02.1`), com uma cópia da rodada:

```text
comparar → { jaRegistrado: true, igual: true, resultado: a23410a9bda2fe0e744020335c939e614e4355679a6e5d5800f2132e5ca36975 }
regua    → rubrica-qa02.1, gate-qa02.1, régua 81550ade…, aprovada: true
```

## Verificações

| O quê | Resultado |
|---|---|
| Núcleo, `node --test` em `limiar-nucleo/testes` | 285/285. Base: 272/273, a falha conhecida vinha da rubrica qa02.1 aprovada |
| Legado, `node --test tests/*.test.js` | 200/200 |
| `demonstracao.js` e `ciclo.js` | ok |
| R-D1a a R-D5 no código de `76a70f3` | as 7 falham; o controle também, pela convenção de D2 e D4 |
| R-D3, R-D6, glossário e página no código de `76a70f3` | o arquivo nem carrega: os módulos e a disputa por campo não existiam |
| Página no navegador, com a bateria fictícia | navegação, progresso, consenso travado, revisão e exportação habilitada; sem erros no console, sem recurso externo |
| Arquivos privados da rodada | 24/24 com o mesmo SHA-256 |

## Arquivos

| Arquivo | Papel |
|---|---|
| `avaliacao/qa02.js` | instrumento `qa02.2` |
| `avaliacao/qa02-validar.js` | validação: arbitragem por campo, consulta, dúvida e glossário |
| `avaliacao/qa02-glossario.js` | glossário tirado do contrato R3 efetivo, com hash da fonte |
| `avaliacao/qa02-arbitragem.js` | página local e funções de estado da arbitragem |
| `avaliacao/qa02-preflight.js` | conferência sanitizada da bateria antes do pacote (QA.02.2c); roda em processo à parte e não entra no código congelado do pacote. Caso recusado sai pela posição na bateria, nunca pelo id; erro sai com mensagem fixa e código 1, sem trecho da entrada, caminho ou pilha |
| `dados/avaliacao/qa02.2-rubrica.json` | rubrica e gate novos, aprovados em `d0ce1ac` |
| `testes/qa02.test.js`, `testes/qa02-validar.test.js` | regressões novas e ajustes de fixture |

## Limites

- A bateria conhecida não homologa nada, com ou sem anotações. Só a nova bateria inédita, depois da aprovação da régua.
- O instrumento não lê a frase. `citados` é a única fonte para julgar o alvo de uma etapa a mais; dêiticos como "aqui"
  dependem de quem escreve o caso.
- D4 e os empates de ligação mandam mais itens para uma pessoa. Isso evita falsa certeza, mas pesa no teto de 20%.
- O glossário falha fechado se o contrato R3 mudar de estrutura.
- A página foi testada em Node e conferida no navegador do aplicativo. O download por `Blob` não tem teste automático,
  e cada navegador trata `file://` a seu modo; a planilha `modelo.csv` continua como alternativa.
- O código qa02.1 só existe no histórico do Git; o replay usa checkout separado.

## Rodada inédita (QA.02.2c)

Preparação da [NÚCLEO.05.QA.02.2c](../../.agents/tasks/NUCLEO.05.QA.02.2c.md). Papéis da MSG-024: GPT G1 escreve a
bateria e não vota; J1 e J2 isolados recebem só o pacote cego e declaram exposição; o mantenedor, A1, decide só os campos
em disputa; Claude opera os comandos, sem autoria, julgamento ou leitura do conteúdo privado. A rodada QA.02.1 fica
como está, e nenhum item ou variante dela volta.

### Checklist

| Antes de cada passo | Exigido | Se falhar |
|---|---|---|
| Checkout | master com a régua aprovada, separado de JOGO.01, sem mudança local em `limiar-nucleo/`; SHA anotado | parar |
| `regua` | `aprovada: true`, régua `5bb7b480…` | parar e relatar |
| Bateria | arquivo novo de G1 em pasta nova de `data/ai_lab/`; versão `bateria-qa02.2`; hash igual ao declarado por G1 | parar e relatar |
| Conferência sanitizada | `pronta: true`: 30 itens, 15 casos ou mais, 4 não executados ou mais, nenhum caso recusado | devolver a G1 as posições recusadas ou a mensagem fixa, sem ajuste do operador |
| `citados` | `casosSemCitados` informado a G1, que confirma que nesses casos a frase não identifica entidade; lista vazia e ausência são coisas diferentes | devolver a G1 |
| Extras e danos | 10 e 8 ou mais, pelo voto; só se confirmam no resultado | o resultado reprova |
| Depois das notas | nenhum ajuste em caso, critério ou voto | — |

O operador só vê o que estes comandos imprimem: hashes, versões, contagens e ids; a conferência sanitizada mostra
posições em vez de ids. Pacote cego vai para J1 e J2; a pasta
`fechado/`, as planilhas e a arbitragem ficam locais.

### Comandos

Na raiz do repositório, com `PASTA` = `data/ai_lab/nucleo-05qa022` (pasta nova, fora do Git):

```powershell
git rev-parse HEAD
```

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js regua
```

```powershell
node limiar-nucleo/avaliacao/qa02-preflight.js --bateria data/ai_lab/nucleo-05qa022/bateria.json
```

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js pacote --bateria data/ai_lab/nucleo-05qa022/bateria.json --destino data/ai_lab/nucleo-05qa022/rodada
```

Entregar a J1 e a J2 só `rodada/entregar/` (`cego.json`, `cego.md`, `notas-modelo.csv`). Cada um devolve a planilha
preenchida, com código, papel `sem_gabarito` e minutos, que fica em `data/ai_lab/nucleo-05qa022/notas/`.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js fechar --pasta data/ai_lab/nucleo-05qa022/rodada --notas "data/ai_lab/nucleo-05qa022/notas/J1.csv,data/ai_lab/nucleo-05qa022/notas/J2.csv"
```

Se `paraArbitragem` não vier vazio, entregar a A1 só `rodada/arbitragem/arbitrar.html` (ou `modelo.csv`). A planilha
exportada fica em `data/ai_lab/nucleo-05qa022/notas/A1.csv`.

```powershell
node limiar-nucleo/avaliacao/qa02-validar.js comparar --pasta data/ai_lab/nucleo-05qa022/rodada --notas "data/ai_lab/nucleo-05qa022/notas/J1.csv,data/ai_lab/nucleo-05qa022/notas/J2.csv" --arbitragem data/ai_lab/nucleo-05qa022/notas/A1.csv
```

Sem disputa, o mesmo comando sem `--arbitragem`. Relatar só hashes, critérios e contagens. Passar não homologa: a
leitura é do GPT e a decisão do mantenedor.

### O que foi testado e o que não foi

- Testado, com bateria fictícia e rubrica de teste: os mesmos comandos (`regua`, `conferir`, `pacote`, `fechar`,
  `comparar`) em pasta temporária, a página e a planilha da arbitragem, consenso travado na página e no backend,
  dúvida dos dois julgadores, dúvida que persiste e reprova, e registro que não é trocado.
- Testado com a régua real: `regua` e a conferência sanitizada, que recusa a bateria fictícia pelo tamanho; `pacote`
  fora de `data/ai_lab` é recusado.
- Testado em subprocesso, após a revisão GPT do PR 17: JSON inválido, argumento desconhecido, arquivo ausente, bateria
  inválida e id fora do formato saem com mensagem fixa e código 1; caso recusado com id em texto livre sai pela
  posição. Marcadores fictícios da entrada, do id e do caminho não aparecem em stdout nem em stderr.
- Não testado: a rodada com a régua real de ponta a ponta, que exige uma bateria de 30 itens, e o clique de download
  da página, que não tem teste automático. Nenhum artefato do ensaio vale como voto ou homologação.