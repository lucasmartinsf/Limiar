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

A mesa responde direto, sem cartão, só quando **as duas condições** valem (decisão do motor, nunca do texto do modelo):

1. **Tipo sem efeito.** O plano tem uma só etapa, e o tipo da etapa traduzida está numa lista fechada no servidor:
   `informar`, `interagir`, `esclarecer`, `naoSuportada` (os mesmos de `semEfeito` em `nucleo/jogada.js`), mais a
   resposta da proteção A1 (`procurar` em `nucleo/jogada.js`) quando ela devolve esclarecimento sem sair do lugar
   ("Bram está aqui. Você não saiu do lugar."). `mover`, `usar`, `examinar`, `falar`, `atacar` e os demais tipos
   seguem com cartão mesmo quando falham sem efeito; ampliar a lista depende de evidência do 2º playtest.
2. **A prévia confirma que nada muda.** A `previa` (`servidor/alpha/revisao.js`) resolve a etapa sem dados e sem
   gravar, e mostra ao mesmo tempo: nenhum evento; nenhuma proposta comercial ou termos criados; nenhum teste de dado
   (`RequerDado`); nenhuma pendência da A2 criada ou consumida; nenhum combate ou pendência ativa; não é aceite
   (`plano.aceite`); e **não há proposta aberta (`c.proposta`) nem pergunta aberta da A2 (`c.pergunta`)**, porque o
   novo registro as encerraria (hoje o cartão avisa "Esta etapa encerra a oferta anterior").

Na dúvida, mostra o cartão.

## Critérios de aceite

1. Perguntas, inventário, consultas de preço, gestos e esclarecimentos sem efeito respondem sem cartão, com o mesmo
   texto e o mesmo registro no diário que teriam após a confirmação, mais uma linha curta com a leitura do pedido
   (por exemplo "Entendido como: interagir · nada mudou no jogo"), para o jogador ver quando uma ação foi lida como
   sem efeito. A reserva e a telemetria da chamada continuam iguais; nada é reenviado ao modelo.
2. Qualquer etapa de tipo fora da lista, ou com evento, cobrança, proposta, dado, combate, missão, movimento, consumo,
   descoberta ou duas etapas, continua com cartão, como hoje, inclusive falhas sem efeito desses tipos (`usar` sem o
   item, `mover` bloqueado). Com proposta ou pergunta da A2 abertas, qualquer pedido passa pelo cartão. Testes
   cobrindo cada grupo mutável da JOGO.01 e esses dois casos.
3. Concorrência: depois da resposta do intérprete, a rota recarrega a campanha, refaz a prévia e executa sob
   `disco.exclusivo` com a mesma revisão (CAS) que a prévia viu. Se o estado mudou (outra aba, recarga), volta ao
   cartão, sem nova inferência e sem nova reserva. Repetir o pedido não duplica registro (idempotência atual).
4. Desfazer, parada da sessão, retomada após falha e A1/A2 continuam funcionando. A pergunta pendente da A2 sempre
   passa pelo cartão quando aceita.
5. Botões manuais seguem o fluxo atual.
6. A sessão conta respostas diretas à parte em `s.playtest`, ao lado de `recusadas` e `bloqueios`, para comparar com
   os 55 cartões do 1º playtest.
7. Registrar em `limiar-nucleo/docs/DECISOES.md` a leitura da JOGO.01 item 4: revisão é exigida para o que altera
   estado; resposta sem efeito não exige.
8. Regressões que falham em `3a67f97`, com contraprovas mutáveis. Núcleo, demonstração, ciclo e legado verdes.
   Fluxo no Alpha com mock e capturas de uma pergunta sem cartão e de uma ação com cartão.

## Fora do escopo

Pular o cartão em ações que mudam estado (isso seria o modo fluido, que continua desabilitado) e qualquer mudança
no R3, no intérprete ou nos textos do motor.
