# ALPHA.A6 — Saída com despedida e "Sim" sem pergunta, antes do 2º playtest

Correção dos achados P2-1 e P2-2 da
[auditoria interina](https://github.com/lucasmartinsf/Limiar/pull/53#issuecomment-7976019836).
Dono: Prometeu (Claude), em conversa própria. Revisão: Têmis. Base: master `064c623`. Prazo: integrada até 26/12.
Offline, mock, US$ 0. Modo fluido desabilitado. Sem mudar o contrato R3, o intérprete, a aventura ou o save.

Decisão de Lucas (23/12, cartão "Corrigir as duas falhas de conversa antes do playtest de domingo?"): "Corrigir antes".
O cartão dizia que a proteção de "Vou até Bram" ficaria mais frouxa: se o modelo entender um lugar, aparece o cartão de
confirmação com um aviso, em vez da recusa. Isso substitui o critério 1 da A1 só para esse caso.

## Problema

- **P2-1.** `procurar` (`nucleo/jogada.js`) recusa a saída quando a frase cita uma pessoa presente e não cita o lugar.
  Reproduzido em `064c623`, na estalagem: "Me despeço de Bram e saio", como `mover` com alvo `patio` ou nulo,
  responde "Bram está aqui. Você não saiu do lugar.". Desde a A3 isso ocorre sem cartão, e insistir gasta outra chamada.
- **P2-2.** `condicionada` sempre termina em "Quer fazer assim mesmo?", mas `perguntaPendente` só registra a pergunta
  fora de combate e com uma única etapa possível. Sem registro, o "Sim" vai ao intérprete e gasta uma chamada.

O motor não distingue "Vou até Bram" de "Me despeço de Bram e saio" sem interpretar linguagem, o que a A1 proíbe.
Por isso a decisão passa para quem joga, sempre antes de qualquer deslocamento.

## Regra proposta

Vale só onde `procurar` já se aplica e a pessoa citada está **presente**:

1. **Lugar explícito.** Se o intérprete deu um alvo que resolve para uma saída visível, a etapa segue como `mover` para
   esse lugar, com cartão e aviso do servidor: "Você citou Bram, que está aqui. Se confirmar, Lia sai daqui."
2. **Sem lugar (alvo nulo) e uma única saída possível.** Lia fica, com a resposta atual ("Bram está aqui. Você não saiu
   do lugar."), e o motor acrescenta "Quer ir para Pátio da fortaleza?" com a pendência da A2. O "Sim" abre o cartão do
   deslocamento sem chamar o intérprete. A resposta continua direta, sem cartão: `semEfeito` passa a aceitar
   `interacao.pergunta` só quando ela vem de `procurar`.
3. **Demais casos** (alvo é a própria pessoa, várias saídas sem alvo, saída recusada pelo motor na regra 2, pessoa
   ausente ou desconhecida): iguais a hoje.

Para P2-2: uma resposta de condição só termina em pergunta de sim ou não quando `interacao.pergunta` foi registrada. Sem
registro, o texto termina em "Essa etapa não foi executada. Se quiser, peça sem a condição." O combate continua sem
pendência.

## Critérios de aceite

1. "Me despeço de Bram e saio" e "Vou até Bram", na estalagem com Bram, alvo `patio`: cartão com destino Pátio da
   fortaleza e o aviso. Cancelar não muda nada; confirmar move uma vez; Desfazer volta.
2. As mesmas frases com alvo nulo: nenhum evento, resposta direta com a pergunta; "Sim" abre o cartão do pátio sem nova
   chamada nem reserva; outra frase ou Desfazer expira a pergunta.
3. "Vou até Bram" com alvo `bram`: resposta atual, sem deslocamento e sem pergunta.
4. No portão, "Agradeço a Nara e entro" com alvo `patio`: com passagem autorizada, cartão e aviso; sem autorização, o
   motor recusa a passagem, como numa saída comum. Nunca uma pergunta cuja resposta "Sim" o motor recusaria.
5. Nenhum deslocamento sem cartão confirmado, em nenhum alvo. Critérios 3 e 4 da A1 e respostas diretas da A3 mantidos.
6. Condição em combate, com alvo não reconhecido, com item não citado e em plano de duas etapas: o texto não pergunta sim
   ou não se não houver `interacao.pergunta`. Contraprova: "Se der, vou ao pátio" continua com pergunta e "Sim".
7. Testes da A1 com alvo `patio` mudam por esta decisão; o PR lista cada expectativa alterada. Nenhum outro teste muda
   de expectativa sem justificativa. As regressões falham em `064c623`.
8. Núcleo, demonstração, ciclo e legado verdes. Captura do cartão com aviso e da pergunta no Alpha com mock. Regra
   registrada em `limiar-nucleo/docs/DECISOES.md`.

## Fora do escopo

P3-1 a P3-5, pedidos compostos, "Vou até Rui levar o recado de Bram" quando o intérprete dá Rui como alvo, sinônimos e
qualquer reconhecimento de despedida por texto. Se a correção exigir mudar o formato do save ou a concorrência, parar e
relatar a Cronos.
