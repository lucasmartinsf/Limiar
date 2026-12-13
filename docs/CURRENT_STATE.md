# Estado
Mesa 2.30.0 e Narrador 2.24.0. A interface recebe a projeção pública da campanha. A memória do narrador e a CD secreta ficam no servidor. Os NPCs podem combinar movimento, bônus autorizado e ataque básico. Uma proposta inválida pausa o encontro para retomada pelo botão Resolver turno do NPC. Campanhas locais Limiar e D&D 2024, criação, evolução, testes, tabuleiro manual e combate por iniciativa com chat (grid ou descritivo), atlas e métricas. Versões e testes agrega uso dos turnos salvos com telemetria. Consultas canceladas, desfeitas ou com erro ficam fora.

A mesa resolve o dano manual e narrado da ficha, grava o recibo junto do turno e permite Desfazer. Saldos absolutos de HP sugeridos em turnos legados seguem para revisão. Consulte a seção P0.2 em [Autoridade do estado](AUTORIDADE.md).
O botão Ataque básico e as propostas estruturadas pelo chat usam o mesmo comando do servidor. O recibo no chat informa acerto, erro ou crítico e o dano aplicado.

O servidor controla a iniciativa, a rodada, o participante ativo e o consumo de recursos em grid e descritivo. O jogador confirma o fim de encontro proposto pelo narrador.

Testes solicitados, rolados e resolvidos compartilham um checkId. Uma falha do narrador deixa a rolagem disponível para retomar a resolução. CDs secretas estruturadas ficam no save do servidor.

A mesa sorteia e grava rolagens livres, testes da ficha, testes narrados e iniciativa. Reabrir um teste confirmado recupera as faces e o total pelo checkId.

d4, d6, d8, d10 e d20 têm modelos próprios. Clicar em qualquer dado ou pressionar Enter ou Espaço com foco nele confirma a rolagem inteira. Outros tamanhos mantêm o modelo genérico.
Dependências externas ao Git incluem biblioteca/data, mapas, documentos narrativos, campanhas e login Codex. IA local é auxiliar de desenvolvimento. Veja ROADMAP.md para limitações.

Chat e voz omitem Sistema sem apagar o histórico. Ações e falas do protagonista ficam à direita. Rolagens continuam visíveis.

AI Lab local iniciado com `node ai/lab-local.js`, com OpenRouter opcional, diagnóstico local e exportação manual. Veja AI.md.

Na Alpha, o narrador usa uma tentativa por ação. A mesa mede envios ao provedor e pausa o encadeamento ao atingir o limite de NPC ou de sequência. A configuração local está em AI.md.

P1.1a unifica a leitura dos itens da ficha para a mochila, o atlas e o narrador compacto. Equipamentos continuam referenciados por nome.

Novos encontros têm encounterId. Pessoas e missões do atlas podem compartilhar um nome e ser editadas individualmente.

P1.2a valida as missões novas no servidor. O cartão registra a decisão pelo ID e o encerramento exige confirmação da consequência.

A confirmação de recompensa grava ficha, origem e recibo juntos. O atlas permite confirmar cumprimento; o cartão de turno permite confirmar XP de encontro, exploração e marcos propostos.

## Narrador por campanha

Na aba de narração, o botão Narrador permite escolher provedor, modelo e esforço por campanha. Cada nova resposta exibe o modelo usado. O catálogo OpenRouter é consultado sob demanda.

## P1.3a.1 — Validação de deslocamentos

Em uma cópia de teste, peça ao guia que indique o caminho até um estabelecimento. Confira que a posição permanece e não há confirmação de partida. Selecione a sugestão de seguir pela rua até o destino. Quando a chegada for possível, confira a ficha, o atlas e o diário após uma única ação. Se a viagem continuar, faça uma pergunta e prossiga. Reabra e desfaça a chegada. Uma passagem bloqueada deve impedir a chegada, sem botão de confirmação para ultrapassá-la.

## P1.3a — Playtest do movimento semântico

Reinicie a Mesa e use uma cópia de teste em posição coerente. Pergunte por um estabelecimento, inicie a viagem pela indicação e converse durante o trajeto. Continue até o destino. Confira a mesma localização na ficha, no chat e no atlas. Reabra e desfaça a chegada. Teste também cancelar, trocar de destino e tentar atravessar uma passagem interditada. Em caso de dúvida material, confirme somente se a proposta estiver correta ou esclareça o rascunho.

Para repetir offline sem consumo, execute `node --test tests/p13a.test.js tests/qa1a.test.js`. As respostas são simuladas. A rota HTTP, a persistência temporária e a reabertura são reais. O procedimento de diagnóstico está em AI.md.

## QA.1a — Localização

Diálogos, observações, menções e viagens em andamento mantêm a última localização confirmada. A mesa aceita chegada narrada por referência indireta quando a ação identifica o destino e existe uma única visita justificada. A chegada inequívoca a um destino identificado e narrado pelo nome dispensa confirmação extra. Veja [os critérios de validação e diagnóstico](AUTORIDADE.md#qa1a--localização-no-gameplay).

### Repetir o playtest QA.1a.1

Use uma cópia de teste no ponto anterior à indicação do caminho. Pergunte como chegar a uma taverna. Depois que o NPC identificar o nome, envie “Sigo em direção à taverna” e, se ainda estiver no caminho, “Eu continuo pelo caminho indicado até a taverna”. Confira se o título da cena, a ficha e o marcador do atlas mudam juntos na chegada. Observe o interior, reabra a cópia e desfaça primeiro a observação e depois a chegada. A posição anterior deve retornar. O save já divergente não é corrigido retroativamente.

Para reproduzir offline com MockProvider, execute node --test tests/qa1a.test.js. O teste cria e remove suas próprias campanhas.

## P1.3a.2 — Ida e retorno sem confirmação redundante

Mesa 2.26.2 mantém Narrador 2.20.1 e spatial-1. Na 2.26.1, as duas reproduções pediam uma confirmação por ação com unclear-action. A regressão mede os diálogos, o payload de /jogar, os IDs e a posição reaberta. Execute `node --test tests/qa1a.test.js tests/p13a.test.js` com MockProvider e armazenamento temporário.

No navegador, use uma campanha sintética. Peça orientações para um lugar com nome próprio. Selecione a sugestão que combina atravessar uma passagem e seguir até o destino abreviado. Peça o caminho de volta e envie “Saio e retorno pelo caminho por onde vim.” Verifique as duas chegadas sem diálogo extra, reabra e desfaça. Repita com dois locais que compartilham o mesmo nome abreviado e confira o pedido de esclarecimento.

## QA.1b — Playtest de NPCs

Mesa 2.27.0 e Narrador 2.21.0 mantêm spatial-1. A versão anterior exigia ficha do bestiário inclusive antes de aceitar uma fala D&D. Os logs antigos não permitem atribuir cada tentativa frustrada a uma resposta específica. Testes com MockProvider reproduzem a exigência para um NPC recém-introduzido e outro já conhecido.

Execute `node --test tests/qa1b.test.js` e `node --test tests/qa1a.test.js tests/p13a.test.js`. A suíte completa usa `node --test tests/*.test.js`. Na mesa D&D temporária, a Tecelã respondeu, a página foi recarregada e uma sugestão continuou a conversa com o mesmo ID. As duas gravações preservaram Ponte Cinza. O vínculo da fala abriu o registro no atlas.

Para validar com narrador real, use uma cópia de teste. Converse com um comerciante novo, pergunte por alguém de outra cidade e confira as presenças no atlas. Reabra, retome por sugestão e confira se há um único registro do comerciante. Desfaça os turnos. Em teste separado, solicite preparação com ficha compatível antes de iniciar um encontro. Verifique o ID da peça e se a preparação isolada não inicia combate.

Backlog de direção narrativa e simulação do mundo — onisciência, memória individual, interlocutor ativo e qualidade dos diálogos. A separação de recursos entre sistemas permanece fora desta etapa.

## QA.1c — Isolamento de recursos

Mesa 2.28.0 e Narrador 2.22.0. Na versão anterior, a atualização absoluta de dinheiro era ignorada em turnos protegidos, enquanto o cliente aplicava `reserve` em D&D. A proteção do servidor e a projeção não impediam essa combinação. Em campanha temporária com 18 GP na ficha, os casos anteriores à correção gravaram 23 GP como Aether e depois reproduziram separadamente o débito indevido de 23 para 22 GP. A resposta bruta de cada turno real não está disponível.

Na nova versão, o valor legado permanece no JSON privado e não participa da conta. A ficha ativa fornece o saldo. A suíte `node --test tests/*.test.js` passou com 136 testes, incluindo nove em `tests/qa1c.test.js`. As suítes `tests/qa1a.test.js`, `tests/p13a.test.js` e `tests/qa1b.test.js` somam 45 testes. Verificação no navegador com MockProvider e campanha temporária, sem chamadas pagas.

1. Em uma cópia D&D, confira a ficha com 18 GP e um vendedor presente chamado Rui. Envie “Pago 1 GP a Rui pela cerveja.”. Confira o recibo de 18 para 17 GP sem confirmação adicional e recarregue a ficha.
2. Confirme uma missão pendente que prometa 5 GP e um Selo. Confira 22 GP e o item. Desfaça duas vezes e confira 17 e 18 GP, respectivamente.
3. Tente gastar mais que o saldo. Confira que a ação fica no rascunho e a ficha não muda. Em uma cópia do Limiar, confira uma técnica que altere Aether e Strain.
4. Repita com narrador real apenas quando quiser iniciar o playtest. Confirmações espaciais residuais e qualidade narrativa continuam no backlog.

## QA.1c.1a — Validação monetária

Mesa 2.28.1 e Narrador 2.22.1 preservam spatial-1, QA.1b e a geração única. A versão anterior tratava `payment` exclusivamente como débito, ignorava o diálogo na autorização e aceitava quantias em recursos de classe. A marca de seleção era escrita depois dessa validação. Os registros reais correlacionados confirmam seis rejeições de pagamento com gateway OK e um lançamento indevido de classe. A cópia do histórico exibe preços conflitantes de 5 e 6 GP para o trabalho. Não houve reconciliação automática.

Na versão anterior falharam os nove primeiros casos novos. Após a correção passaram 155 testes, incluindo 19 novos. Execute `node --test tests/qa1c.test.js` e `node --test tests/*.test.js`. As fixtures de `tests/fixtures/qa1c1a.js` isolam a oferta, a entrega condicionada, a fala de NPC, o conflito de preço e a sugestão do turno anterior.

No navegador com MockProvider, a seleção da marcação debitou 1 GP de 18. Em outra campanha, a seleção de recebimento com preço único de 6 GP elevou 18 para 24. Ambas as fichas mantiveram o saldo após recarregar. Desfazer restaurou 18. Uma geração por cenário. A validação com narrador real ainda está pendente.

Para repetir em cópia de teste, combine um serviço de 1 GP com NPC presente e aceite por sugestão. Em outra interação, estabeleça o valor de um trabalho, termine-o e aguarde o pagador confirmar a disponibilidade. Aceite sem repetir o preço, confira o recibo e a ficha, recarregue e desfaça. Repita com valores conflitantes e confirme preservação do rascunho e do saldo. O acordo persistente fica para avaliação em QA.1c.1b.

## QA.1c.1b — Mesa 2.29.0 e Narrador 2.23.0

No histórico consultado em modo de leitura, seis propostas privadas do trabalho de fundição usavam quatro títulos sem ID. Não havia missão pública correspondente no atlas. A verificação antiga de comunicação não reconhecia a formulação do pedido e a proposta saía da lista pública antes de receber identidade. A combinação de um preço por extenso com outro numérico na fala era contraditória. O registro não prova que houve crédito duplicado nem explica a decisão interna do modelo.

Em campanhas sintéticas, antes da correção, a oferta comunicada foi retida, a contradição recebeu HTTP 200 e o recebimento após quatro interações foi rejeitado por falta de termos. Três testes adicionais do contrato novo falharam por incompatibilidade de schema. Os seis passaram depois da implementação. A suíte chegou a 181 testes, com 26 da etapa. As 30 regressões espaciais também passaram isoladamente com `node --test tests/p13a.test.js tests/qa1a.test.js`. Execute `node --test tests/qa1c1b.test.js` e `node --test tests/*.test.js`. As fixtures usam MockProvider, a rota HTTP real e arquivos temporários.

Validação no navegador com NPC e campanha sintéticos, usando a sugestão de aceite e quatro interações antes da recarga. A oferta de 5 GP passou a 6 GP, a missão ficou pendente até receber e a ficha foi de 18 a 24 GP. Repetir a cobrança retornou 422 e preservou o texto. Desfazer restaurou 18 GP e a missão pendente. Um serviço separado negociado de 2 para 1 GP deixou 17 GP após recarga, com entrega pendente. Sem confirmações adicionais nas ações válidas. O roteiro foi exercitado tanto pelo chat quanto pelo botão Receber combinado. Na segunda execução, recarregar durante uma das interações intermediárias também permitiu reenviar o rascunho. Os dois pedidos de geração desse turno usaram a mesma resposta simulada e resultaram em uma única gravação.

Para o playtest com narrador real, use outra campanha de teste. Peça trabalho a um NPC já apresentado, negocie o preço e confira o cartão antes e depois de aceitar. Faça quatro ações neutras, reabra e cumpra a tarefa. Diga “Recebo o combinado” e confira o saldo e o encerramento. Tente receber novamente e desfaça a liquidação. Negocie também um serviço com adiantamento. Se o narrador apresentar outra oferta ou recusar, confira se a mesa preserva o valor anterior e não simula pagamento.

A validação com um narrador real continua pendente. A detecção de contradições em texto é parcial. Acordos novos exigem contraparte pública identificada e presente. Ambiguidade, transição inválida e conflito de termos interrompem o turno com recuperação pelo rascunho. Não houve reconciliação de campanhas nem avanço para QA.1d.

## PLAY.01 — Entrada da fortaleza

Na Mesa 2.29.1 e no Narrador 2.23.1, novas campanhas de Heroes começam no Portão exterior da fortaleza. O atlas considera o interior conhecido até uma chegada autorizada. Campanhas antigas continuam na posição salva. O contrato continua spatial-1.

Na base 2.29.0, a criação pelo portal seguida de entrada liberada resultou em HTTP 422 (same-origin). O recibo do marco inicial também rebaixou uma sugestão válida para revalidated. A jornada adicional com uma despedida antes da chegada reproduziu absent-npc mesmo com o guarda na origem. As três regressões passaram após os ajustes.

Execute `node --test tests/play01.test.js` para as sete regressões e `node --test tests/*.test.js` para a suíte (188 aprovados). As respostas são reconstruções sintéticas. Os diagnósticos de Mirmir não preservaram as respostas integrais rejeitadas. Os testes HTTP simulam os campos do formulário e usam os handlers da Mesa. No navegador, duas campanhas temporárias passaram pelo formulário completo, diálogo, registro do marco, solicitação de entrada, travessia por sugestão, reabertura, observação no pátio e Desfazer. MockProvider gerou cinco respostas por campanha. A segunda jornada incluiu despedida antes da passagem.

Para validar com narrador real, crie uma campanha nova, confira o exterior em Ficha e Mundo, converse com os guardas e peça passagem. Após a liberação, escolha entrar. Verifique o interior na ficha e no atlas, reabra e desfaça a entrada. Se houver impedimento, confira que o personagem continua do lado de fora. A validação com narrador real está pendente.

## PLAY.02 — Continuidade espacial e exploração espontânea

A aprovação da PLAY.01 com Luna foi informada pelo jogador. Na PLAY.02, a saída coletiva da taverna registrada em 12/12/2026 às 23h55 persistiu como stay embora o texto, a memória e o evento descrevessem uma caminhada. Faltavam uma posição local sem destino e uma verificação dessa contradição. Também foi possível reproduzir rejeição de descoberta redundante compatível, deslocamento do índice de chegada após filtrar uma linha e transporte indevido de um NPC declarado presente. As respostas dos testes são reconstruções sintéticas. A perda de índice não explica necessariamente todos os casos reais de arrival-line.

Mesa 2.30.0 e Narrador 2.24.0 usam local e approach em spatial-1. O mapa distingue o ambiente ao ar livre, a entrada e o estabelecimento. O personagem pode circular sem eleger um destino e conhecer uma oficina sem entrar. A posição local é compartilhada por área, sem geografia detalhada. As verificações textuais são complementares e não detectam toda paráfrase. Ações incertas podem exigir esclarecimento.

Execute `node --test tests/play01.test.js tests/play02.test.js` para as jornadas HTTP e `node --test tests/*.test.js` para a suíte. Passaram 200 testes, incluindo 12 da PLAY.02. No navegador, uma única campanha temporária passou pelo formulário completo e por 16 gerações de MockProvider, uma por turno, sem confirmação espacial. A jornada incluiu o portão, o passeio, a descoberta e a entrada na estalagem, a saída com uma acompanhante, a aproximação da oficina, a despedida e o retorno. A origem de cada geração coincidiu com a ficha. Após reabrir, quatro usos de Desfazer e uma recarga restauraram a companhia na rua e a oficina apenas conhecida.

Para validar com Luna, reinicie a Mesa e crie uma campanha de teste. Atravesse o portão após obter passagem. Explore sem destino, observe uma fachada, entre e convide alguém para passear. Se aceitar, saia com esse NPC, procure outro local e pare à porta. Confira a ficha, o mapa e quem está presente. Despeça-se, retorne, reabra e desfaça. A aprovação em gameplay real desta etapa continua pendente.
