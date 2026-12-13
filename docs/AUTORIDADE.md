# Autoridade do estado — primeira etapa

## Fluxo de campanha

Antes desta etapa, /jogar validava turno.json, conciliava memória e fichas de NPC e devolvia o objeto ao navegador. jogo.js aplicava mudanças na ficha, painel.js resolvia o combate e mundo.js reconstruía o atlas a partir do log. O POST /dados verificava a versão do save. A cena do turno, o campo scene da ficha e um fato Lugar Visitado podiam indicar três locais diferentes.

A localização agora começa pelo lugar visitado do atlas. Para saves antigos sem esse registro, a mesa procura a última decisão de localização, a cena do último turno em jogo e a ficha ativa. Sem nenhuma dessas informações, preserva a string vazia até uma chegada fundamentada. A inicialização dispensa migração dos arquivos.

## P1.3a.1 — Autorização da tentativa

O contrato permanece spatial-1. Pedir orientação ou anunciar um plano futuro descarta uma proposta acessória intend, conserva a informação recebida e mantém a viagem anterior. Uma chegada incompatível continua sujeita a rejeição. O jogador pode indicar uma rota e o destino na mesma ação. A Mesa confronta o alvo com IDs, nomes, aliases e indicações públicas. Com destino inequívoco e chegada válida, basta um turno. Um comando livre sem vínculo seguro pode exigir revisão. Um impedimento registrado na viagem continua valendo até resolução bem-sucedida do teste correspondente, cancelamento ou redirecionamento legítimo. Uma confirmação não libera a passagem.

## P1.3a — Contrato espacial spatial-1

A versão 2.20.0 do Narrador interpreta deslocamento na mesma chamada que produz as falas. Antes, a Mesa precisava reconhecer uma chegada nas frases e conciliar uma visita em world. Agora, movement contém uma proposta. Em provedores estritos, o campo aceita null para interação sem deslocamento. A validação de entrada também lê respostas antigas que omitem movement ou incluem scene.

| type | Decisão possível |
| --- | --- |
| stay ou null | Manter lugar e viagem durante conversa ou observação |
| intend | Guardar a intenção de viagem |
| travel | Registrar o percurso em andamento |
| redirect | Trocar o destino de uma viagem existente |
| cancel | Encerrar a viagem sem mudar de lugar |
| arrive | Concluir o percurso e registrar a visita |

Exemplo para uma chegada na primeira linha narrativa a um destino já identificado na viagem

```json
{"movement":{"type":"arrive","destinationId":"","name":"","discover":false,"blocked":false,"reason":"A trilha termina e o grupo passou pelo portão.","arrivalLine":0}}
```

Use destinationId do catálogo público. Sem ID, um nome ou alias precisa identificar um único lugar. Ambos vazios reutilizam o destino persistido. Para uma descoberta, discover precisa ser verdadeiro, o nome precisa ser novo e a proposta precisa de fundamento. O servidor atribui um UUID e cria o fato Conhecido ou Visitado. Uma indicação durante a conversa pode usar world Lugar Conhecido. A Mesa consulta os últimos oito turnos públicos da ficha, os aliases e o vínculo privado da viagem. Uma mera menção não cria uma visita.

A Mesa verifica a ação do jogador e exige autorização independente. Destino identificável em comando direto ou continuação reconhecida da viagem permite aplicação automática. Uma instrução livre sem confirmação independente pode abrir revisão explícita antes de gravar. Perguntas, observação reconhecida, troca implícita de destino, homônimos não resolvidos e contradições materiais reconhecidas interrompem a ação com 422 e preservam o rascunho. Esclareça o nome, o caminho ou o impedimento antes de reenviar. Uma decisão de NPC não autoriza deslocar o jogador.

O índice arrivalLine deve apontar para uma linha do Narrador. A prosa pode descrever a chegada indiretamente. A Mesa ainda verifica sinais textuais de contradição, impedimentos estruturados, estados de acesso conhecidos no atlas e testes pendentes ou fracassados. O texto livre não permite detectar toda contradição nem calcular rotas geográficas.

O destino pendente fica no campo privado _travel, junto ao _travelTarget compatível com saves anteriores. A decisão pública assinada informa contract, movement, locationId, destino e eventual revisão. A mesma gravação versionada publica ficha, cena, diário, viagem e visita. Desfazer recupera o estado anterior pelo diário. Os arquivos existentes não são migrados ou corrigidos retroativamente.

## QA.1a — Localização no gameplay legado

A Mesa 2.25.0 usa o atlas público para localizar o personagem. Um save legado pode ter a cena “Vila Alta — Portão Norte” na ficha e “Portão Norte” como visita mais recente. A mesa usa o segundo nome como título da cena e conserva a ficha legada até uma chegada aprovada. Uma gravação normal dispensa migração. Quando há identificador, o atlas acompanha a visita por entityId, inclusive na rota e no indicador de posição. Um nome compartilhado exige referência inequívoca. Sem ID próprio, o local usa a referência histórica derivada do nome.

O Narrador 2.19.0 recebe a origem e deixa a mesa preencher scene. Os perfis completo e compacto aceitam também respostas antigas com scene textual. O campo changes.scene é retirado antes da aplicação. Os demais campos continuam sujeitos à validação estrutural. A decisão assinada em turn.authority, versão 2, registra origin, destination, locationId, proposed, discarded e movement.

| movement | Evidência | Efeito |
| --- | --- | --- |
| stay | Diálogo, observação ou ausência de deslocamento | Mantém o local |
| mention | Referência a outro lugar conhecido | Mantém o local |
| intended | Jogador indica o destino | Mantém o local |
| travelling | Há intenção e a prosa descreve o percurso | Mantém o último local confirmado |
| arrived | Destino autorizado, visita única justificada e chegada narrada | Grava diretamente se inequívoca ou solicita revisão |

Uma chegada como “Você finalmente chega ao destino” pode usar o alvo inequívoco da ação do jogador. A mesa guarda a referência textual normalizada do trajeto no campo privado _travelTarget. Uma continuação explícita da viagem ou a resolução do teste pendente pode reutilizá-la para a mesma ficha e origem. Um NPC pode falar sobre o destino sem deslocar o jogador. A indicação de chegada precisa vir da narração. Uma prosa ambígua de saída ainda pode exigir revisão de permanência.

Rótulos divergentes, escritas paralelas na ficha e visitas acessórias sem chegada reconhecida são descartados e registrados. Uma chegada sem intenção compatível, com destino conflitante, visita ausente, homônimo ambíguo, justificativa insuficiente ou teste pendente recebe HTTP 422. O jogador mantém o rascunho. O arquivo local data/gameplay/locations.jsonl registra horário, intentId, versão do prompt e código do motivo. O intentId permite correlacionar a rejeição com attempts.jsonl sem copiar ações, memória, credenciais ou falas.

A assinatura vincula a decisão, os fatos espaciais e as falas à versão do save. A validação de /dados também protege o histórico de lugares contra alterações paralelas. As edições manuais continuam como registros próprios. Desfazer recupera a ficha anterior e o atlas é reconstruído pelo diário. Reiniciar o servidor invalida propostas ainda sem gravação.

A análise usa expressões em português, nomes e aliases conhecidos. Formulações livres, metáforas e trajetos compostos podem exigir reformulação ou revisão. A mesa não calcula distância geográfica, rotas possíveis ou tempo de viagem. O teste offline `node --test tests/qa1a.test.js` usa HTTP, arquivos temporários e MockProvider para os dois sistemas.

### QA.1a.1 — Continuidade e chegada

A Mesa 2.25.1 considera os oito turnos públicos recentes da ficha e os nomes e aliases do atlas. Expressões como “Corvo Azul, a taverna” e “a taverna se chama Corvo Azul” associam uma descrição a um estabelecimento. A visita atual não serve como fonte dessa associação. O alvo normalizado e os nomes associados ficam em _travelTarget e _travelNames, privados. Uma conversa intermediária preserva a viagem sem autorizar chegada. Cancelar, mudar de alvo ou chegar encerra o vínculo anterior.

“Você segue a estrada e finalmente chega ao Corvo Azul” conta como chegada. A indicação inequívoca, a ação de viagem, a narração direta pelo nome e uma única visita justificada permitem gravar sem confirmação adicional. Referências abreviadas ou destinos novos sem contexto podem exigir confirmação. Uma chegada incompatível ou uma visita que afirma uma chegada sem sustentação na prosa gera 422 e conserva o rascunho. Informe o nome completo para esclarecer o destino. A interpretação cobre padrões em português e pode exigir reformulação.

O arquivo data/gameplay/locations.jsonl identifica rejeições por outcome rejected e descartes por outcome discarded. O registro descreve a validação da proposta, não comprova gravação da campanha.

## P0.2 · Aplicação de dano

Antes, o diálogo manual calculava a absorção no navegador e o turno podia sobrescrever o HP com o saldo proposto pelo narrador. Nos dois fluxos atuais a ficha só muda depois de uma resposta bem-sucedida de `POST /dano?c=<campanha>`. A requisição leva a versão esperada em `X-Version`. Exemplo de intenção manual para a primeira ficha de uma campanha legada:

```json
{"command":{"id":"633d7a50-eb93-4148-9fc7-31da9a18ca11","target":"actor:0","amount":7,"source":"manual"}}
```

Em fichas com `entityId`, o alvo é esse ID. O servidor recusa referências ausentes ou ambíguas. No D&D a quantidade é o dano inteiro já determinado após resistências. A absorção é o menor valor entre dano e PV temporários. O restante reduz os PV até o mínimo de zero. Uma ficha com 9 PV e 4 temporários que recebe 7 de dano fica com 6 PV e 0 temporários. Um campo de temporários ausente equivale a zero durante o cálculo. Desfazer recupera inclusive a ausência do campo. No Limiar a operação expressa uma perda já estabelecida em pontos percentuais de HP, com a precisão de uma casa decimal da ficha. Uma leitura desconhecida impede o cálculo.

**Turno narrado.** O schema de gameplay admite uma entrada `changes` com `field: "damage"`, quantidade em `value`, região vazia e grau zero. O servidor atribui o UUID, calcula a prévia e assina a decisão com a campanha, a ficha, a versão e as falas. O jogador pode comparar a narração com o resultado e descartar o turno inteiro. No commit, o servidor verifica a assinatura e recalcula sobre o save atual. Dados de outros domínios já conciliados pela interface acompanham o mesmo commit. A ficha anterior, o turno, o tabuleiro quando alterado e o recibo ficam em uma única entrada do diário. O chat exibe o resultado gravado. O AI Lab conserva o schema original.

Um saldo absoluto em `changes.hp` permanece disponível para revisão explícita. Marcar esse campo substitui o saldo como correção manual da ficha. Misturar saldo final ou atualização de temporários com uma proposta de dano, solicitar dano junto de um teste pendente ou propor dois danos no mesmo turno invalida o turno inteiro. Em turnos com proposta, referências mecânicas a PV e quantidades de dano nas falas são recusadas. A compatibilidade de descrições qualitativas, como a gravidade sugerida por um ferimento, também depende da revisão humana. O servidor mantém a proposta pendente quando recebe apenas um saldo legado com prosa compatível. Históricos existentes abrem tal como foram salvos.

**Persistência e reenvio.** Um processo da mesa lê, valida e grava de forma síncrona após receber o corpo HTTP. A substituição do JSON por rename publica estado e recibo juntos. O recibo em `log[].damage` guarda a intenção, o resultado e um hash do conteúdo enviado. Repetir o mesmo pedido devolve a campanha atual e sua versão, inclusive depois de outras jogadas. ID reaproveitado com conteúdo diferente ou operação nova contra versão obsoleta recebe HTTP 409. Entrada inválida recebe 422. Se a conexão cair, a interface pode reenviar exatamente o mesmo pedido por confirmação, sem consultar o narrador de novo.

**Desfazer.** `POST /dano/desfazer` recebe o ID e a versão da campanha. Só o último registro pode ser desfeito. A mesa restaura a ficha e o tabuleiro anterior, remove o recibo e o turno associado e guarda o ID em `_undoneDamage` no mesmo arquivo. Esse registro técnico impede que uma entrega atrasada ressuscite o dano. O servidor o preserva em gravações subsequentes e o omite na resposta pública de `/dados`. Backups devem copiar o JSON da campanha em disco. Edições explícitas da ficha continuam disponíveis e aparecem como correções no diário.

**Reuso.** Para um próximo domínio, reaproveite a versão do save, a gravação atômica e o replay HTTP da P0.1. Defina primeiro a intenção mínima e o estado que o servidor deve ler. Escreva a função de cálculo e um teste que compare o fluxo manual com o narrado. Registre o resultado e os dados para desfazer na mesma gravação. O padrão atual pressupõe um único processo escrevendo cada campanha. Edição concorrente do arquivo por processos externos exige outra estratégia de coordenação.

Para repetir o fluxo offline, execute `node --test tests/p01.test.js tests/p02.test.js`. As mesas, a biblioteca de regras e o transporte HTTP dos testes são locais, e as campanhas ficam no diretório temporário. A geração usa MockProvider.

## P0.3a · Rolagens e modificadores

O navegador envia uma intenção a `POST /rolar` com a campanha, a versão e um ID. Para um teste pendente envia apenas o ID do teste e a ficha. A mesa busca tipo, chave, modo e CD no turno salvo, calcula o bônus e sorteia com o gerador criptográfico do Node. Vantagem escolhe o maior de dois d20 e desvantagem escolhe o menor, antes do bônus. Uma gravação publica faces, total e histórico. Reenviar uma intenção já registrada recupera o resultado. Ao resolver o turno, o narrador recebe a mensagem do registro persistido. Desfazer a rolagem permite confirmar o teste novamente.

A origem do bônus fica em `roll.source`. D&D usa `ficha` para atributos, perícias reconhecidas, salvaguardas e iniciativa. A ficha também oferece ataque mágico pelo atributo de conjuração. Testes narrados do Limiar e testes D&D sem regra reconhecida, como ataque genérico ou chave desconhecida, usam `proposta-ia` e exibem essa origem no histórico. Rolagens livres usam o bônus manual da fórmula. Na iniciativa coletiva cada participante tem seu próprio registro; quem não tem ficha D&D vinculada pelo nome conserva o modificador zero. A escolha narrativa do teste, CD e modo continua no contrato existente.

Os campos novos são gravados nas próximas operações. Resultados legados continuam recuperáveis por checkId e conservam os dados originais. A regressão offline usa `node --test tests/p01.test.js tests/p03a.test.js`.

## P0.3b · Ciclo do teste

1. **Solicitado.** Ao aceitar o turno, a mesa grava o pedido e seu identificador. Tipo, chave, motivo, modo e critério acompanham o pedido. O contrato de gameplay aceita CD fixa, secreta, teste oposto e critério desconhecido. Pedidos antigos com CD pública continuam legíveis.
2. **Rolado.** O recibo de /rolar registra faces, modificador, origem, total e adjudicação. Para testes D&D de atributo, perícia e salvaguarda com CD fixa ou secreta, total igual ou superior à CD é sucesso. Ataques, iniciativa, testes opostos, CD desconhecida e testes do Limiar conservam resultado indeterminado neste domínio.
3. **Resolvido.** /jogar recupera a decisão pelo checkId e fornece o resultado ao narrador. A resposta deve confirmar o veredito autorizado. Uma resposta inválida, uma nova solicitação de dado ou uma contradição mecânica explícita descarta a tentativa. O turno definitivo leva a referência resolved e a decisão assinada. A validação ocorre tanto em /dados quanto no caminho de dano. O estado só avança quando o turno e sua consequência são gravados juntos.

A CD secreta numérica entra no campo privado _checkDC do JSON da campanha no primeiro commit. A resposta HTTP traz dc nula e identifica o critério como secreto. Ao resolver, o modelo recebe total e classificação. Faça backup do JSON em disco. Uma proposta ainda não salva precisa ser gerada novamente se a mesa reiniciar. Testes já salvos sobrevivem à reinicialização. Memorandos e campanhas legados permanecem como foram gravados; valores ocultos ausentes nunca são inferidos da prosa.

Desfazer a resolução recupera o recibo original. Desfazer a rolagem devolve o pedido ao estado solicitado. Desfazer o pedido remove também sua CD privada. Reenviar a rolagem enquanto o recibo existir devolve o estado atual. Histórico com resultado legado sem adjudicação usa o total persistido, se disponível. A validação do veredito é determinística; a checagem de contradições na prosa cobre expressões explícitas e não interpreta toda a semântica narrativa.

## P0.4a · Controle do turno de combate

A preparação conserva a escolha de modo, elenco e mapa. A mesa valida a ficha do jogador, a unicidade dos nomes, as casas livres e o estado inicial. A iniciativa de P0.3 ordena o elenco uma vez e abre a primeira rodada. Saves com encontro em andamento retomam a posição gravada, sem sortear outra iniciativa.

Em /jogar, a mesa verifica o participante antes da geração. Vincula a proposta de combate à campanha, versão, rodada e participante por assinatura. Ao salvar, a mesa calcula a transição sobre o tabuleiro em disco. Uma divergência rejeita o turno inteiro, inclusive quando há dano. Um pedido de teste suspende o gasto até a resolução. O turno do jogador termina por comando explícito. O NPC avança após uma proposta completa. Completar o último turno incrementa a rodada e libera os recursos do próximo participante. O fim de encontro proposto na narração exige confirmação.

POST /encontro aceita mover a peça ativa do jogador, encerrar seu turno ou sair do combate. A intenção inclui UUID, ficha, rodada e índice ativo, além de X-Version. Reenvios idênticos recuperam o estado atual. Pedidos concorrentes com versão vencida ou ID divergente são rejeitados. Desfazer restaura a ficha e o tabuleiro anteriores. O JSON privado conserva IDs desfeitos em _undoneEncounter para recusar entregas atrasadas. A saída e a reabertura do aplicativo não adiantam o NPC pendente.

Ação e ação bônus têm um uso cada por turno. O movimento pode ser fracionado. Para uma ficha D&D com deslocamento numérico, a mesa desconta a distância declarada no descritivo e, no grid, pelo menos a separação em casas entre origem e destino. Dash ou Disparada registrado como ação ou ação bônus acrescenta a velocidade ao orçamento daquela vez. O direito de usar essa opção como bônus ainda depende da ficha e da narração. Posições intermediárias, obstáculos, teleporte e terreno especial não têm adjudicação própria nesta etapa. Gastos textuais de um turno legado ficam no histórico; o contador numérico começa com os novos gastos. O Limiar mantém movimento narrativo e o NPC sem velocidade conhecida não recebe uma velocidade presumida.

## P0.4b · Ataque básico

No encontro D&D, escolha **Ataque básico**, a peça alvo e a arma equipada. Para uma peça de bestiário, informe o nome da ação básica da ficha vinculada. No descritivo informe a distância estabelecida em pés. O grid usa a distância entre as casas. O chat também pode propor arma e alvo em combat; a mesa descarta a prosa especulativa da proposta. A confirmação do jogador ou a proposta de NPC entra pelo mesmo POST /encontro. A rolagem mecânica dispensa IA.

O servidor verifica versão, rodada, participante, ação disponível, equipamento, alcance e CA antes do d20. O ataque simples pressupõe visibilidade e ausência de cobertura e de efeitos especiais. Armas de acuidade usam o melhor modificador aplicável. Um 1 natural erra, um 20 natural é crítico e os demais resultados precisam alcançar a CA. No crítico dobram-se os dados de dano. Imunidade zera o dano, resistência divide com arredondamento para baixo e vulnerabilidade dobra. PV temporários absorvem antes dos PV da ficha ou da peça.

A mão principal usa o dano básico da arma. Armas de projétil no slot à distância exigem munição compatível equipada e presente na mochila, inclusive no erro. O alcance longo impõe desvantagem. O grid permite identificar ameaça adjacente; no descritivo apenas a distância declarada ao alvo é conhecida. A peça de bestiário usa a CA simples e começa pelos PV médios da ficha quando ainda não há saldo registrado. A partir do primeiro dano seu saldo fica no token. Uma peça mantida pelo nome conserva o saldo na preparação seguinte.

O recibo attack registra faces, bônus, CA, desfecho, dano por tipo, absorção e munição quando aplicável. O UUID protege o reenvio. Desfazer restaura o tabuleiro e todas as fichas afetadas, inclusive quando o atacante gastou sua última flecha e o alvo perdeu PV. O JSON anterior continua válido.

O escopo cobre ataques físicos simples. Para monstros, o leitor aceita a ação de corpo a corpo com um único pacote de dano físico e fórmula explícita. Ataques com efeitos adicionais, defesas condicionais, alvo a zero PV, equipamento sem perfil conhecido e regras de ataque do Limiar ficam indeterminados nesse comando. Treinamentos ou efeitos descritos apenas em texto livre não são interpretados. O chat mantém o fluxo narrativo para outras ações.

## P0.4c · Turnos autônomos de NPCs

O narrador escolhe a intenção do participante ativo. A mesa permite combinar deslocamento e bônus conhecido com um ataque básico em uma única operação. Se a preparação, o alvo ou a arma forem inválidos, a operação inteira é rejeitada. O recibo registra a economia usada antes da troca de participante. Um NPC também pode gastar parte do turno e continuar depois. Até duas etapas parciais produtivas podem ser persistidas antes do encerramento.

A interface encadeia no máximo três operações por participante do encontro, com teto de doze por retomada. Para no jogador, no fim do encontro, em teste pendente ou em falha. Resolver turno do NPC continua do último estado salvo. Em D&D a mesa pode passar a vez de um participante a zero PV ou com condição incapacitante reconhecida. O jogador confirma a passagem da própria vez. Em Limiar a porcentagem de vida não aciona essa regra de D&D.

As ações bônus D&D verificadas nesta etapa são as cobertas pela ficha de ladino ou por Nimble Escape no bestiário. Recursos sem uma regra de consumo autorizada não podem ser debitados pela proposta do NPC. O modelo continua responsável pela coerência de suas falas e escolhas. A cobertura de integração está em tests/p04c.test.js.

## P0.5a · Estado público e privado

A interface recebe ficha, tabuleiro, falas, fatos descobertos e recibos públicos. O arquivo local mantém a memória do narrador, a tabela de CDs secretas, referências ao bestiário e metadados privados. A regra vale também para cópias anteriores de fichas e tabuleiro no diário e para respostas de reenvio. O catálogo de campanhas expõe um resumo. A busca do jogador usa o livro do jogador e os mapas distribuídos usam a variante para jogadores.

Ao gerar um turno, a Mesa guarda temporariamente a parte privada antes de responder. No commit, ela recupera a proposta pela referência assinada e pela versão do save. O navegador pode recarregar uma campanha já gravada sem conhecer essa memória. Um reinício ou a expiração de uma das 512 propostas em espera exige repetir apenas uma geração ainda sem commit. O backup completo continua sendo o JSON em disco. Desfazer remove a memória do turno desfeito e revela novamente a última memória persistida ao narrador.

A separação protege campos e registros identificados como privados. Falas, notas do jogador e fatos marcados como públicos são texto exibível. Um spoiler já escrito nesses campos pode exigir revisão humana. Quem tem acesso ao arquivo da campanha na máquina continua tendo acesso ao conteúdo completo.

## P0.5b · Consumo durante o jogo

A intenção de geração tem UUID e versão da campanha. O reenvio com o mesmo conteúdo pode recuperar a resposta pública, inclusive o comando de ataque original. Uma gravação bem-sucedida encerra a proposta. Uma versão obsoleta ou um UUID reaproveitado com conteúdo diferente resulta em conflito. Depois de uma falha confirmada, o jogador pode iniciar nova tentativa. Desfazer restaura o estado mecânico e conserva o consumo já ocorrido.

O limite de operações do painel é independente do número de invocações ao adapter. Um participante incapacitado pode avançar sem consumir uma chamada. Tentativas com falha e timeout já despachadas contam. Resolver turno do NPC autoriza outro trecho da sequência e renova um limite de turno já esgotado. Cache e contadores valem para o processo local em execução. Os recibos e o registro de consumo ficam em disco.

## Comparação manual no AI Lab

Em **Contrato**, selecione Original, Engine experimental ou Comparar os dois. Cada contrato recebe as mesmas instruções de cenário e sua versão de prompt. O original conserva o schema e o snapshot da linha de base. O experimental retira scene da resposta solicitada e usa as propostas de visita para reconstruir esse campo. A comparação dobra as gerações para cada combinação de modelo, variante e repetição. A prévia financeira inclui todas elas.

O arquivo privado de cada execução guarda a saída original e, quando disponível, o texto bruto do provedor, a saída normalizada, as propostas e os grupos aceito, rejeitado e pendente. A simulação decide apenas localização. O cenário Continuidade estabelece a Ponte Cinza. Nos outros cenários a localização anterior pode ser desconhecida. O uso e a latência vêm do gateway. Custo reportado e tokens de raciocínio ausentes permanecem desconhecidos. A exportação continua omitindo conteúdo privado.

checks.before mede a validade do objeto original no schema solicitado. checks.after mede a validade do turno reconstruído no formato de consumo. Um resultado nulo indica ausência de objeto para aquela verificação. O critério do cenário usa a resposta original. Há verificações textuais pontuais para contradições na Ponte Cinza. A qualidade narrativa e ambiguidades continuam disponíveis para avaliação humana. Abertura de históricos não reprocessa nem preenche medições retroativamente.

## Proposta para as próximas etapas

1. **Contrato de produção.** Comparar o protótipo do Lab antes da adoção em /jogar. Definir eventos tipados por tarefa, incluindo transferência, descoberta e proposta de deslocamento com referência ao destino. Em provedores com schema estrito, usar uniões discriminadas e arrays vazios. O backend preenche campos neutros e adapta ao consumidor legado. Origem, IDs, recursos disponíveis, totais de XP e ordem de iniciativa são candidatos a derivação determinística.
2. **Validação mecânica.** Extrair os validadores existentes da ficha, iniciativa, inventário e missões para funções compartilhadas. Executar comandos por ID sobre a versão esperada da campanha, validar precondições e registrar motivo por evento rejeitado. Aprovar a integração domínio a domínio com testes de duplicidade, concorrência e Desfazer.
3. **Avaliação ampliada.** Acrescentar estados iniciais explícitos aos sete cenários e uma rubrica humana por critério. Comparar pares por modelo, cenário, esforço e versões, medindo aprovação estrutural, mecânica e narrativa, tokens, custo e distribuição de latência. Manter resultados antigos como linha de base independente. A promoção do contrato experimental para gameplay depende desses resultados.

## P1.1a · Leitura do inventário

A quantidade total inclui as cópias equipadas. A mochila subtrai os slots ocupados apenas para exibir a quantidade livre. A leitura aceita texto por linha, vírgulas no D&D e listas de nomes, pares nome/quantidade ou objetos com name e quantity, qty ou count. A projeção não grava o resultado na ficha. O editor e o consumo de munição continuam textuais.

## P1.1b · Identidade

Novos registros de pessoa e missão recebem UUID na proposta ou criação manual. Editar pelo atlas conserva a chave e acrescenta o nome anterior aos aliases. Registros legados conservam a referência histórica. Desfazer reconstrói a visão a partir dos eventos restantes. Propostas narrativas por nome que correspondem a várias entidades exigem esclarecimento.

## P1.2a · Missões

Uma proposta sem oferta ou descoberta reconhecível na cena permanece em privateQuests no turno salvo. A verificação textual é conservadora. O botão envia o ID da missão. Uma resposta livre precisa indicar uma decisão inequívoca; em caso de dúvida o jogador pode confirmar pelo cartão. Uma missão oferecida pode ser aceita, recusada ou adiada. Da aceita, o narrador pode propor consequência pendente ou fracasso. Encerrar a pendência exige registrar o resultado no atlas. Os novos marcos narrativos não aceitam missões automaticamente. O histórico antigo continua legível. Desfazer remove o evento mais recente, inclusive sua parte privada.

## P1.2b · Recompensas e progressão

A proposta narrativa é registrada antes da entrega. A confirmação informa origem, ficha e UUID da operação. Para missões, a confirmação do cumprimento pendente conclui a missão e entrega a promessa na mesma gravação. Exemplos reconhecidos são 2 × Anel, 3 GP ou PO e 10 XP, combináveis por ponto e vírgula. Texto ambíguo, inventário incompatível ou saldo desconhecido interrompem a entrega inteira.

XP exige ficha D&D com progressão por XP e saldo válido. A proposta de XP de combate exige encerramento e ID de encontro. Confirmar exploração contabiliza os locais reconhecidos pelas regras existentes. O fechamento de marco requer abertura anterior. O jogador revisa as propostas e mantém controle da evolução de nível. Campanhas antigas continuam legíveis, sem entrega retroativa automática. Correção manual de ficha continua uma operação privilegiada da mesa local.

## Narrador por campanha

A preferência pública contém somente provider, model e effort. O cliente não escolhe endpoint nem transmite credenciais. Alterar a preferência passa pelo controle de versão normal e preserva os dados privados e os turnos existentes.

## P1.3a.2 — Limites da autorização espacial

A escolha atual autoriza tentar o deslocamento para o destino da ação. Em comandos compostos reconhecidos, a Mesa confere o destino da última instrução de movimento com o atlas público. Uma abreviação exige candidato único e indicação correspondente no turno da oferta. Perguntas, planos, impedimentos, testes pendentes e divergências continuam sujeitos às proteções de spatial-1.

Para refazer o caminho, o ID da visita anterior deve coincidir com o destino proposto. A última chegada do ator nos oito turnos públicos em cena precisa ligar essa origem à posição atual. Um diálogo intermediário não substitui a visita. Sem evidência suficiente, a Mesa conserva a revisão manual. Uma proposta que diverge da visita anterior identificada é rejeitada.

## QA.1b — Pessoas, presença e preparação

- Uma introdução é um fato público de tipo Pessoa. Nome, estado ou descrição precisam sustentar a proposta. O servidor cria o ID. Para apresentar outro homônimo, o narrador usa uma referência local como new:1 no fato e nas referências do turno. Esse identificador é substituído antes da gravação.
- Uma fala isolada não cadastra um personagem. Nomes e aliases públicos toleram diferenças de caixa, espaços e acentuação. Uma divergência de ID ou ambiguidade material interrompe o turno com HTTP 422 e preserva o rascunho. A renomeação continua disponível pelo editor do atlas.
- Mencionado, Conhecido, Descoberto e Ausente não atestam presença. Presente usa o local autorizado. Acompanha segue o grupo. Separado permite conversar se o personagem estiver no mesmo lugar. Para reapresentar alguém de outro local, informe explicitamente sua nova posição. A proposta não desloca o jogador.
- Em D&D, uma proposta explícita em world Pessoa com o mesmo ID e monster correspondente ao catálogo local prepara a ficha. Um vínculo existente válido tem prioridade. Uma ficha desconhecida é descartada quando acessória. Sem base mecânica suficiente, a participação é bloqueada. O bestiário precisa oferecer CA inequívoca e PV médios válidos. Os demais requisitos de uma ação continuam a cargo das regras específicas. A preparação por si só não inicia combate.
- A validação de preparação também ocorre ao salvar o tabuleiro e antes da iniciativa. O Limiar conserva sua resolução própria. Peças manuais legadas sem entidade não criam NPCs no atlas.
- Identidades ocultas não são referências públicas. A verificação cobre dados estruturados. Não há verificação semântica completa do conteúdo de falas ou de conhecimento individual.

## QA.1c — Autoridade dos recursos

A Mesa 2.28.0 usa o sistema da campanha persistida. A ausência histórica de `system` mantém o tratamento de Limiar. Uma ficha residual não seleciona o conjunto de regras. Uma gravação comum não pode trocar o sistema.

| Domínio | D&D | Limiar |
| --- | --- | --- |
| Dano e recuperação | PV absolutos e absorção por PV temporários | HP em porcentagem, dano em pontos percentuais |
| Recursos narrativos | `dnd` para espaços, dados de vida, recursos de classe, concentração e demais campos permitidos | `reserve` para Aether, `conditions` para Strain, ferimentos e fadiga localizados |
| Moeda | `dnd.money` em GP ou PO | Nenhum mapeamento de GP ou PO para Aether |
| Evolução | XP quando habilitado e exploração conforme P1.2b | Marcos existentes, sem concessão de XP |
| Atributos e modificadores | Ficha e regras P0.3 | Sem inferir bônus de uma ficha D&D residual |

Condições, eventos, itens, histórico e transporte do turno usam infraestrutura compartilhada. O fluxo de revisão de HP continua explícito. Saldo absoluto proposto, XP direto e gravação de dinheiro em reserva não autorizam uma transferência.

Um pagamento comum exige uma declaração direta, um preço total positivo e um destinatário público presente identificado sem ambiguidade por nome ou alias e ID. A origem é a ficha ativa. O servidor interpreta até duas casas decimais em centésimos, mantém a unidade da ficha e recusa saldo insuficiente ou ilegível. A compra simples permite uma unidade de um item nomeado em inventário textual. Consumo imediato e serviço usam item vazio. Não há troco entre denominações distintas, barganha automatizada ou compra em combate. Um pagamento inválido interrompe o turno e mantém o rascunho.

A confirmação existente de uma missão cumprida entrega a promessa registrada via `/recompensa`. A moeda, os itens e o XP elegível compartilham a gravação e o recibo de origem. A correção manual de ficha é uma operação explícita separada. Antes de reconciliar valores antigos, copie o JSON integral, confira recibos e histórico e registre a correção somente se o saldo puder ser estabelecido. Nenhuma migração automática interpreta texto de Aether como crédito ou débito.

## QA.1c.1a — Autorização e liquidação de moedas

A partir da Mesa 2.28.1, o preço e a contraparte podem ser recuperados do diálogo. A regra anterior que exigia ambos no texto de cada pagamento deixa de se aplicar. A única conta é `dnd.money`. `moedas.js` confere unidade, centésimos, direção, contraparte pública presente e saldo. `recursos.js` rejeita valores monetários em campos mecânicos incompatíveis antes de assinar a decisão.

| Operação | Proposta ou comando | Evidência exigida |
| --- | --- | --- |
| Serviço ou consumo | payment, item vazio | Autorização direta ou oferta atual aceita e resultado compatível |
| Compra | payment, item nomeado | Compra explícita de uma unidade e entrega no inventário textual |
| Transferência simples ao NPC | transfer | Intenção direta de entregar o valor |
| Recebimento pelo jogador | receipt | Pagador identificado, pagamento disponível no diálogo anterior, valor inequívoco e aceite |
| Recompensa de missão | /recompensa | ID da missão, consequência pendente e recibo único do ciclo P1.2b |

A sugestão selecionada é validada contra turno, ator, posição, texto e estado. Para completar termos ausentes, a mesa exige uma oferta na interação imediatamente anterior. Para um trabalho já concluído, pode consultar até três turnos públicos consecutivos da mesma ficha no mesmo local. Interrupção, mudança de contraparte ou liquidação anterior limitam essa consulta. Uma sugestão não escolhida não fornece o montante do crédito. Preços conflitantes exigem esclarecimento.

O modelo não deve antecipar a entrega de missão. Recebimentos diretos potencialmente vinculados a uma missão do pagador são tratados de forma conservadora. A validação complementar da prosa cobre todas as falas, pode vetar uma proposta e nunca é suficiente para criar crédito. Rejeição material preserva o rascunho. Não há conversão de recursos de classe ou Aether em dinheiro.

### Reconciliação de dados antigos

1. Guarde uma cópia integral do JSON antes de qualquer ajuste manual. Faça a análise em outra cópia.
2. Compare a ficha anterior e posterior, o recibo de moedas, os registros de missão e o diagnóstico por intenção. Uma fala, um valor em reserva ou um lançamento de classe isolado não comprovam liquidação.
3. Em caso de divergência, mantenha o saldo da ficha e identifique o valor devido antes de corrigir. Confira se a origem já teve recibo e evite pagar novamente por outro fluxo.
4. Se o valor for comprovado, use a edição explícita de ficha, registre o motivo e confira a reabertura e Desfazer. Preserve o backup original. Não se deduz o valor anterior de um recurso de classe que tenha sido sobrescrito.

## QA.1c.1b — Compromissos monetários no D&D

A Mesa 2.29.0 valida uma transição por intenção antes de assinar o turno. O diário preserva a origem, o ator, a contraparte pública, o objeto, a condição, a direção, o valor positivo em GP ou PO, a revisão e, quando aplicável, o ID da missão e da liquidação. A direção é relativa ao jogador. Missão e trabalho avulso dão crédito. Serviço, compra e transferência debitam. Só `moedas.js` calcula o saldo de `dnd.money`. Não há recurso novo no Limiar.

| Etapa | Prova e efeito |
| --- | --- |
| Oferta | O proponente precisa estar identificado e presente. A fala pública precisa sustentar o preço, o objeto e a condição. Uma oferta de missão gera um fato público e recebe o ID do atlas. |
| Contraproposta ou revisão | A quantia proposta pelo jogador precisa constar na ação. A oferta revisada depende da fala do NPC. A proposta fica em `pending`, com autoria, separada do valor vigente. |
| Decisão | O jogador pode aceitar a oferta inicial ou uma revisão do NPC. O narrador não pode aceitar a contraproposta do próprio jogador em nome dele. Uma recusa da revisão preserva os termos anteriores. A recusa inicial encerra a oferta. Adiar não liquida. |
| Aceite e revisão | A versão aceita mantém o ID e pode mudar preço, condição e adiantamento válido. A missão vinculada é atualizada pelo ID original. Uma revisão antiga ou um valor divergente impede o turno. |
| Cumprimento | Uma proposta de conclusão exige acordo aceito e evidência pública compatível. A missão passa a Consequência pendente. Um serviço pago antecipadamente se encerra ao ser entregue. Cancelamento de compromisso já pago não é estorno. |
| Recusa de cumprimento | O registro continua em aberto. `default` bloqueia a liquidação até liberação explícita. Concluir uma missão não obriga o NPC a pagar. |
| Liquidação | O servidor verifica etapa, ator, NPC, direção, preço, autorização, presença e saldo. Uma compra explícita ou adiantamento autorizado pode liquidar oferta inequívoca sem aceite separado. Um adiantamento nunca prova entrega. |
| Encerramento | O recibo identifica a operação. Uma missão paga por `receipt` fica Concluída. O comando de recompensa só entrega uma missão vinculada após liberação do NPC. Os caminhos consultam a mesma origem. |

O ID indicado pelo narrador identifica a proposta, mas não resolve sozinho um “Aceito” entre duas ofertas. A ação, o cartão validado ou a sugestão atual precisam ser compatíveis com a decisão. O servidor recusa trocas de partes, quantias, objetos ou direção. Contradição material detectada interrompe o turno com HTTP 422 e mantém o rascunho. Uma sugestão obsoleta é rejeitada antes da geração. A verificação de prosa é conservadora e não compreende toda paráfrase.

A autorização de curto prazo da QA.1c.1a continua disponível para interações independentes sem compromisso identificado. Um recebimento sem ID não pode ignorar um vínculo protegido do pagador. A mesa não cria acordos retrospectivos a partir de memória, livros, ofertas privadas ou valores em outros recursos. As orientações de reconciliação acima continuam aplicáveis.

## PLAY.01 — Travessia e presença

A liberação do portão sozinha não move a ficha. A proposta de chegada continua sujeita às verificações de autorização, destino distinto, impedimentos e linha narrativa de spatial-1. O ID da posição inicial vem do atlas. A classificação de presença para falas de NPCs já registrados antes de `arrivalLine` usa a origem pública quando identificada. Após a chegada vale o destino. Falar antes da travessia não desloca o guarda nem o torna acompanhante. Fatos de presença e participantes continuam sujeitos à posição resultante.

A sugestão pode continuar vigente com um único recibo intermediário de marco em andamento do mesmo turno e ator, sem XP nem exploração. A Mesa ainda verifica posição, identidade do turno, conteúdo e ausência de teste. Recompensas materiais exigem revalidação. Uma sugestão substituída por outro turno recebe HTTP 409.

## PLAY.02 — Validação da circulação e da presença

- local e approach exigem uma ação compatível, uma linha narrativa identificável e passagem livre. Uma ação exploratória não autoriza uma visita. A aproximação usa identidade conhecida e vínculo territorial, sem atravessar a entrada. Uma rota com destino explícito continua sujeita à autorização normal. Perguntas, impedimentos, ambiguidades e viagens em curso conservam as proteções de spatial-1.
- Uma saída consumada incompatível com permanência gera unresolved-departure. Uma posição declarada em outro lugar pode contradizer a proposta mesmo quando o lugar acaba de ser descoberto. Alegações explícitas incompatíveis em evento ou memória podem gerar spatial-summary. A mesa preserva o rascunho e não grava o turno rejeitado. Um evento que descrevia a localização anterior ou o passeio encerrado pode sair da ficha ao mudar de cena, mantendo o histórico e os eventos independentes.
- A chegada pode reunir fatos redundantes de identidade e estado compatíveis. Mantém notas distintas, mapa e referência territorial. Conflitos de identidade, território, interdição ou visita continuam bloqueados. A referência de chegada acompanha a linha original durante a filtragem de Sistema. Sem referência recuperável, só uma linha narrativa única permite recomposição.
- As falas anteriores à transição usam a presença na origem. Quem ficou mantém a posição. Acompanha exige interação, motivo e presença na origem para NPC conhecido. Separado encerra o vínculo. Uma chegada declarada de NPC antes ausente exige evidência na cena. Pertencer ao mesmo território não basta. A projeção distingue Presente de Em outro local sem reescrever o fato original.
