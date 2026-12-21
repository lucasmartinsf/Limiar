# ALPHA.A5 — Regressões do diário: ação composta e retomada sem efeito duplicado

Bloco A, quinta e última frente antes da auditoria. Dono: Prometeu (Claude), em conversa própria. Revisão: Têmis.
Base: master `ae88ecd`. Offline, mock, US$ 0. Modo fluido desabilitado. Sem mudar o contrato R3 nem o intérprete.

## Objetivo

Fechar o Bloco A com uma bateria de regressão, pelo fluxo do Alpha com mock, para os caminhos em que um pedido gera
mais de um efeito ou é repetido. Não há falha confirmada do 1º playtest nesses caminhos: o detalhe da sessão não foi
preservado. Esta frente é de verificação primeiro. Corrige só o que um teste mostrar errado.

## Cenários (cada um com o estado do diário e do personagem conferido antes e depois)

1. **Compra composta.** "Compro uma cerveja e bebo." (sugestão S1 da Têmis no PR #51): a proposta lista as duas
   etapas e nada é cobrado antes do aceite; no aceite, moedas −1, cerveja +1 e cerveja −1, uma vez só; PV inalterado.
2. **Aceite repetido.** Reenviar o mesmo aceite (mesma operação) ou aceitar de novo após recarregar a página não
   cobra nem consome outra vez. Aceite com operação nova depois da proposta encerrada recebe `proposta_vencida`.
3. **Plano de duas etapas mutáveis.** Uma etapa de movimento seguida de outra ação (por exemplo, ir ao pátio, já
   visitado, e falar com Rui): cada etapa mutável passa pelo próprio cartão e gera uma revisão e um registro, na
   ordem; falha da segunda etapa não desfaz nem repete a primeira e o texto diz o que não aconteceu. (Corrigido em
   21/12 após o PR #53: a versão anterior pedia uma revisão só, o que exigiria mudar o contrato R3 para compostos.)
4. **Desfazer composto.** Cada Desfazer reverte o último registro com efeito e oculta os registros sem efeito
   posteriores. No cenário 3, um Desfazer volta ao estado anterior; na compra composta, o primeiro devolve a cerveja
   e o segundo a moeda, sem nunca sobrar cobrança sem o item. Some do chat e do percurso e não deixa proposta nem
   pergunta da A2 abertas. (Corrigido em 21/12 após o PR #53: desfazer o grupo de uma vez exigiria mudar o formato do
   save e a transação.)
5. **Retomada após falha do intérprete.** Com timeout, 429 ou 5xx classificados (reserva retida), o mesmo pedido com
   a mesma operação não chama o intérprete de novo nem cria registro; um pedido novo funciona e não executa nada da
   tentativa anterior. Recarregar com o cartão aberto e aprovar executa uma vez.
6. **Resposta direta da A3 repetida.** Repetir a mesma operação de uma resposta direta não duplica o registro nem o
   contador `diretas`.

## Critérios de aceite

1. Um teste por cenário em `testes/alpha-a5.test.js`, usando as rotas do Alpha e o mock, com contraprovas.
2. Cenário que passa na base fica como guarda e é declarado assim no PR. Cenário que falha na base recebe a menor
   correção possível, com o teste falhando em `ae88ecd` e passando depois.
3. Se uma falha exigir mudança de concorrência, transação ou formato do save, parar e relatar a Cronos antes de
   corrigir: pode ser caso para Hefesto (Codex), que depende de Lucas.
4. Nenhum texto do motor muda sem necessidade. Núcleo, demonstração, ciclo e legado verdes. Capturas só se a
   interface mudar.

## Mantido para depois do 2º playtest

Decisão da coordenação em 21/12: pedido composto com uma revisão só e Desfazer do pedido composto num clique
dependem do contrato R3 para compostos e do formato do save. Ficam para depois do 2º playtest, com evidência de uso.

## Fora do escopo

Contrato R3 para pedidos compostos (adiado para depois do 2º playtest), "Vou até Bram e falo com ele", narrador,
pendências menores já registradas (rótulo do "Sim", `parar` fora da trava) e qualquer inferência real.
