# Entradas
Limiar.cmd inicia mesa.js em Node, HTTP local na porta 47831. index.html carrega scripts clássicos com escopo global. portal.js seleciona campanhas e fichas. tema.css controla o layout.
POST /dados compara X-Version e substitui JSON via arquivo temporário. change guarda a ficha anterior no log. undo reverte a última operação. campanha.json é o legado, campanhas/ contém UUIDs.
POST /dano e POST /dano/desfazer usam o mesmo arquivo e a mesma versão. dano.js valida a intenção, resolve sobre a ficha em disco e registra o resultado. O navegador adota o estado devolvido pela mesa. Os detalhes de reenvio e compatibilidade estão em [Autoridade do estado](AUTORIDADE.md).
jogo.js envia /jogar, concilia alterações e persiste o turno. narrador.js prepara o contexto com direcao.json e turno.json. O [gateway de IA](AI.md) escolhe o adapter e valida a resposta antes de devolver o turno. contexto.js seleciona cânone. livros.js indexa arquivos externos e src/borderlands.js seleciona trechos.
mundo.js reconstrói fatos públicos pelo log no servidor e navegador. atlas.js apresenta lugares, NPCs, itens e correções. Consulte rules/ para os demais módulos.

testes-mesa.js classifica a rolagem, protege a CD privada e vincula o turno definitivo ao resultado salvo. O histórico representa cada transição e permite desfazê-las individualmente.

encontro.js recebe a intenção attack e chama ataque.js com os dados locais XPHB/XMM/HotB de livros.js. A operação reutiliza resolveDice, checkBonus e a absorção de dano de dano.js. Munição, ficha do alvo, estado da peça, economia de ações e recibo são publicados no mesmo rename.

POST /rolar lê a ficha e o teste pendente no JSON versionado. rolagens.js sorteia e grava o resultado. modificadores.js fornece as mesmas regras de cálculo para o servidor e as prévias da ficha. dados.js anima as faces recebidas.

painel.js apresenta a preparação e envia intenções a /encontro. combate.js contém a transição compartilhada pela prévia e pela mesa. encontro.js protege o estado persistido em /dados e /dano e valida quem pode agir antes de /jogar. A iniciativa continua em /rolar. Após cada commit, runNPC em painel.js relê o participante ativo. jogo.js informa se a gravação terminou. Uma única sequência por aba pode estar em andamento. A proteção entre abas permanece no servidor, por versão e identificador de operação. encontro.js valida capacidades conhecidas e executa preparações e ataque sobre a mesma cópia do estado antes de persistir. narrador.js projeta posições conforme board.mode.

npc.js resolve referências públicas e mantém o vínculo privado com o bestiário por identidade. Diálogo e registro no atlas dispensam ficha. A preparação mecânica e a iniciativa validam os participantes antes de abrir o encontro. Limiar não importa o bestiário D&D.

aventura.js apresenta a ficha, Inventário, relações, prólogo e sugestões. physique, equipment e relations são opcionais por personagem e acompanham change/undo. Itens usam o inventário textual existente. Slots consomem cópias disponíveis e não calculam bônus nem restringem categorias. Cada NPC é identificado pelo nome. Amizade e romance começam em zero. Romance exige habilitação manual entre adultos em Mundo → Pessoa. Deltas justificados limitados a ±5 por turno e avisos a cada 25 pontos. A escolha explícita de missão é enviada ao narrador e prevalece na gravação do turno. Respostas livres e testes previstos dependem da interpretação do narrador.
Leitura opcional via POST /voz. Defina LIMIAR_TTS_KEY no ambiente do servidor e reinicie a mesa. A chave não é enviada ao navegador nem ao subprocesso Codex. Cada leitura confirmada envia as falas à OpenAI em blocos, com cobrança separada. Parar não estorna blocos já enviados.

O servidor do jogador recusa as rotas /ai-lab. O processo local ai/lab-local.js abre a interface de operador na porta 47832 e exige uma chave temporária para consultar e gravar experimentos. ai/lab.js planeja o lote e usa o gateway com rotas próprias. ai/scenarios.js fornece snapshots e critérios. ai/history.js grava execuções e avaliações locais separadamente. ai/lab.html reabre e compara os arquivos.

publico.js projeta a campanha, os recibos e os turnos para HTTP. A Mesa compara o corpo recebido com a representação pública e preserva o conteúdo privado ao publicar o JSON completo por rename. Uma referência assinada vincula a memória recém-gerada à proposta, à campanha e à versão da gravação. atlas-legado.js recupera no servidor fatos do formato histórico.

ai/gameplay.js identifica as intenções de /jogar, compartilha a geração em andamento e guarda a resposta pública. O gateway consulta o saldo de tentativas imediatamente antes de invocar o adapter. O encerramento do turno e o Desfazer continuam nos comandos mecânicos. O Lab mantém sua própria execução e reserva financeira.

aventura.js exporta gearCounts e compactItems para o servidor e fornece as mesmas funções à interface. A projeção compacta prioriza até dois itens citados na ação e os três primeiros da mochila, sem repetir nomes. O campo equipment identifica os slots ocupados separadamente.

mundo.js reconstrói o atlas por entityId e consulta nomes e aliases para referências textuais. A ordem do diário determina a sequência das renomeações.

missoes.js valida oportunidades, decisões e transições antes da assinatura em /jogar. /dados protege fatos históricos e valida edições do atlas antes da persistência. mundo.js reproduz os fatos aceitos e conserva a leitura de marcos legados.

POST /recompensa lê a promessa no atlas ou o plano assinado no turno persistido. recompensas.js valida o destinatário, calcula sobre uma cópia da ficha e publica pelo mesmo persist de mesa.js. marcos.js contém a regra existente de registro de marcos.

## Narrador por campanha

A interface grava narratorPreference no JSON versionado da campanha por /dados. /jogar lê a preferência da cópia do servidor para as tarefas narrator e npc. O gateway monta uma rota explícita com o adapter registrado e aplica os limites de gameplay. O AI Lab mantém sua configuração independente.

## QA.1a — Autoridade espacial

narrador.js deriva o schema estrito de gameplay sem scene e informa a origem canônica nos dois perfis. O gateway valida também o formato anterior com scene opcional. O arquivo turno.json continua sendo a referência histórica para o AI Lab. A simulação do Lab identifica descartes espaciais antes de atribuir sucesso à resposta normalizada.

autoridade.js delega a decisão a localizacao.js antes da assinatura. mundo.js reconstrói hereId e routeIds pelos fatos do diário. atlas.js usa essas referências para distinguir lugares homônimos. O cliente aplica o destino assinado quando movement é arrived. requiresApproval controla apenas a revisão adicional. A gravação passa por validCommit em /dados ou /dano. O registro de rejeição em ai/gameplay.js usa o mesmo intentId da telemetria de consumo.

QA.1a.1 vincula a descrição do alvo a nomes no histórico público recente da ficha. O servidor preserva o vínculo privado no turno e exige evidência de deslocamento na ação atual ou na continuação da viagem. O mesmo commit publica o turno e a visita, validando o destino na ficha. Desfazer remove o evento e recupera o vínculo anterior.

## P1.3a — Movimento semântico

narrador.js inclui o schema de movimento.js nos perfis normal e compacto. O contexto fornece origem, viagem e catálogo de lugares públicos. localizacao.js encaminha a proposta à resolução semântica e mantém a leitura anterior para contratos sem movement, incluindo os cenários históricos do Lab. O novo caminho usa a classificação do narrador e verifica a autorização do jogador separadamente. A identificação da chegada dispensa uma frase padrão.

autoridade.js assina a decisão e verifica a ficha no commit. publico.js conserva a viagem privada e a referência temporária de diagnóstico. Após o rename, a Mesa consome essa referência uma vez e registra a aplicação em ai/gameplay.js. O registro de diagnóstico é local e sua indisponibilidade não reverte uma gravação bem-sucedida.

### P1.3a.1 — Sugestões de deslocamento

chooseReply entrega a opção a sendTurn, que envia suggestionRef com o intentId de origem e a posição na lista. A assinatura cobre as sugestões. /jogar verifica X-Version, turno atual, ficha, texto e opção completa. Uma referência divergente recebe 409 antes da geração. Se houve registro intermediário, mudança de origem ou indicação de teste, a Mesa reavalia a ação como texto livre. O vínculo com a sugestão não substitui validação de destino, teste e impedimentos. Saves sem a referência continuam aceitando ações livres.

### P1.3a.2 — Origem da autorização

O cliente já enviava a escolha correta. Em movimento.js, selected apenas habilitava uma forma adicional de comando simples. A ausência de alvo textual interrompia a autorização antes da consulta ao histórico. Agora offeredDestination usa a oferta validada por /jogar e os nomes e aliases anteriores à proposta. Para um retorno explícito pelo mesmo caminho, authorize combina routeIds de mundo.js com a chegada autorizada do ator. A decisão permanece restrita ao deslocamento e segue para as verificações de chegada existentes. Nenhum novo campo de campanha ou chamada ao provedor.

### QA.1b — Identidade narrativa e ficha mecânica

O atlas reconstruído do log continua sendo a fonte das Pessoas. A preparação de /jogar fornece ao narrador a identidade pública e os dados mecânicos relevantes. O schema de gameplay aceita variantes com entityId em world Pessoa, lines, rapport e combat.participants. O contrato anterior por nome continua válido. O AI Lab conserva seus contratos históricos.

A autoridade resolve spatial-1 antes de verificar presença. npc.js cruza a projeção pública com o bestiário privado pelo ID, resolve os fatos antes das referências e trabalha sobre uma projeção descartável. A assinatura cobre falas, fatos públicos de Pessoa, relações propostas e participantes. O servidor recupera o vínculo privado do turno preparado ao salvar. Só o commit do JSON torna a introdução efetiva. Reabrir e Desfazer usam o mesmo log. Não existe cadastro paralelo.

mundo.js só infere pessoas de falas para históricos anteriores a npcCycle. Uma visita movimenta acompanhantes por ID. Links de fala e relações usam a identidade resolvida. Ataques e limites do participante consultam a ficha da pessoa ou o vínculo de bestiário pela identidade da peça. No tabuleiro manual sem ID, nomes legados ainda precisam ser inequívocos.

### QA.1c — Separação de recursos no fluxo existente

`recursos.js` concentra compatibilidade de campos, especialização do schema de gameplay, cálculo monetário e verificação da ficha resultante. `narrador.js` prepara o contrato com o sistema persistido, resolve a proposta no mesmo turno e inclui `authority.resourcePlan` na assinatura de `autoridade.js`. A presença do destinatário usa o atlas público e o critério de QA.1b. A decisão espacial continua em spatial-1.

O navegador projeta o plano recebido em `jogo.js`. A gravação em `/dados` verifica versão, assinatura, estado anterior, saldo, ficha e item contra o plano do servidor. O recibo de moedas gravado vem da decisão assinada. A mesma validação de turno atende ao dano narrado. `recompensas.js` reutiliza o cálculo de saldo nas entregas de missão. Um único arquivo temporário seguido de substituição grava a transição completa. Desfazer usa o snapshot anterior.

`publico.js` filtra ficha, tabuleiro e histórico conforme o sistema e recompõe extensões privadas e campos incompatíveis legados no servidor. A validação de gravação usa a mesma projeção. O histórico textual livre e a memória antiga não são reescritos. Uma informação residual no texto não autoriza uma operação.

### QA.1c.1a — Operações monetárias no contrato existente

`moedas.js` concentra os formatos das propostas monetárias, a leitura do acordo recente e o cálculo de saldo compartilhado com `recompensas.js`. `recursos.js` continua como ponto de entrada para o contrato de cada sistema. `narrador.js` passa a seleção já verificada, a origem e o histórico público em memória, sem segunda geração ou nova janela de contexto no prompt.

O plano assinado mantém a chave histórica `authority.resourcePlan.payment`. A operação agora inclui `direction`, `kind`, contraparte, quantia e os saldos calculados. O cliente já aplica `after` e apresenta `summary`. A gravação continua validando a ficha contra a decisão assinada. A projeção pública oculta valores monetários indevidos em recursos mecânicos e seus registros antigos. A recomposição do JSON preserva os dados brutos inalterados. Texto narrativo e memória anteriores não são reescritos.

Limite identificado na QA.1c.1a — o histórico recente não identifica com segurança acordos simultâneos, renegociações, parcelas, entregas distantes da oferta ou um serviço independente prestado ao mesmo contratante de missão. Para esses casos, avaliar um identificador de acordo com partes, direção, preço, condição e recibo no histórico autorizado. Esta etapa não cria cadastro de ofertas nem saldo paralelo.

### QA.1c.1b — Acordos no diário autorizado

`acordos.js` interpreta a proposta estruturada e projeta o último estado por ID a partir de `turn.authority.resourcePlan.agreement`. O servidor gera o ID. Cada transição referencia a revisão anterior e gera a seguinte. A projeção lê também recibos de `/recompensa` por `reward.source`. O diário em ordem inversa já guarda versões, data, intenção e snapshots. Não há tabela mutável adicional nem migração de saves. O custo de leitura é linear no histórico para formar a projeção.

1. `narrador.js` envia os termos relevantes e usa a mesma resposta de `/jogar`. O servidor verifica identidade pública, seleção, ação e transição. Uma missão vinculada produz um fato canônico validado por `missoes.allowed`. As demais seguem `missoes.prepare`. Ofertas privadas ficam fora do contexto de compromissos.
2. `autoridade.resolve` mantém spatial-1 e atribui o ID definitivo da missão. `recursos.prepare` anexa o acordo ao plano e `moedas.authorize` verifica a operação e calcula o saldo. O HMAC existente protege plano, diálogo, sugestões e fatos. A mesma intenção não pode criar um segundo lançamento.
3. A gravação de `/dados` exige versão compatível, snapshot anterior íntegro e ficha igual ao resultado assinado. O atlas aceita a troca de valor de uma promessa vinculada somente no aceite autorizado. A conclusão por turno exige o recibo correspondente. A projeção do acordo e a ficha retrocedem juntas ao desfazer.
4. `recompensas.apply` mantém os recibos e a validação tradicional de recompensas compostas. Para uma missão vinculada, também verifica titular, liberação, valor vigente e liquidação anterior. O caminho inverso verifica o recibo antes de aceitar `receipt`. A gravação JSON atômica e a versão rejeitam a segunda gravação concorrente.

A novidade cobre propostas monetárias D&D simples, com um ator e um NPC público já identificado. A associação utiliza ID de acordo e ID de missão. Para fatos legados novos, a recuperação por objetivo normalizado idêntico e mesmo proponente exige correspondência única. Títulos parecidos nunca bastam para fundir duas tarefas. A vinculação monetária exige uma recompensa simples em unidades inteiras para missões. Recompensas compostas permanecem no caminho anterior. Parcelas, vários beneficiários, conversão de moedas, alteração de partes, arbitragem de condições complexas e reconciliação de passado estão fora do contrato.

### PLAY.01 — Posição de abertura

O portal marca novas campanhas de Heroes com `opening=borderlands-gate-1`. O servidor confere sistema, diário vazio e cena inicial na criação e impede alteração posterior do marcador. A projeção pública conserva a chave. A configuração versionada em `mundo.js` fornece dois lugares com os IDs usuais do atlas. O portão é a primeira visita e tem a fortaleza como referência territorial. O mapa cobre a fortaleza. O destino Keep on the Borderlands representa o interior.

O atlas aplica a abertura antes de percorrer o diário. Não há turno artificial, segunda posição mutável nem visita a desfazer antes da primeira ação. A chegada usa a assinatura e a persistência existentes. Retirar a entrada do diário restaura a rota e a ficha anteriores. Um save sem o marcador segue a projeção legada, mesmo que a cena se chame Keep on the Borderlands. Preserve o significado da chave ao versionar novas aberturas.

## PLAY.02 — Posição local e exploração

A Mesa 2.30.0 reutiliza Lugar, entityId, placeId, o diário assinado e a projeção de mundo.js. movimento.js resolve a circulação sem destino em uma posição ao ar livre por território. A aproximação usa uma posição diante de um lugar conhecido da mesma área. Os IDs são derivados do tipo e do ID de referência, sem depender do nome. A referência da zona local é o território. A referência da entrada é o estabelecimento. publico.js projeta zone e placeId nos fatos do atlas.

A relação territorial considera o pai visitado quando identificável. Uma fronteira de abertura continua do lado de fora mesmo após visitar o interior. Sem referência territorial segura, a circulação permanece vinculada à origem. Passos dentro da cena e novas voltas no mesmo ambiente dispensam registros de visita adicionais. Uma mudança de posição usa a chegada canônica existente, preservando a viagem pendente durante uma aproximação ou passeio.

O atlas recompõe o percurso e os acompanhantes a partir dos turnos. A ficha, a interface e o próximo contexto usam a posição autorizada. Desfazer remove a transição com os demais efeitos do turno. Saves existentes continuam legíveis, sem migração ou reconstrução automática de saídas antigas.
