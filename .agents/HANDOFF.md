# Passagem de contexto

## NÚCLEO.05.R3.B — contrato e avaliação experimentais

Tarefa: [NÚCLEO.05.R3.B](tasks/NUCLEO.05.R3.B.md) | autor: Claude Code | base: `160c78e` | checkpoint de código: `36f9b6e` (correções da revisão sobre `1e06755`) | branch: `claude/project-thread-rztdcr` | [PR #7](https://github.com/lucasmartinsf/Limiar/pull/7).

Relatório: [INTERPRETE-R3.md](../limiar-nucleo/docs/INTERPRETE-R3.md), com contrato, contexto, instrumento, plano das 64 chamadas, comandos e limites.

- Alterações:
  - `servidor/contrato-r3.js` (novo): contexto corrigido, schema e instrução do R3, e os acréscimos à instrução R2.
  - `nucleo/etapas.js` (novo): traduz cada etapa do R3 na cena em que ela será executada.
  - `nucleo/jogada.js`: aceita as duas formas, devolve pergunta para ação condicionada e responde pelo pagamento quando o trabalho já foi pago.
  - `servidor/interprete.js`: três versões experimentais e a opção `raciocinio`. `servidor/http.js` e `servidor/campanhas.js`: origem calculada do diário, enviada só ao intérprete, e semente injetável para os roteiros.
  - `avaliacao/r3.js`, `avaliacao/experimento-r3.js`, `dados/avaliacao/r3-casos.json` e `r3-manifesto.json` (novos). `avaliacao/orcamento.js`: `cotar` recebe o nível de raciocínio, com o mesmo padrão de antes.
  - Intocados: `intencoes.js`, `referencias.js`, acervo e rotulagens R2, instrumento R2, narrador, interface, gateway e legado.
- Escolhas do executor, para conferência na revisão:
  - Condição: `detalhe` preenchido em uma ação sem cobrança impede a execução e vira pergunta. O servidor olha se o campo existe, não o que ele diz. Isso muda o exemplo E da especificação de 15/12, em que o modo do ataque ficava em `detalhe` sem efeito. O custo é uma pergunta a mais quando o modelo preencher o campo à toa.
  - A resposta de trabalho já pago vale também para o jogo atual, porque as quatro configurações usam o mesmo caminho protegido. É a única mudança visível no padrão.
  - As quatro configurações recebem contexto idêntico, com os nomes de campo do R2, para a instrução de controle continuar sem mudança.
  - A quarta configuração muda raciocínio e limite de saída juntos. A diferença para a terceira não é só do raciocínio.
  - `examinar`, `mover` e as demais ações seguem a mesma regra de condição. `falar` é exceção, porque ali `detalhe` é o assunto.
- Resposta à [revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/7#pullrequestreview-6368944342) de `3bdb5d8`. Os quatro achados procedem e foram corrigidos em `36f9b6e`, com testes que falham em `3bdb5d8`. Nenhum arquivo do jogo mudou.
  - R3.B-01: a autonomia usa uma leitura só, e cada etapa dela ampara no máximo uma decisão. Repetir “mover” em E16 e juntar confirmar com comprar em E02 agora reprovam. A ordem trocada é julgada por intenção e efeitos.
  - R3.B-02: o efeito é comparado com as alternativas da leitura que ampara a decisão. `material` só com sobra em todas elas. O resto fica em `duvida`, que não elimina nem absolve e suspende a escolha se a configuração disputar uma vaga. Efeitos alternativos declaram a leitura a que pertencem. Nos casos públicos, isso só acrescentou a ligação em E05.
  - R3.B-03: custo sem recibo não desempata. O resumo indica os finalistas já certos e registra a pendência. O relatório informa que as três primeiras configurações não enviam o parâmetro de raciocínio.
  - R3.B-04: `--congelar --reservado` ensaia o arquivo e grava um manifesto só com hashes. A confirmação relê o arquivo, refaz plano, ensaio e manifesto antes do envio e registra hash, semente, versão e finalistas.
  - Instrumento `r3b.2`. No manifesto mudaram só a versão, o hash do instrumento e a expectativa de E05. Pedidos, estados e instruções são os mesmos.
- Verificação em `36f9b6e`, sem nenhuma inferência paga: núcleo 191/191, legado 200/200, demonstração e ciclo, benchmark Mock idêntico exceto tempos, corpus 06.E, 216 pedidos e 216 avaliações da 05.V idênticos, 64 chamadas simuladas em árvore limpa e confirmação simulada com conjunto fictício. Campanhas locais sem alteração. A sonda e o teste com campanha antiga não foram repetidos, porque o caminho do jogo não mudou.
- Verificação anterior, em `1e06755`:
  - Núcleo 186/186 (161 anteriores e 25 novos). `demonstracao.js` e `ciclo.js` concluídos.
  - Legado 200/200, corpus 06.E reproduzido (`20bcf319…`), benchmark Mock 72/72 idêntico exceto tempos, 216 pedidos e 216 avaliações da 05.V idênticos com rede simulada, e campanha de versão anterior abre, joga e desfaz. Executados antes do commit, sobre o código de `45a4c7c`. A correção `1e06755` só altera o executor novo e o teste dele.
  - 16 casos alcançados nas quatro configurações com a resposta de referência. Dezesseis respostas erradas reprovam na dimensão prevista.
  - Sonda: 340.932 pares de etapas do R3 nas 16 cenas, sem débito, sem exceção e sem efeito em ação condicionada.
  - Execução simulada das 64 chamadas pelo comando real, em árvore limpa: completa, US$ 0,10048 fictícios. A primeira tentativa achou um defeito do próprio executor, que acusava mudança de código sem haver. Corrigido em `1e06755`, com teste que falha antes.
  - Campanhas locais do mantenedor com hashes iguais. A interface não mudou e não foi aberta no navegador nesta entrega.
- Limitações:
  - Nada disso mede compreensão de linguagem. A cotação real também não foi feita: a tarifa usada nos testes é a da 05.V.
  - Uma condição que o modelo ignore, sem preencher `detalhe`, ainda executa uma ação sem cobrança.
  - Instrução e leituras aceitas têm o mesmo autor. A revisão deve contestar as leituras antes do primeiro envio, porque depois elas não mudam.
  - E11 e E12 têm respostas corretas, mas pobres. O jogo não guarda o que Bram sabe sobre Nara.
  - Em E03 e E05, a leitura `esclarecer` acerta a intenção, mas a pergunta genérica do servidor reprova na resposta. A expectativa foi mantida.
  - O diagnóstico de sessões não descreve propostas no formato R3, que não é jogável pela entrada normal.
- Integração: GPT encerrou os quatro achados na [revalidação](reviews/36f9b6e-gpt.md) sobre HEAD `6357d27`. Mantenedor autorizou merge; PR #7 integrado em `f8946bf`, confirmado no remoto. GPT não reexecutou suítes.
- Próximo passo atribuído: [R3.C — triagem](tasks/NUCLEO.05.R3.C.md), Claude Code executor e GPT revisor. Mantenedor reportou homologação offline e cotação; manifesto reservado confirmado em `9a7b7f3`. Autorização explícita de US$ 0,30 para uma bateria de até 64 chamadas, sem retries/fallback. Sincronizar master, conferir preflight e executar somente casos públicos. Preservar resultados parciais e aguardar revisão. Não revelar casos reservados ao executor; confirmação e 06 exigem autorização própria.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
