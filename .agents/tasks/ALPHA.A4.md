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

Um item pode declarar `uso` com `consumir` obrigatório e efeito opcional. `curarPv` passa a ser opcional. A cerveja
ganha `uso: { consumir: 1 }`, sem efeito mecânico. Usar um consumível que Lia possui gasta a quantidade declarada e
responde com texto do motor ou do conteúdo, nunca do modelo (por exemplo "Você bebe a cerveja."). Qualquer efeito
mecânico da cerveja (fôlego, moral, embriaguez) é decisão de design de Lucas e fica fora desta tarefa.

## Critérios de aceite

1. Com cerveja no inventário, "Bebo a cerveja" vira `usar cerveja`, passa pelo cartão (a A3 mantém `usar` com
   cartão), gasta 1 cerveja e registra o uso no diário. Desfazer devolve a cerveja.
2. O tônico continua igual: cura até o máximo, gasta 1 e, com PV completos, não gasta nada ("Você já está com os PV
   completos."). Item sem `uso` (espada, cota, escudo) continua "Não pode usar esse item."
3. Sem o item, a mensagem nomeia o item pedido, sem citar o tônico nem Rui quando o item é outro. Nada é gasto.
4. O botão "Usar" aparece para todo consumível que Lia possui em quantidade suficiente, fora de combate; para itens
   com cura, mantém a regra atual de PV incompletos.
5. `conteudo.js` aceita `uso` sem `curarPv` e continua recusando `consumir` ou `curarPv` inválidos. Campanhas e
   saves antigos continuam carregando.
6. Regressões que falham em `75d2747`, com contraprovas (tônico, item sem `uso`, item ausente). Núcleo,
   demonstração, ciclo e legado verdes. Fluxo no Alpha com mock: comprar e beber a cerveja, com captura.

## Fora do escopo

Efeitos mecânicos novos, novos consumíveis, mudanças no R3, no intérprete ou na compra. Pedidos vagos como "Bebo"
continuam com a pergunta atual ("Qual item você quer usar?").
