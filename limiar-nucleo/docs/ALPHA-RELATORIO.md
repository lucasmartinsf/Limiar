# Resumo local da sessão Alpha

**Confirmar parada** encerra a sessão no servidor. Só depois aparece o resumo, também ao reabrir.
**Continuar sessão** cancela a parada. Uma falha ao exibir ou salvar o resumo não desfaz o encerramento.

- A duração usa o relógio do servidor da criação à parada, incluindo pausas e períodos com a aba fechada.
  Um recibo posterior atualiza as métricas da chamada iniciada nessa janela, sem estender a duração.
- A telemetria da Alpha conta tentativas reservadas. A mediana (inferior para pares) e a máxima usam
  apenas tempos disponíveis. A soma dos custos confirmados exclui as reservas retidas. No mock os
  valores são simulados. Uma chamada ainda em espera conta como pendente e fica fora das falhas.
- **Propostas recusadas** conta cancelamentos explícitos na revisão, inclusive de ações manuais.
  **Bloqueios antes do envio** conta pedidos impedidos na reserva, sem contar um aviso de saldo
  sozinho. Falhas do intérprete ou provedor aparecem separadamente.
- A duração e os dois contadores novos ficam indisponíveis em sessões anteriores. **Sem dados**
  corresponde a `null`. As [marcações](ALPHA-FEEDBACK.md) pertencem ao navegador atual.
  Se o armazenamento falhar, contagens positivas são parciais e zeros ficam desconhecidos.
- Um recibo pendente deixa o resumo provisório. Mesmo ao retomar uma sessão ativa, a tela faz até
  30 consultas GET com intervalo de dois segundos e limite de cinco segundos por consulta. Depois,
  **Atualizar sessão** faz uma consulta por clique. A parada continua disponível. Nenhuma consulta
  reenvia pedidos, aprova etapas ou libera reservas. Uma resposta válida volta à revisão. Se o servidor
  perdeu o recibo, a tela não consegue recuperá-lo sozinha.

**Salvar resumo JSON** solicita ao navegador um download local dos agregados no momento do clique.
O arquivo não inclui textos do jogador, notas, prompts, respostas, identificadores ou dados de jogo.
Salve outra vez se chegarem recibos ou se editar marcações. O navegador controla a conclusão do download.

Na raiz, execute `node limiar-nucleo/testes/alpha-relatorio-navegador.js "<caminho do Chromium>"`.
O ensaio inspeciona o conteúdo do arquivo antes do download, em perfil temporário e com mock.
