# Modelo da fatia experimental

O processo que hospeda o núcleo fornece os objetos de [aventura](../dados/aventuras/fortaleza-fatia.json) e
[ficha inicial](../dados/personagens/lia.json). O núcleo não carrega arquivos. O exemplo executável é
[testes/demonstracao.js](../testes/demonstracao.js).

| Módulo em nucleo/ | Responsabilidade |
|---|---|
| integridade.js | Conferências compartilhadas de forma, números, dados JSON, personagem, relógio e NPCs. Cálculo de CA e congelamento. |
| conteudo.js | Validação da aventura e da ficha. Leitura das transições declaradas pela missão. |
| estado.js | Inicialização, consultas, invariantes centrais e restauração de JSON. |
| eventos.js | Aplicação de um evento ou de uma ação atômica com vários eventos. |
| rolagens.js | Faces e total dados uma semente, um contador e um pedido lógico. |
| combate.js | Opções do turno, iniciativa, aproximação, ataques, respostas automáticas e desfecho. |
| acoes.js | Valida comandos, lista opções e resolve a exploração a partir do estado e das rolagens. |
| referencias.js | Entidades conhecidas (lugares, pessoas, adversários, itens, ofertas, missões) e resolução de referências. |
| intencoes.js | Resolvedor histórico da avaliação R2 e do contrato 05. No jogo, só responde a consultas e gestos sem efeito. |
| etapas.js | Traduz as etapas do contrato experimental R3 para os passos que jogada.js executa. |
| jogada.js | Caminho protegido do texto livre no jogo: etapas, proposta comercial, aceite e citação do alvo. |
| narrativa.js | Projeção pura de uma confirmação já aplicada em fatos públicos para o narrador (06.P, sem uso no fluxo). |

Os módulos podem importar os anteriores. Nenhum depende do servidor, dos testes ou do legado.

## Servidor local

`servidor/campanhas.js` carrega o conteúdo e coordena as confirmações. `criarServico({ diretorio })`
permite isolar o armazenamento. `servidor/arquivos.js` concentra disco e exclusão entre escritores.
`servidor/http.js` expõe uma projeção explícita. Inicie com `node limiar-nucleo/servidor/http.js`
na raiz. O processo informa a URL local em uma porta livre de 127.0.0.1.
Um único Host é obrigatório, `127.0.0.1:porta` ou `localhost:porta`, com a porta efetiva da conexão.
Outras autoridades recebem 400 antes da leitura do pedido ou da campanha.

| Rota | Contrato |
|---|---|
| POST /campanhas | Criar com `{"operacao":"id-unico","revisao":0}`. Retorna 201 ou 200 na repetição. |
| GET /campanhas | IDs dos arquivos definitivos, sem abrir os estados. Compatibilidade é verificada na carga. |
| GET /campanhas/:id | Revisão e visão corrente do personagem e dos NPCs presentes. |
| POST /campanhas/:id/desfazer | Mesmo formato da criação, com novo ID de operação e revisão atual. |
| POST /campanhas/:id/acao | `acao` com tipo mover (destino), examinar, falar (npc), persuadir, subornar, comprar (oferta, quantidade), usar (item), descansar, aceitar (missao), entregar (missao) ou confirmar (proposta). |
| POST /campanhas/:id/pendencia | `acao` com tipo rolar ou cancelar. |
| POST /campanhas/:id/texto | `operacao`, `revisao` e `texto` de até 500 caracteres. |

Mover para a toca inicia o encontro. Durante a luta, a mesma rota de ação aceita `aproximar` ou `atacar`
com `alvo` (ID de lobo), além de `folego` e `passar` sem parâmetros. O servidor escolhe ator, equipamento e dados.
Os comandos também incluem `operacao` e `revisao`, como neste pedido para ir ao pátio.

```json
{"operacao":"passo-1","revisao":3,"acao":{"tipo":"mover","destino":"patio"}}
```

GET / serve a interface de botões. A projeção inclui localização, presentes, saídas, opções de entrada,
histórico público, dado e bônus pendentes, relógio, fôlego, itens, equipamentos, ofertas, diária e missões
apresentadas. Em combate inclui ordem, ativo, rodada, economia, distâncias, derrotados e ações por alvo.
Com uma proposta comercial aberta, traz `proposta` com `id`, `etapas` e `total`, usada pelo botão Confirmar.
O relato mostra faces e dano efetivo. PV exatos, CA e modificadores dos lobos, CD e diário bruto ficam no servidor.
A interface usa só essa projeção; diário, combate, comércio e estados de requisição estão em
[INTERFACE-UI01.md](INTERFACE-UI01.md).

Os POST exigem JSON de até 4096 bytes, sem campos adicionais. IDs de operação têm 1 a 128 caracteres
alfanuméricos ASCII, hífen ou sublinhado. Prefira UUIDs novos e preserve o mesmo ID em retentativas.
O ID da campanha deriva por SHA-256 do ID de criação, com prefixo fixo. Não é credencial.

Pedidos malformados recebem 400, ausências 404, conflitos e incompatibilidade autoral 409 e falhas internas
500 sem detalhes privados. Confirmar uma proposta que não é a aberta recebe 409 `proposta_vencida`.
Comandos reconhecidos mas impedidos retornam 200 com explicação no diário.
Não existe rota de eventos ou autenticação. Restrinja o uso ao ambiente local.

## Interpretação

`servidor/interprete.js` usa o AI Gateway e o registro de provedores em `ai/`. O contrato padrão é
`nucleo-05r2`, descrito em [INTERPRETE-R2.md](INTERPRETE-R2.md). O contrato `nucleo-05` continua disponível
com `criarInterprete({ contrato: 'nucleo-05' })` apenas para replays e para o instrumento R1.

A entrada contém a cena pública: local, PV, moedas, fôlego, pendência, combate, entrada, hospedagem,
as entidades conhecidas com a elegibilidade calculada pelo motor, a proposta comercial confirmável e as três
interações recentes (até 160 caracteres do pedido e 200 da resposta). O JSON de entrada tem teto de 6.000
caracteres. A instrução fixa e o schema, montado a cada pedido com enums dos IDs conhecidos, são enviados à
parte. Uma tentativa, uma rota, 45 segundos e 256 tokens de saída. O console recebe operação, modelo,
provedor, latência, status, consumo e custo quando disponíveis. Falha do provedor ou proposta inválida
retorna 502 e mantém a entrada no chat.

A proposta contém `passos`, lista de um ou dois comandos, e `excedente`. Este pedido combina uma compra
com preço declarado e um aceite.

```json
{"passos":[{"tipo":"comprar","oferta":"venda-cerveja","referencia":null,"quantidade":1,"total":1},
 {"tipo":"aceitar","missao":"vigilia","referencia":null}],"excedente":false}
```

Cada referência traz um ID conhecido, uma `referencia` textual curta para algo fora do contexto, ou ambos
nulos quando o pedido não especifica. Em `informar`, `referencia` pode acompanhar `sobre` como o detalhe
perguntado. O servidor resolve a referência no estado de cada etapa, sem revelar
entidades ocultas. Além das ações dos botões há `informar` (tema e entidade), `interagir`, `esclarecer`
(opções conhecidas), `confirmar` (reapresenta a proposta aberta) e `naoSuportada`. O esquema rejeita campos
extras. Só o servidor emite eventos e respostas. Cada etapa tem resultado explícito entre `sucesso`, `falha`,
`pendencia`, `informacao`, `interacao`, `esclarecimento`, `confirmacao` e `naoSuportada`.
O diário relaciona etapas a eventos e rolagens por contagens em ordem. O chat mostra somente os resultados.
Compra e suborno por texto nunca cobram: gravam uma [proposta comercial](ESTADO.md#proposta-comercial), que só o
botão Confirmar ou uma frase da lista fechada executa. As compras exibidas também ficam em `termos`, público.

## Fontes de verdade

A aventura contém lugares, saídas, catálogo, perfis, preços, condições, consequências e valores de partida.
A ficha fornece a identidade inicial e os dados de Lia. O estado recebe cópias independentes dos valores dinâmicos.
Depois da criação, as consultas e os eventos recebem a mesma definição estática de aventura e usam o estado corrente.
A ficha não é consultada novamente. Trate a aventura como constante durante a sessão.

IDs são strings únicas no conteúdo. Rótulos de exibição e descrições podem mudar sem efeito mecânico.
As posições iniciais dos NPCs na aventura são usadas apenas na criação. A presença atual vem do estado.
Os perfis dos lobos ficam na aventura. Seus PV atuais e distâncias só existem em `estado.combate`.

## Leitura dos dados autorais

- As chaves de `inicio.flags` e `inicio.direitos` declaram os valores booleanos permitidos e seus padrões.
  As saídas apontam para lugares e podem declarar uma flag, fase de missão ou resultado de encontro exigido.
- A persuasão marca a tentativa, concede autorização em sucesso e deixa o suborno disponível em falha.
  O preço do suborno representa o débito. Nenhuma das duas alternativas desloca Lia.
- O cliente envia o ID da oferta e a quantidade inteira positiva. O servidor identifica o vendedor presente,
  calcula o total e confirma débito e entrega juntos. A diária exige quantidade 1 e direito livre.
  Descansar na estalagem com Bram consome o direito, avança o relógio e restaura PV e fôlego aos máximos.
- As coleções `missoes` e `encontros` são indexadas por ID e têm fases iniciais em `inicio` sob as mesmas chaves.
  Cada objetivo referencia o encontro correspondente e seu resultado de vitória.
  Relatar a vitória a Bram dá direito a seis moedas uma vez, junto com a conclusão.
- A derrota encerra o combate, restaura os lobos e o encontro intacto e determina o resgate por Rui no pátio com 1 PV.
  Campos sem efeito declarado permanecem como estão, inclusive missão ativa, autorização, diária, inventário,
  fôlego e dinheiro.

A validação confere IDs, referências,
tipos e limites da fatia, a sequência da missão e a consistência inicial. Não comprova alcançabilidade de objetivos
nem detecta toda contradição de autoria.

## Narrador (06.P)

`servidor/narrador.js` prepara uma narração opcional de uma confirmação já aplicada, com o AI Gateway e o
MockProvider. Ele ainda não está ligado ao HTTP, às campanhas nem à interface. Contrato, limites e plano de
integração estão em [NARRADOR-06P.md](NARRADOR-06P.md).

O corpus e a rubrica de avaliação narrativa offline (06.E) estão em [AVALIACAO-06E.md](AVALIACAO-06E.md).

A exportação local de diagnóstico de sessão (QA.01), somente leitura e fora do HTTP, está em
[DIAGNOSTICO-QA01.md](DIAGNOSTICO-QA01.md).

