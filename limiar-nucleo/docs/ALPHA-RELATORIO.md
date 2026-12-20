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
- Um recibo pendente deixa o resumo provisório. Além da resposta original, a tela consulta a sessão
  até 30 vezes com intervalos de dois segundos, inclusive após recarga. Depois, recarregue para
  atualizar. Não há reenvio de pedidos nem reconciliação externa de reservas sem recibo.

**Salvar resumo JSON** solicita ao navegador um download local dos agregados no momento do clique.
O arquivo não inclui textos do jogador, notas, prompts, respostas, identificadores ou dados de jogo.
Salve outra vez se chegarem recibos ou se editar marcações. O navegador controla a conclusão do download.

Na raiz, execute `node limiar-nucleo/testes/alpha-relatorio-navegador.js "<caminho do Chromium>"`.
O ensaio inspeciona o conteúdo do arquivo antes do download, em perfil temporário e com mock.
