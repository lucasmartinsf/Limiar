# NÚCLEO.05.R3.A — Correções determinísticas

Executor: Claude Code. Aprovada pelo mantenedor em 2026-12-15. Revisor: independente, a designar pelo mantenedor.
Base: master `2b65526`. Baseline: 139 testes do núcleo, 200 do legado, benchmark Mock 72/72.

## Origem

A 05.V não aprovou nenhum modelo. A investigação encontrou um defeito que não depende do modelo: com uma proposta de
compra pendente, a resposta “confirmar” mais “comprar” cobrava duas vezes no servidor de jogo (frase de F029).
Na bateria oficial o mesmo plano não cobrou, porque o cenário de F029 não traz proposta pendente. A cobrança
dupla foi reproduzida pelo HTTP, no código da base, com uma proposta criada pelo próprio servidor.

O mantenedor aprovou a direção do contrato R3: confirmação comercial independente do modelo, lista fechada de
aceites textuais, confirmação por botão e preservação de pedidos compostos. Esta tarefa executa só a Parte 1 da
especificação, no jogo atual e ainda com o contrato R2 do intérprete.

## Ajustes obrigatórios do mantenedor

- Vincular cada aceite à proposta específica exibida, com seus termos e a eventual etapa posterior, aproveitando
  revisão, IDs de operação e idempotência existentes.
- Impedir o reúso de confirmações antigas, inclusive após Desfazer, mudança de proposta, clique duplicado, reenvio e
  concorrência entre abas.
- Nenhuma saída do modelo cobra diretamente, inclusive suborno e compra composta.
- A confirmação mostra todas as etapas que serão executadas. Nenhuma consequência adicional não apresentada.
- Preservar a interrupção segura quando uma etapa posterior falhar.
- A checagem lexical de alvos é proteção parcial, não prova de intenção, e não pode virar um interpretador paralelo.
- Preservar o caminho histórico da avaliação R2 e as 216 avaliações oficiais, sem confundir o resolvedor histórico com
  o caminho protegido do jogo.
- Atualizar documentação e Agent Workspace.

Fora do escopo: schema R3, novo instrumento de avaliação, executor experimental, inferência paga, dependência nova,
campanha real e integração do narrador. Entrega por PR, sem merge.

## Critérios de aceite

- F029 pelo servidor real falha antes da mudança e passa depois.
- As 216 avaliações históricas são reproduzidas sem diferença e os arquivos do R2 não mudam.
- As suítes do núcleo e do legado passam. Uma campanha criada pelo código da base abre, joga e desfaz.
- Proposta, confirmação e Desfazer verificados na interface.

O resultado de cada critério está no [HANDOFF](../ARQUIVO-HANDOFF-2026-12.md). As regras aprovadas estão em
[DECISOES.md](../../limiar-nucleo/docs/DECISOES.md#consentimento-comercial-05r3a).

## Registros para a Parte 2

A Parte 2 e o experimento pago exigem autorizações separadas. Nada abaixo foi implementado.

Pedidos pelo mantenedor:

1. **Condições no campo `detalhe`.** A especificação guarda o detalhe no diário, sem efeito. Uma condição relevante,
   como “se você deixar por duas moedas” ou “só se for seguro”, muda o que a pessoa autorizou e precisa de tratamento
   definido, em vez de ser apenas guardada. O mesmo vale para uma etapa sem cobrança, que hoje não pede aceite.
2. **Etapas que se tornam possíveis depois.** O contrato não deve filtrar a segunda etapa pelo estado atual, e o
   servidor deve testá-la no estado que a primeira deixa. A Parte 1 já faz isso depois de um pagamento.
3. **Seleção experimental e aprovação operacional.** O experimento escolhe ou descarta configurações. Ele não aprova um
   modelo para o jogo, não o torna padrão e não inicia a 06. A aprovação operacional é outra decisão do
   mantenedor, com critério próprio.

Encontrados na execução:

4. O contexto ainda não informa a origem de Lia, a recompensa das missões nem a proposta aberta com suas etapas.
5. A resposta sobre uma missão já paga não diz que ela foi paga.
6. O executor da 05.V registrou só o commit. O novo deve gravar o hash dos módulos carregados e dos pedidos enviados e
   recusar alterações locais pendentes.
7. Os cenários novos devem ser produzidos pelo servidor. O F029 histórico mostra por quê: escrito à mão, escondeu a
   cobrança dupla.

Para a 06: a projeção narrativa lê só `termos`, então uma proposta de suborno chega ao narrador sem preço.
