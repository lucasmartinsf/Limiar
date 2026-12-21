# ALPHA.A3 — Cartão de revisão só quando algo pode mudar

Bloco A, terceira frente. Dono: Prometeu (Claude), em conversa própria. Revisão: Têmis. Auditoria do bloco: Atena.
Base: master `3a67f97`. Offline, mock, US$ 0. Modo fluido desabilitado. Sem mudar o contrato R3 nem o intérprete.
Leitura de Cronos para "confirmação seletiva" no roadmap aprovado; Lucas pode corrigir.

## Problema

No primeiro playtest, todos os 55 registros do diário passaram pelo cartão de revisão, inclusive "Olho meu
inventário", "O que carrego comigo?" e "Tem algo pra beber?". Confirmar uma pergunta não protege nada e cansa.
A NÚCLEO.JOGO.01 exige revisão para toda proposta da IA que **altere o estado do jogo**. Ela não exige revisão de
respostas que não mudam nada.

## Regra proposta

A prévia que já existe (`previa` em `servidor/alpha/revisao.js`) resolve a etapa sem dados e sem gravar. Quando a
prévia mostra que a etapa **não muda nada**, a mesa responde direto, sem cartão. "Não muda nada" exige ao mesmo
tempo: nenhum evento; nenhuma proposta comercial ou termos; nenhum teste de dado (`RequerDado`); nenhuma pendência
da A2 criada ou consumida; nenhum combate ou pendência ativa; plano de uma só etapa; e não ser aceite (`plano.aceite`).
Na dúvida, mostra o cartão. A decisão vem do motor, nunca do texto do modelo.

## Critérios de aceite

1. Perguntas, inventário, consultas de preço, gestos e esclarecimentos sem efeito respondem sem cartão, com o mesmo
   texto e o mesmo registro no diário que teriam após a confirmação. A reserva e a telemetria da chamada continuam
   iguais; nada é reenviado ao modelo.
2. Qualquer etapa com evento, cobrança, proposta, dado, combate, missão, movimento, consumo, descoberta ou duas
   etapas continua com cartão, como hoje. Testes cobrindo cada grupo mutável da JOGO.01.
3. A resposta direta é executada com o mesmo estado que a prévia viu. Se o estado mudou entre prévia e execução
   (outra aba, recarga), volta ao cartão. Repetir o pedido não duplica registro (idempotência atual preservada).
4. Desfazer, parada da sessão, retomada após falha e A1/A2 continuam funcionando. A pergunta pendente da A2 sempre
   passa pelo cartão quando aceita.
5. Botões manuais seguem o fluxo atual.
6. Regressões que falham em `3a67f97`, com contraprovas mutáveis. Núcleo, demonstração, ciclo e legado verdes.
   Fluxo no Alpha com mock e capturas de uma pergunta sem cartão e de uma ação com cartão.

## Fora do escopo

Pular o cartão em ações que mudam estado (isso seria o modo fluido, que continua desabilitado) e qualquer mudança
no R3, no intérprete ou nos textos do motor.
