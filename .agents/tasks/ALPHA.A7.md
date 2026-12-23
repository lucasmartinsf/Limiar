# ALPHA.A7 — Guardar a leitura do intérprete na sessão local

Dono: Prometeu (Claude), em conversa própria. Revisão: Têmis. Base: master `a34ea31`.
Prazo: integrada até 25/12. Se não estiver aprovada até lá, o 2º playtest usa a versão atual e esta tarefa espera.
Offline, mock, US$ 0. Sem mudar contrato R3, instrução, intérprete, motor, aventura, save da campanha ou interface.

Decisão de Lucas (23/12, cartão "Começar as quatro tarefas pequenas antes do playtest?"): "Fazer as quatro". O cartão
dizia: guardar, só no computador dele, como o modelo entendeu cada frase, inclusive nos cartões cancelados.

## Problema

No 1º playtest não deu para saber se "Vou até Bram" falhou no modelo ou no motor. `s.pendente` some ao confirmar ou
cancelar, o cancelamento só soma `recusadas`, e o diário guarda o resultado, não a leitura. A frase cancelada se perde.

## Regra proposta

1. A sessão ganha uma lista opcional `s.leituras`, com uma entrada por chamada ao intérprete, ligada à tentativa pelo id
   do pedido (`operacao`). `s.tentativas` continua sem conteúdo, como exigem os testes atuais. A lista é preservada nos
   mesmos pontos em que `tentativas` já é: "Parar" durante a espera e os dois ramos de `direta`.
2. Conteúdo: `operacao`, `texto` (a frase digitada), `passos` (as etapas já validadas pelo contrato R3, como entram no
   `plano`, ou `null` se não houve resposta válida), `excedente` e `desfechos`.
3. Cada desfecho é `{ ordem, desfecho }`, com `ordem` 1 ou 2 conforme a etapa da leitura:
   - `direta`, só depois de `confirmar` dar certo, e `confirmada`: levam também `resultado`, o do motor para essa etapa.
     Ele separa "o modelo errou" de "a regra recusou".
   - `cancelada`; `parada`, para resposta válida que chega depois de "Parar" ou cartão aberto ao encerrar.
   - `falha`, sem resposta válida, mesmo que chegue depois de "Parar".

   Não há registro de etapa descartada. Com a sessão aberta, etapa sem desfecho está pendente ou foi descartada; com a
   sessão encerrada, ela nunca chegou a um cartão. O `resultado` da etapa 1 e o diário dizem o motivo.
   O vínculo do cartão com a leitura é a operação do pedido original. Hoje ela se perde na retomada após pagamento, em que
   a etapa 2 recebe a operação do aceite. Corrigir só esse vínculo em `revisao.js`, sem mudar a operação da idempotência.
4. Botões, aceite de pagamento e "Sim" local não chamam o intérprete: não criam leitura nem desfecho.
5. A regra "nunca guardar erro bruto, prompt ou resposta do provedor" (`orcamento.js`) continua: só a estrutura
   validada, nunca o JSON recebido, o contexto enviado, a chave ou o erro.

## Critérios de aceite

1. Com o mock, frase confirmada, cancelada, direta, composta e com falha geram a leitura e os desfechos esperados,
   conferidos em `sessoes.sqlite` depois de reabrir o servidor. Na composta, incluir "Compro uma cerveja e bebo" com
   pagamento (a etapa 2 fica na leitura original) e um caso em que a etapa 2 nunca vira cartão.
2. "Parar" durante a espera e a disputa coberta na A3 preservam a leitura, sem mudar reserva, recibo ou contadores.
   Exceção conhecida: a janela da P3-1, em que o recibo já se perde hoje, pode perder também a leitura. Não corrigir aqui.
3. Repetir a mesma operação não duplica leitura nem desfecho. Desfazer não apaga nem altera leituras.
4. Uma sessão criada antes desta mudança, sem o campo, abre, joga, encerra e desfaz como hoje.
5. A leitura não aparece em nenhuma resposta HTTP, no resumo JSON, no relatório de `servidor/diagnostico.js` nem no
   contexto enviado ao intérprete. Teste com um marcador
   na frase e nas etapas (`alvo` e `detalhe`). O diário já guarda a frase confirmada e isso não muda.
6. Nenhum teste existente muda de expectativa. Orçamento, telemetria e digest da campanha continuam iguais.
7. Núcleo, demonstração, ciclo e legado verdes. Atualizar `limiar-nucleo/docs/ALPHA-INT-01.md` (Telemetria) dizendo o que
   passa a ficar na sessão local e o que continua fora.

## Fora do escopo

Exportar, mostrar na interface ou criar comando de leitura: Cronos lê uma cópia da sessão se Lucas autorizar depois do
playtest. Também ficam fora P3-1 a P3-5. Se for preciso mexer na trava, no CAS ou na ordem das gravações, parar e
relatar a Cronos.
