# Modelo da fatia experimental

O processo que hospeda o núcleo fornece os objetos de [aventura](../dados/aventuras/fortaleza-fatia.json) e
[ficha inicial](../dados/personagens/lia.json). O núcleo não carrega arquivos. O exemplo executável é
[testes/demonstracao.js](../testes/demonstracao.js).

| Módulo em nucleo/ | Responsabilidade |
|---|---|
| integridade.js | Conferências compartilhadas de forma, números, dados JSON, personagem, relógio e NPCs. Cálculo de CA e congelamento. |
| conteudo.js | Validação da aventura e da ficha. Leitura das transições declaradas pela missão. |
| estado.js | Inicialização, consultas, invariantes centrais e restauração de JSON. |
| eventos.js | Aplicação determinística de uma alteração autorizada por chamada. |

As dependências seguem essa ordem. Um módulo pode importar os anteriores. Nenhum depende dos testes ou do legado.

## Fontes de verdade

A aventura contém lugares, saídas, catálogo, perfis, preços, condições, consequências e valores de partida.
A ficha fornece a identidade inicial e os dados de Lia. O estado recebe cópias independentes dos valores dinâmicos.
Depois da criação, as consultas e os eventos recebem a mesma definição estática de aventura e usam o estado corrente.
A ficha não é consultada novamente. Trate a aventura como constante durante a sessão.

IDs são strings únicas no conteúdo. Rótulos de exibição e descrições podem mudar sem efeito mecânico.
As posições iniciais dos NPCs na aventura são usadas apenas na criação. A presença atual vem do estado.
Os lobos são perfis do encontro. Ainda não há instâncias dinâmicas de combatentes.

## Leitura dos dados autorais

- As chaves de `inicio.flags` e `inicio.direitos` declaram os valores booleanos permitidos e seus padrões.
  As saídas apontam para lugares e podem declarar uma flag, fase de missão ou resultado de encontro exigido.
- A persuasão marca a tentativa, concede autorização em sucesso e deixa o suborno disponível em falha.
  O preço do suborno representa o débito. Nenhuma das duas alternativas desloca Lia.
- Preço é unitário em moedas. Uma oferta confirmada entrega item com quantidade ou um direito.
  A diária concede uma hospedagem. Descansar na estalagem a consome e restaura PV e fôlego aos máximos.
  Curas parciais também têm o máximo como teto. O emissor futuro deve calcular a variação exata.
- A missão declara oferta, aceite, objetivo e recompensa. O objetivo liga a vitória da matilha à fase pronta.
  Relatar a vitória a Bram dá direito a seis moedas uma vez, junto com a conclusão.
- A derrota encerra o combate, restaura os lobos e o encontro intacto e determina o resgate por Rui no pátio com 1 PV.
  Campos sem efeito declarado permanecem como estão, inclusive missão ativa, autorização, diária, inventário,
  fôlego e dinheiro.

São dados para futura resolução. Não existe interpretador de consequências. A validação confere IDs, referências,
tipos e limites da fatia, a sequência da missão e a consistência inicial. Não comprova alcançabilidade de objetivos
nem detecta toda contradição de autoria.
