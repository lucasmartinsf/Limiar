# ALPHA.A8 — Falas depois da vitória

Dono: Cronos (Claude). Revisão: Têmis. Base: master `5df9a74`. Offline, US$ 0.
Exceção ao congelamento: Lucas escolheu "Corrigir antes de domingo" no cartão de 23/12/2026.

## Problema

Depois que Lia vence os lobos, Bram pergunta "Ouviu os uivos?", Rui manda procurar Bram por causa dos lobos, e
perguntar pela missão repete "Afaste os dois lobos" mesmo com a recompensa paga.

## Regra

- `acoes.conversar`: com o objetivo cumprido, Rui diz "Sem uivos, a feira volta a respirar." e Bram, depois de pagar,
  diz "Entre, aqueça as mãos. A trilha está calma, graças a você.". Antes disso e na entrega, nada muda.
- `intencoes.textoMissoes`: missão pronta diz para voltar a Bram; missão concluída diz que já foi paga.
- Não mudam: regras, eventos, saves, contrato R3, instrução do intérprete e `fortaleza-fatia.json` (o hash da aventura
  recusaria as campanhas existentes).

## Limites

- As descrições dos lugares ficam no JSON da aventura: o portão ainda cita o sino e o pátio ainda cita as pegadas.
- O caminho antigo R1, usado só em replays, mantém o texto de trabalho.

## Aceite

`testes/alpha-a8.test.js` falha na base e passa na entrega, com contraprovas das falas anteriores à vitória.
