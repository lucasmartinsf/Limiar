# ALPHA.A4 — Beber ou usar um item que Lia possui

Bloco A, quarta frente. Dono: Prometeu (Claude), em conversa própria. Revisão: Têmis. Auditoria do bloco: Atena.
Base: master `75d2747`. Offline, mock, US$ 0. Modo fluido desabilitado. Sem mudar o contrato R3 nem o intérprete.

## Problema

No primeiro playtest (turnos 41 a 49), Lia comprou cerveja de Bram e não conseguiu bebê-la. O detalhe dos turnos
não foi preservado (a cópia autorizada da sessão foi apagada após o diagnóstico); a causa abaixo vem de reprodução
sintética em `bf74bd4`, com o motor direto (`acoes.resolver`, Lia com uma cerveja no inventário):

- `{ tipo: 'usar', item: 'cerveja' }` devolve "Não pode usar esse item." Com ou sem a cerveja, sem evento.
- Causa: em `fortaleza-fatia.json` a cerveja não tem `uso`. `acoes.usar` só aceita item com `uso`, e `conteudo.js`
  exige `uso.curarPv` ≥ 1, então um consumível sem cura não pode ser declarado.
- Agravantes: a mensagem de falta de item é fixa no tônico ("Sem tônico. Procure Rui no pátio."), e o botão "Usar"
  do inventário (`servidor/http.js`) só aparece com PV incompletos, o que não faz sentido para um item sem cura.

## Regra proposta

Sem mudar `fortaleza-fatia.json`. O hash da aventura (`servidor/campanhas.js`) recusa com `409 aventura_incompativel`
qualquer campanha criada com outro conteúdo, então alterar o JSON tornaria inacessíveis as campanhas existentes,
inclusive a do 1º playtest (parecer da Têmis no PR #50).

Regra do motor em `acoes.usar`: item sem `slot` e sem `uso` é **consumível narrativo**. Se Lia o possui, usar gasta 1 e
não tem outro efeito. `referencias.js` já trata como usável todo item sem `slot`. Itens com `uso` (tônico) seguem a
regra atual; itens com `slot` (espada, cota, escudo) seguem "Não pode usar esse item.". O texto vem do motor, genérico
e sem prosa por item: por exemplo "Item consumido: Cerveja." (o narrador do Bloco B poderá enriquecê-lo). Nenhum campo
novo de conteúdo e nenhum efeito mecânico novo; qualquer efeito da cerveja é decisão de design de Lucas.

Limite conhecido: a regra é implícita. Um conteúdo futuro com item sem `slot` que não deva ser gasto (chave, carta)
terá de declarar isso, e essa mudança de conteúdo já romperia a compatibilidade de qualquer forma. Registrar a regra
e o limite em `limiar-nucleo/docs/DECISOES.md`.

## Critérios de aceite

1. Com cerveja no inventário, "Bebo a cerveja" vira `usar cerveja`, passa pelo cartão (a A3 mantém `usar` com
   cartão), gasta 1 cerveja e registra o uso no diário. Desfazer devolve a cerveja. Com PV completos, a cerveja é
   gasta normalmente; o tônico não (ordem das verificações explícita em `acoes.usar`).
2. O tônico continua igual: cura até o máximo, gasta 1 e, com PV completos, não gasta nada ("Você já está com os PV
   completos."). Sem tônico, o texto continua literalmente "Sem tônico. Procure Rui no pátio." (caso F072 da
   avaliação). Item com `slot` continua "Não pode usar esse item."
3. Em `acoes.usar`, sem o consumível narrativo, a mensagem nomeia o item pedido e não cita tônico nem Rui. Nada é
   gasto. Os textos de falta em `jogada.js` e `intencoes.js` ("Você não tem esse item.") ficam como estão.
4. O botão "Usar" (`servidor/http.js`) aparece para consumível narrativo que Lia possui, fora de combate, com
   qualquer PV; para itens com `uso`, mantém a regra atual de PV incompletos.
5. `fortaleza-fatia.json` e `conteudo.js` não mudam. Teste que cria uma campanha com a aventura atual e a reabre
   depois da mudança, sem `409`. Saves antigos continuam carregando.
6. Regressões que falham em `75d2747`, com contraprovas (tônico, item com `slot`, item ausente). O teste de varredura
   R3.A-01 (`testes/jogada.test.js`, "Uso o tônico e a cerveja.") pode mudar o número de duplas; ajustar só o número,
   com justificativa no PR. Núcleo, demonstração, ciclo e legado verdes. Fluxo no Alpha com mock: comprar e beber a
   cerveja, com captura.

## Fora do escopo

Versionamento de conteúdo, novo campo em `uso`, efeitos mecânicos novos, novos consumíveis, mudanças no R3, no
intérprete ou na compra. Pedidos vagos como "Bebo" continuam com a pergunta atual ("Qual item você quer usar?").
