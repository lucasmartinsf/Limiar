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

1. Cada chamada ao intérprete ganha um campo opcional `leitura` na própria entrada de `s.tentativas`. Ela já tem o id do
   pedido e já é preservada quando "Parar" ou outra aba muda a sessão durante a espera.
2. Conteúdo: `texto` (a frase digitada), `passos` (as etapas já validadas pelo contrato R3, como entram no `plano`, ou
   `null` se não houve resposta válida), `excedente` e `desfechos`, uma lista na ordem em que ocorrem.
3. Desfechos: `direta`, `confirmada`, `cancelada`, `parada` (resposta tardia ou cartão aberto ao encerrar) e `falha` (sem
   resposta válida). Uma leitura com duas etapas pode ter dois. Lista vazia é cartão ainda aberto. O vínculo é
   `s.pendente.plano.operacao`; a segunda etapa e a retomada após pagamento mantêm a operação original.
4. Botões, aceite de pagamento e "Sim" local não chamam o intérprete e não criam leitura.
5. A regra "nunca guardar erro bruto, prompt ou resposta do provedor" (`orcamento.js`) continua: só a estrutura
   validada, nunca o JSON recebido, o contexto enviado, a chave ou o erro.

## Critérios de aceite

1. Com o mock, frase confirmada, cancelada, direta, composta e com falha geram a leitura e os desfechos esperados,
   conferidos em `sessoes.sqlite` depois de reabrir o servidor.
2. "Parar" durante a espera e a disputa coberta na A3 preservam a leitura, sem mudar reserva, recibo ou contadores.
3. Repetir a mesma operação não duplica leitura nem desfecho. Desfazer não apaga nem altera leituras.
4. Uma sessão criada antes desta mudança, sem o campo, abre, joga, encerra e desfaz como hoje.
5. A leitura não aparece em nenhuma resposta HTTP, no resumo JSON, no relatório de `servidor/diagnostico.js` nem no
   contexto enviado ao intérprete. Teste com uma frase marcadora.
6. Nenhum teste existente muda de expectativa. Orçamento, telemetria e digest da campanha continuam iguais.
7. Núcleo, demonstração, ciclo e legado verdes. Atualizar `limiar-nucleo/docs/ALPHA-INT-01.md` (Telemetria) dizendo o que
   passa a ficar na sessão local e o que continua fora.

## Fora do escopo

Exportar, mostrar na interface ou criar comando de leitura: Cronos lê uma cópia da sessão se Lucas autorizar depois do
playtest. Também ficam fora P3-1 a P3-5. Se for preciso mexer na trava, no CAS ou na ordem das gravações, parar e
relatar a Cronos.
