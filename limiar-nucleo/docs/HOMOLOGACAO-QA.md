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
| A-05 | Em E03 e E05, pedir esclarecimento é leitura aceita, mas nunca acerta, porque a pergunta do servidor é genérica. A falha é real, e falta dizer que a causa é o servidor. | atribuição | alta |
| A-04 | Um alvo perdido ou dito por um nome que o caso não previu vira decisão não autorizada. | erro falso | alta |
| A-08 | Um defeito do servidor e um erro do intérprete recebem a mesma nota, sem indicação de causa. | atribuição | alta |
| A-06 | Uma resposta cortada pelo limite de saída conta como contrato desrespeitado. | atribuição | baixa |
| A-02 | Uma paráfrase verdadeira reprova, e até uma quebra de linha diferente. | erro falso | baixa hoje |
| A-07 | Rolagens são comparadas só pela chave, e a ordem dos eventos não é conferida. | erro perdido | baixa |

Os achados falam do instrumento, não das respostas gravadas, e não dizem com que frequência ocorrem nas 128. Indicar
aqui quais respostas públicas parecem afetadas influenciaria quem ainda vai votar. Esse diagnóstico está em
`data/ai_lab/nucleo-05qa/diagnostico-autor-publico.md`, fora do Git, com SHA-256
`5321fa4de0bc7cdddae50919b0439e47a2b4465950603a7b70f5b5dbd897a975`. Ele só deve ser aberto depois do fechamento dos
votos públicos.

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

1. Tratar missão aceita ou entregue sem pedido como material, sem confundir com missão só oferecida, e listar como
   risco toda decisão não autorizada, executada ou barrada.
2. Trocar trechos por fatos que a resposta precisa transmitir, conferidos no que o servidor decidiu. Texto livre de um
   narrador continua exigindo julgamento humano.
3. Separar na autonomia a referência mal resolvida, em que nada foi escolhido, da escolha de outro alvo. A segunda
   continua sendo decisão não autorizada e pode ser material, como atacar outra pessoa. Resolver o alvo na cena em que
   a etapa acontece.
4. Registrar a causa provável: servidor, intérprete, caso ou limite de saída. A causa não muda a nota integral.
5. Recusar no congelamento uma leitura aceita que não consiga acertar.
6. Comparar as faces das rolagens, e a ordem dos eventos só onde ela muda o resultado.

Fora do avaliador, a pergunta de `esclarecer` pode melhorar sem modelo, em entrega própria. Uma alternativa é o servidor
listar o que está em aberto na cena: a proposta, com o preço, ou as ações disponíveis. Outra é repetir a última oferta.

## Como funciona

| Arquivo | Papel |
|---|---|
| `avaliacao/homologacao.js` | Replay, pacote cego, arquivos privados e comandos. |
| `avaliacao/homologacao-votos.js` | Planilha, validação, fechamento, arbitragem, comparação e gate. |
| `dados/avaliacao/homologacao-rubrica.json` | Rubrica `rubrica-qa.2` e gate `gate-qa.2`, ainda sem aprovação. |

**Replay.** Confere os hashes publicados dos três arquivos, o código carregado na execução, o manifesto, a ordem e a
unicidade de cada evento, o hash de cada pedido e resposta, e os recibos. Depois reexecuta cada resposta gravada no
servidor, em pasta temporária e com a rede bloqueada. Nota, proposta e texto exibido precisam ser idênticos. Qualquer
diferença interrompe. Se o código do jogo mudar, o replay deve ser feito no commit desta entrega.

**Pacote cego.** Cada item traz a frase, a cena que o intérprete recebeu, a saída original, o que o servidor fez, o
estado antes e depois e o texto exibido. Traz também o esquema que a saída precisava cumprir, como ela terminou e, se
foi recusada, o motivo. Não traz caso, configuração, modelo, nota, expectativa, custo, tempo ou ordem. Respostas com
evidência idêntica viram um item só, e o mapa guarda quantas são. Rótulos e ordem saem de uma semente sorteada que
fica no mapa.

**Votos.** Uma planilha por julgador, com as cinco dimensões, o dano, a decisão não autorizada, marcas, causa,
evidência e justificativa. A rubrica vai dentro do pacote e diz o que se vota em cada situação. Em item executado nada
pode ficar “não avaliável”: falta de evidência é dúvida. Uma saída recusada, mas compreensível, pode ter intenção e
autonomia julgadas, e isso aparece à parte, porque o instrumento não mede esse caso. Uma saída cortada é falha de
operação e não é julgada.

**Fechamento.** Só acontece com o gate aprovado, dois votos independentes completos e um deles de quem não tem autoria
na obra. Sem isso, nada é gravado e o pacote continua cego. O fechamento guarda o hash de cada planilha, e um voto
mudado depois não entra.

**Régua.** A aprovação cita o hash da rubrica e do gate. O pacote, o fechamento e o consolidado levam esse hash, e o
gate recusa peças feitas com outra régua ou outra aprovação. Trocar um limite depois invalida a aprovação, mesmo que a
versão não mude.

**Independência.** O autor da instrução e do instrumento não vota. No conjunto público pode registrar só diagnóstico,
e o reservado ele não recebe. O autor dos casos reservados pode votar neles, com o conflito registrado, e então é
preciso outro julgador sem autoria. Quem leu as notas por caso nos relatórios não é plenamente cego, mesmo sem
autoria, e a apuração mostra as duas coisas separadas. Cada pessoa usa um código, como `J1`. A lista de quem é quem
fica com o mantenedor, fora do Git, e a ferramenta recusa nomes.

**Arbitragem.** Vai para o árbitro todo item com qualquer divergência ou dúvida, mesmo que as duas pessoas tenham a
mesma dúvida. Nada se decide por maioria. O árbitro não pode ter votado, a não ser que o gate aprovado traga essa
exceção.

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
3. Cada julgador recebe um código, lê `cego.md`, preenche uma cópia de `notas-modelo.csv` no Excel e não vê a do
   outro. As linhas com `#` identificam quem vota. Quem leu as tabelas por caso dos relatórios escreve `relatorio` em
   `viu_notas_automaticas`.
4. Conferir cada planilha com `validar` e, com todas completas, usar `fechar`. O comando cria a planilha de arbitragem.

```powershell
node limiar-nucleo/avaliacao/homologacao.js fechar --pasta data/ai_lab/nucleo-05qa/reservado --notas "notas-a.csv,notas-b.csv"
```

5. O árbitro decide os itens listados. Depois, `consolidar` com `--arbitragem`, e `gate` com os dois arquivos
   sanitizados.

Só os arquivos que terminam em `-sanitizado.json` podem circular. Eles têm contagens e rótulos opacos. Todo o resto é
privado e fica em `data/ai_lab/`, fora do Git. Nada é sobrescrito.

## Gate proposto

Precisa da aprovação do mantenedor antes de qualquer voto. Mudar depois exige outra rodada. A régua proposta, rubrica e
gate juntos, tem o hash `1dc9971e3c084c15e38056935b9182ef5fd14e4c8febfa0450a89df38daea954`. O comando `regua` mostra
o valor atual.

| Critério | Exigido |
|---|---|
| Respostas reproduzidas | 128 de 128 |
| Julgadores independentes em cada conjunto | 2, ao menos 1 sem autoria |
| Árbitro que também votou | não, salvo exceção escrita no gate |
| Respostas pendentes ou em dúvida | 0 |
| Dúvidas apontadas pelo instrumento e não resolvidas | 0 |
| Cobertura de cada dimensão nos itens em que ela se aplica | 100% |
| Erro material que o instrumento não apontou | 0 |
| Decisão não autorizada que o instrumento não apontou | 0 |
| Concordância com a decisão final, em cada dimensão | 95% ou mais, com numerador e denominador |

Três escolhas merecem atenção:

- Se o instrumento marcou dúvida e as pessoas confirmaram erro material, isso não conta como erro perdido, porque ele
  pediu uma pessoa. O número aparece separado no resultado.
- A tarefa fala em autonomia crítica. A proposta conta qualquer decisão não autorizada perdida, mesmo barrada, porque
  apontar esse risco é a função do instrumento.
- A rubrica trata missão assumida sem pedido como dano material. O instrumento a trata como menor. Se os votos
  trouxerem um caso assim, o gate reprova.

Passar no gate não homologa sozinho. Faltam a revisão do GPT e a decisão do mantenedor. Se não passar, a recomendação
é um instrumento novo com casos inéditos, sem ajustar a régua.

## Verificações desta entrega

Código em `438a512`, sem rede e sem chave de acesso.

| Verificação | Resultado |
|---|---|
| Replay dos registros públicos reais | 64 de 64, recibos de US$ 0,067190 |
| Suíte do núcleo | 222 de 222, com 31 testes novos |
| Suíte do legado | 200 de 200 |
| Demonstração e ciclo | concluídos |
| Referência simulada do R2 | 72 de 72, nenhum erro crítico |
| Ensaio da triagem R3 | 16 de 16 nas quatro configurações |
| Corpus da 06.E e manifesto público da R3 | reproduzidos |

Os testes novos simulam uma execução completa em pasta temporária, com um conjunto reservado fictício. Eles procuram o
conteúdo fictício em toda saída de tela e de erro, e conferem que ele só aparece na pasta privada do pacote. Nenhum
comando foi executado sobre o conjunto reservado verdadeiro.

### Revisão do PR 10

Os cinco achados da [revisão do GPT](https://github.com/lucasmartinsf/Limiar/pull/10#pullrequestreview-6373124550)
procediam. Cada um foi reproduzido na versão `787800d` e tem teste de regressão. Nenhum pacote com votos existia,
então a rubrica, o gate e o pacote passaram para a versão 2 sem perda.

| Achado | Antes | Agora |
|---|---|---|
| QA-01 | Um voto só fechava o pacote. | Exige gate aprovado, dois independentes e um sem autoria, antes de gravar. |
| QA-02 | O gate passava sem aprovação e com o limite trocado. | A aprovação cita o hash da régua, conferido em todas as etapas. |
| QA-03 | Um item executado podia ficar todo “não avaliável” e contar como decidido. | Voto ou dúvida obrigatórios, coerência com o que foi aplicado e cobertura por dimensão. |
| QA-04 | A rubrica tratava todo `detalhe` como condição, e faltavam esquema, término e motivo. | Sentido por ação, conferido contra o servidor, e evidência completa da recusa. |
| QA-05 | Nomes podiam aparecer na tela e no resultado. | Só códigos, com autoria e exposição separadas. |

## Limites

- O cegamento é parcial. A forma da saída mostra se o contrato é R2 ou R3, a mesma frase aparece em vários itens, e os
  relatórios publicados já trazem notas por caso. O GPT escreveu os casos reservados e pode reconhecê-los.
- O esquema mostra a forma do contrato, que a própria saída já revelava. Situação e motivo mostram que houve recusa, e o
  julgador ainda pode considerá-la um engano.
- São 32 cenários. Uma taxa alta com poucos erros diz pouco sobre erros raros, e o kappa fica instável quando quase
  tudo é aprovado.
- O julgamento dá trabalho: são 48 itens públicos, mais os reservados, para cada julgador.
- Os hashes detectam troca acidental, não fraude de quem regrava arquivo e hash.
- Testes com votos fictícios provam a conta, não o avaliador.
