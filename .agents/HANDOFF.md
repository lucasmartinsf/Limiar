# Passagem de contexto

## NÚCLEO.05.R3.A — correções determinísticas

Tarefa: [NÚCLEO.05.R3.A](tasks/NUCLEO.05.R3.A.md) | autor: Claude Code | base: `2b65526` | checkpoint de código: `25f8378` | branch: `claude/project-thread-rztdcr`.

- Alterações:
  - `nucleo/jogada.js` (novo): caminho do texto livre no jogo. Propõe, aceita, confere a conta e verifica se o alvo foi citado.
  - `servidor/campanhas.js`: `propostaAberta`, derivada do último registro do diário e passada ao resolvedor. Nenhum campo novo no envelope.
  - `servidor/http.js`: usa `jogada`, aceita `confirmar` em `/acao`, decide a frase da lista fechada antes do intérprete e projeta `proposta`.
  - `nucleo/acoes.js`: `confirmar` com `proposta` na validação de comandos. `servidor/diagnostico.js`: versão `qa01.2`, com `comercial` e `aceita`. `servidor/exemplos.js`: quatro frases do Mock.
  - Interface: cartão da proposta com etapas numeradas e botão Confirmar.
  - Intocados: `intencoes.js`, `referencias.js`, `interprete.js`, `avaliacao/`, `dados/`, gateway, narrador e legado.
- Decisões aprovadas: em [DECISOES.md](../limiar-nucleo/docs/DECISOES.md#consentimento-comercial-05r3a) e no índice de [DECISIONS](DECISIONS.md).
- Escolhas do executor, para conferência na revisão:
  - Módulo separado em vez de alterar `intencoes.js`, como a especificação previa. Motivo: o ajuste que separa o resolvedor histórico do jogo.
  - O aceite em frase fora da lista, como “Confirmo a cerveja e pago uma moeda.”, reapresenta a proposta com novo ID. O ID anterior deixa de valer.
  - Uma compra repetida junto de `confirmar` substitui a oferta que já estava na proposta, em vez de somar.
  - A etapa posterior que depende de dados entra na proposta como possível, e o resultado só existe depois do aceite.
- Testes existentes que mudaram, porque esperavam cobrança direta por texto: dois em `r2.test.js` (só os que passam pelo HTTP), dois em `http.test.js` e a sessão sintética de `diagnostico.test.js`. Os que chamam `intencoes.resolver` ficaram iguais.
- Verificação em `25f8378`:
  - Núcleo 158/158 (139 anteriores e 19 novos), legado 200/200, `demonstracao.js` e `ciclo.js` concluídos, corpus 06.E reproduzido (`20bcf319…`), benchmark Mock 72/72 e idêntico ao da base, exceto tempos.
  - `consentimento.test.js`, pelo HTTP real: os 8 testes falham no código da base e passam agora. O de F029 parte de 6 moedas e, na base, termina com 4 moedas e 2 cervejas.
  - `jogada.test.js`: em 19 cenas, 28.994 propostas válidas do intérprete sem nenhum débito e 288 aceites conferidos contra o texto exibido.
  - 05.V: 216 pedidos e 216 avaliações idênticos aos registros oficiais, com a rede simulada. Arquivos do R2 sem diferença.
  - Campanha criada pelo código da base, com compra pendente no formato antigo: abre sem alterar o arquivo, não cobra no “Confirmo.”, joga e desfaz até o início.
  - Navegador, com MockProvider e pasta temporária: proposta composta, clique duplo, Desfazer, “Confirmo.” depois de Desfazer, F029, duas abas, perda de conexão na recarga e largura de celular.
  - Zero inferências pagas. As campanhas locais do mantenedor não foram usadas nem alteradas.
- Limitações:
  - MockProvider e varredura mostram que o contrato não cobra sem aceite. Não mostram que um modelo entende a pessoa.
  - Erros de intenção sem cobrança continuam possíveis: andar, atacar o alvo citado, abrir uma conversa.
  - A checagem de alvo compara palavras inteiras. “Golpeio os lobos” e “Bebo um gole.” perguntam, e uma negação que cite o alvo passa.
  - Toda compra por texto ganhou uma entrada a mais, mesmo com o preço certo na frase.
  - A projeção narrativa lê só `termos`, então uma proposta de suborno chega sem preço. Fica para a 06.
- Pendências: revisão independente deste checkpoint e decisão do mantenedor. Registros para a Parte 2 estão no fim da [tarefa](tasks/NUCLEO.05.R3.A.md#registros-para-a-parte-2).
- Próximo passo: o revisor designado avalia `25f8378` e registra em [reviews/](reviews/README.md). Não iniciar a Parte 2, inferências pagas ou a 06 sem nova autorização.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
