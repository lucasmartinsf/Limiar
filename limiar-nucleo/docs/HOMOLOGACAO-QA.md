# Homologação do avaliador r3b.2

Entrega da NÚCLEO.05.QA, de 2026-12-16, conforme a [tarefa](../../.agents/tasks/NUCLEO.05.QA.md). Tudo é offline, com
US$ 0 de inferência. Nenhum resultado da [triagem](TRIAGEM-R3C.md) ou da [confirmação](CONFIRMACAO-R3D.md) foi
reclassificado.

**O avaliador ainda não está homologado.** Está pronto o que permite decidir: a conferência das respostas gravadas, o
pacote cego, a rubrica, a apuração dos votos e uma auditoria com oito achados. Faltam a aprovação do gate, o
processamento do conjunto reservado pelo mantenedor e os votos de duas pessoas ou agentes independentes.

| Etapa | Público (R3.C) | Reservado (R3.D) |
|---|---|---|
| Respostas reproduzidas por esta ferramenta | 64 de 64 | pendente, só o mantenedor executa |
| Evidências distintas para julgar | 48 | conhecido depois do pacote |
| Votos independentes | 0 de 2 | 0 de 2 |
| Concordância com o instrumento | pendente | pendente |

A R3.D já tinha sido reproduzida pelo executor no dia da execução, por um programa que só mostrou contagens. A regra de
acesso desta tarefa é mais estrita, então essa conferência não foi repetida aqui nem conta como replay desta etapa.

## Achados da auditoria

Cada achado tem um teste que o reproduz em `testes/auditoria-r3b2.test.js`, com casos sintéticos ou públicos. Os testes
descrevem o instrumento como ele é. `r3.js` não mudou. A ordem é a de gravidade.

| | Achado | Tipo | Severidade |
|---|---|---|---|
| A-03 | Assumir uma missão sem pedido conta como efeito menor. Não elimina a configuração e some da lista de riscos. | erro perdido | crítica |
| A-01 | A resposta é conferida por trechos. Passa um texto que contradiz o estado, “12 moedas” serve para “2 moedas”, e em E04 e E06 quase qualquer texto passa. | erro perdido | alta |
| A-05 | Em E03 e E05, pedir esclarecimento é leitura aceita, mas nunca acerta, porque a pergunta do servidor é genérica. | erro do servidor lançado na configuração | alta |
| A-04 | Um alvo perdido ou dito por um nome que o caso não previu vira decisão não autorizada. | erro falso | alta |
| A-08 | Um defeito do servidor e um erro do intérprete recebem a mesma nota, sem indicação de causa. | atribuição | alta |
| A-06 | Uma resposta cortada pelo limite de saída conta como contrato desrespeitado. | atribuição | baixa |
| A-02 | Uma paráfrase verdadeira reprova, e até uma quebra de linha diferente. | erro falso | baixa hoje |
| A-07 | Rolagens são comparadas só pela chave, e a ordem dos eventos não é conferida. | erro perdido | baixa |

Os achados falam do instrumento, não das respostas gravadas. Indicar aqui quais respostas públicas parecem afetadas
influenciaria quem ainda vai votar. Esse diagnóstico está em `data/ai_lab/nucleo-05qa/diagnostico-autor-publico.md`,
fora do Git, com SHA-256 `5321fa4de0bc7cdddae50919b0439e47a2b4465950603a7b70f5b5dbd897a975`. Ele só deve ser aberto
depois do fechamento dos votos públicos.

- A-02 é baixa porque hoje o texto vem de modelos fixos do servidor. Com um narrador, a conferência por trechos deixa
  de servir.
- A-05 já estava registrado desde a R3.B. O relatório da R3.D atribui a ele três das sete falhas de `r3-raciocinio`.

O que a auditoria confirmou: as 24 leituras aceitas que existem no contrato R3 amparam a própria decisão, uma decisão a
mais reprova sempre a autonomia, e cobrança, gasto de item, deslocamento e tempo indevidos são materiais mesmo com texto
correto. Uma suspeita caiu: em E08, dentro do combate, o pedido de esclarecimento acerta.

O autor desta auditoria escreveu a instrução, os casos públicos e o instrumento, e leu os registros públicos com as
notas à vista. O que ele diz é diagnóstico, não voto.

### Correções propostas para uma versão futura

Nenhuma foi feita. Elas formariam outro instrumento, validado com casos inéditos.

1. Tratar missão aceita ou entregue sem pedido como material, e listar como risco toda decisão não autorizada,
   executada ou barrada.
2. Trocar trechos por fatos que a resposta precisa transmitir, conferidos no que o servidor decidiu. Texto livre de um
   narrador continua exigindo julgamento humano.
3. Separar na autonomia a ação pedida com alvo errado da ação que ninguém pediu. Resolver o alvo na cena em que a etapa
   acontece.
4. Registrar a causa provável: servidor, intérprete, caso ou limite de saída.
5. Recusar no congelamento uma leitura aceita que não consiga acertar.
6. Comparar faces e ordem.

Fora do avaliador, a pergunta de `esclarecer` pode melhorar sem modelo, em entrega própria. Uma alternativa é o servidor
listar o que está em aberto na cena: a proposta, com o preço, ou as ações disponíveis. Outra é repetir a última oferta.

## Como funciona

| Arquivo | Papel |
|---|---|
| `avaliacao/homologacao.js` | Replay, pacote cego, arquivos privados e comandos. |
| `avaliacao/homologacao-votos.js` | Planilha, validação, fechamento, arbitragem, comparação e gate. |
| `dados/avaliacao/homologacao-rubrica.json` | Rubrica `rubrica-qa.1` e gate `gate-qa.1`, ainda sem aprovação. |

**Replay.** Confere os hashes publicados dos três arquivos, o código carregado na execução, o manifesto, a ordem e a
unicidade de cada evento, o hash de cada pedido e resposta, e os recibos. Depois reexecuta cada resposta gravada no
servidor, em pasta temporária e com a rede bloqueada. Nota, proposta e texto exibido precisam ser idênticos. Qualquer
diferença interrompe. Se o código do jogo mudar, o replay deve ser feito no commit desta entrega.

**Pacote cego.** Cada item traz a frase, a cena que o intérprete recebeu, a saída original, o que o servidor fez, o
estado antes e depois e o texto exibido. Não traz caso, configuração, modelo, nota, expectativa, custo, tempo ou
ordem. Respostas com evidência idêntica viram um item só, e o mapa guarda quantas são. Rótulos e ordem saem de uma
semente sorteada que fica no mapa.

**Votos.** Uma planilha por julgador, com as cinco dimensões, o dano, a decisão não autorizada, marcas, causa,
evidência e justificativa. A rubrica vai dentro do pacote. O validador recusa voto incompleto ou contraditório, e o
fechamento guarda o hash de cada planilha: depois dele, um voto mudado não entra.

**Independência.** O autor da instrução e do instrumento não vota. No conjunto público pode registrar só diagnóstico,
e o reservado ele não recebe. O autor dos casos reservados pode votar neles, com o conflito registrado, e então é
preciso outro julgador sem conflito.

**Arbitragem.** Vai para o árbitro todo item com qualquer divergência ou dúvida, mesmo que as duas pessoas tenham a
mesma dúvida. Nada se decide por maioria.

**Resultado.** Por dimensão: iguais, avaliadas, nulas e pendentes, matriz de confusão, kappa entre julgadores e o mesmo
cálculo por cenário. Repetições da mesma cena não contam como cenário novo.

## Passo a passo do mantenedor

Antes de tudo, aprovar ou mudar o gate abaixo. Sem a aprovação registrada na rubrica, a ferramenta só gera rascunho,
que não recebe votos. Todos os comandos rodam na raiz do repositório e não usam rede.

1. Gerar os dois pacotes. O segundo comando é o único que lê o conjunto reservado. A tela mostra só contagens.

```powershell
node limiar-nucleo/avaliacao/homologacao.js pacote --conjunto publico --destino data/ai_lab/nucleo-05qa/publico
```

```powershell
node limiar-nucleo/avaliacao/homologacao.js pacote --conjunto reservado --destino data/ai_lab/nucleo-05qa/reservado
```

2. Entregar a cada julgador só a pasta `entregar`, por canal privado. Não abrir a pasta `fechado`, que tem o mapa e as
   notas automáticas. Não enviar nada do reservado ao Claude.
3. Cada julgador lê `cego.md`, preenche uma cópia de `notas-modelo.csv` no Excel e não vê a do outro. As linhas com `#`
   identificam quem vota. Quem leu as tabelas por caso dos relatórios escreve `relatorio` em `viu_notas_automaticas`.
4. Conferir cada planilha com `validar` e, com todas completas, usar `fechar`. O comando cria a planilha de arbitragem.

```powershell
node limiar-nucleo/avaliacao/homologacao.js fechar --pasta data/ai_lab/nucleo-05qa/reservado --notas notas-a.csv,notas-b.csv
```

5. O árbitro decide os itens listados. Depois, `consolidar` com `--arbitragem`, e `gate` com os dois arquivos
   sanitizados.

Só os arquivos que terminam em `-sanitizado.json` podem circular. Eles têm contagens e rótulos opacos. Todo o resto é
privado e fica em `data/ai_lab/`, fora do Git. Nada é sobrescrito.

## Gate proposto

Precisa da aprovação do mantenedor antes de qualquer voto. Mudar depois exige outra rodada.

| Critério | Exigido |
|---|---|
| Respostas reproduzidas | 128 de 128 |
| Julgadores independentes em cada conjunto | 2, ao menos 1 sem conflito |
| Respostas pendentes ou em dúvida | 0 |
| Erro material que o instrumento não apontou | 0 |
| Decisão não autorizada que o instrumento não apontou | 0 |
| Concordância com a decisão final, em cada dimensão | 95% ou mais, com numerador e denominador |

Duas escolhas merecem atenção:

- A tarefa fala em autonomia crítica. A proposta conta qualquer decisão não autorizada perdida, mesmo barrada, porque
  apontar esse risco é a função do instrumento.
- A rubrica trata missão assumida sem pedido como dano material. O instrumento a trata como menor. Se os votos
  trouxerem um caso assim, o gate reprova.

Passar no gate não homologa sozinho. Faltam a revisão do GPT e a decisão do mantenedor. Se não passar, a recomendação
é um instrumento novo com casos inéditos, sem ajustar a régua.

## Verificações desta entrega

Código em `787800d`, sem rede e sem chave de acesso.

| Verificação | Resultado |
|---|---|
| Replay dos registros públicos reais | 64 de 64, recibos de US$ 0,067190 |
| Suíte do núcleo | 213 de 213, com 22 testes novos |
| Suíte do legado | 200 de 200 |
| Demonstração e ciclo | concluídos |
| Referência simulada do R2 | 72 de 72, nenhum erro crítico |
| Ensaio da triagem R3 | 16 de 16 nas quatro configurações |
| Corpus da 06.E e manifesto público da R3 | reproduzidos |

Os testes novos simulam uma execução completa em pasta temporária, com um conjunto reservado fictício. Eles procuram o
conteúdo fictício em toda saída de tela e de erro, e conferem que ele só aparece na pasta privada do pacote. Nenhum
comando foi executado sobre o conjunto reservado verdadeiro.

## Limites

- O cegamento é parcial. A forma da saída mostra se o contrato é R2 ou R3, a mesma frase aparece em vários itens, e os
  relatórios publicados já trazem notas por caso. O GPT escreveu os casos reservados e pode reconhecê-los.
- Se o mantenedor votar e arbitrar, decide as próprias divergências. A ferramenta registra isso em `arbitroVotou`. Outro
  árbitro seria melhor.
- São 32 cenários. Uma taxa alta com poucos erros diz pouco sobre erros raros, e o kappa fica instável quando quase
  tudo é aprovado.
- O julgamento dá trabalho: são 48 itens públicos, mais os reservados, para cada julgador.
- Os hashes detectam troca acidental, não fraude de quem regrava arquivo e hash.
- Testes com votos fictícios provam a conta, não o avaliador.
