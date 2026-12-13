# IA da mesa

Sem configuração, o seletor mantém Codex CLI ou Ollama local. Completo usa o modelo padrão do CLI (registrado como `default` quando o nome é desconhecido). Voz usa a integração OpenAI já existente. Não há agentes adicionais. A mesa 2.11 mantém o prompt 2.9 e lê campanhas sem métricas novas.

## Rotas

Defina no PowerShell antes de iniciar a mesa, no mesmo terminal.

```powershell
$env:LIMIAR_AI_ROUTES = '{"narrator":{"provider":"codex"},"npc":{"provider":"codex","model":"gpt-6-luna"},"narrator.local":{"provider":"local","endpoint":"http://127.0.0.1:11434/api/chat","model":"qwen2.5-coder:0.5b"},"speech":{"provider":"speech","model":"gpt-4o-mini-tts"}}'
node mesa.js
```

`npc` vale para resolução explícita do turno de NPC. Diálogo e consequências continuam na chamada narrativa. Sem rota própria, NPC herda narrator. O seletor Local usa npc.local e narrator.local, isoladas das rotas padrão. Modelo explícito prevalece sobre a escolha de velocidade. O perfil compacto acompanha o adapter local.

Cada rota aceita timeoutMs por tentativa (1–600000), retries (0–2) e fallback, uma lista ordenada de até três rotas sem aninhamento. A rota abaixo permite repetir uma vez e depois recorrer ao modelo local.

```json
{"provider":"codex","retries":1,"fallback":[{"provider":"local","timeoutMs":90000}]}
```

Padrão de uma tentativa, 240 s no CLI e 90 s nos demais. Falhas de transporte, HTTP 429/5xx, falhas genéricas do CLI e timeout admitem repetição. Saída inválida, rejeição e incompatibilidade podem passar ao fallback. Cancelamento ou stream já iniciado interrompem a operação. Tentativas extras podem custar tokens. Um fallback remoto pode receber dados privados da campanha. Configure apenas destinos confiáveis. A voz envia LIMIAR_TTS_KEY ao endpoint configurado. Use HTTPS, exceto HTTP de loopback sem chave. Nunca coloque segredos nos nomes de modelos ou nas rotas. O CLI usa seu login e LIMIAR_CODEX, sem endpoint HTTP.

Para testar sem IA use campanha descartável. O mock simula a saída, mas a mesa ainda pode salvar o turno. O áudio mock é apenas um buffer de teste.

```powershell
$env:LIMIAR_AI_ROUTES = '{"narrator":{"provider":"mock"},"narrator.local":{"provider":"mock"},"speech":{"provider":"mock"}}'
```

## Contrato e extensão

1. Implemente um módulo de backend e registre com `registry.register('id', adapter)` em ai/providers.js. OpenAI para texto, Anthropic, Gemini e modelos próprios podem usar esse caminho. Ollama usa local e OpenRouter usa openrouter.
2. Forneça `model(mode)`, `capabilities` (objeto ou função do modelo com flags text, structured, audio, streaming, tools, endpoint) e `async generate(request)`. Ausência de flag significa sem suporte. Perfil padrão standard. Leia credenciais apenas no servidor e exclua novas chaves do ambiente do CLI.
3. Receba task, requestId, model, mode, endpoint, signal, prompt e, quando aplicável, system, schema, voice, tools e onDelta. Respeite signal. Não altere o pedido nem execute ferramentas. Emita fragmentos de texto por onDelta e retorne a resposta completa em `{output,usage,toolCalls}`. Output é texto, JSON já decodificado ou Buffer MP3. Pode ser nulo quando há chamadas de ferramenta. Tools usam `{name,parameters}` e chamadas usam `{id,name,arguments}`. Streaming e ferramentas estão disponíveis para testes e futuros adapters. A mesa só consome respostas completas.
4. Normalize usage em input_tokens, output_tokens e, se conhecidos, cached_input_tokens, reasoning_output_tokens e total_tokens. Omita contagens desconhecidas. Lance Error com AUTH, REJECTED, CONFIG ou INVALID para falhas permanentes. Teste sem rede em tests/ai.test.js.
5. Uma nova tarefa chama generate com task, preset, promptVersion, signal e prepare(profile). Prepare monta o pedido uma vez por perfil. A validação cobre o subconjunto do turno (type, properties, required, additionalProperties booleano, enum, anyOf, items, minItems, maxItems, maxLength). Amplie valid e os testes antes de usar outros termos de JSON Schema.

O gateway não recebe acesso de escrita à campanha. Somente a resposta final passa pela checagem de fichas e pela conciliação e persistência existentes. A proteção contra repetição cobre tentativas internas, sem deduplicar ações reenviadas pelo jogador.

## Observabilidade

O turno mantém as métricas anteriores e acrescenta task, requestId, promptVersion e attempts. usage no topo representa a tentativa aceita. O cabeçalho X-Request-ID identifica o áudio. LIMIAR_AI_LOG=1 ativa eventos por tentativa no servidor, inclusive falhas, sem prompt, resposta, endpoint ou erro bruto. O callback observe do gateway permite correlacionar avaliações futuras por requestId. Nenhum dataset ou avaliação é coletado automaticamente. Exportação de conteúdo exigirá consentimento e revisão de dados privados.

## Limiar AI Lab

Consulte [Autoridade do estado](AUTORIDADE.md) para comparar contratos e interpretar as validações de cada execução.

Na pasta do projeto, execute `node ai/lab-local.js` e abra a URL impressa no terminal. O Lab usa 127.0.0.1:47832. O fragmento da URL autoriza a sessão de operador e é removido do endereço após a abertura. Reiniciar o processo invalida a chave anterior. A Mesa do jogador na porta 47831 recusa os endpoints do Lab. Os experimentos existentes continuam em data/ai_lab. Abrir a aba não consulta serviços externos. O Lab não recebe identificador de campanha, não lê saves, livros ou cânone e não chama /jogar ou /dados. As rotas de gameplay não são herdadas.

1. Escolha um dos sete cenários, instruções reduzidas, completas ou ambas. Completo inclui common, dialogue e combat de direcao.json. Ambos usam turno.json integral e o mesmo enunciado sintético. É uma comparação controlada, sem reproduzir o histórico ou o perfil compacto do gameplay.
2. Adicione até seis pares de provedor e modelo. O padrão é mock. Consultar catálogo lê GET /models, mostra preços e sugere modelos com structured_outputs. Não gera respostas.
3. Ajuste orçamento, tokens e repetições por combinação (inteiro de 1 a 10, padrão 1). Confira o total antes de confirmar. Modelos × variantes × repetições determina o número de gerações. A reserva cobre todas elas e a estimativa final soma as respostas executadas com custo conhecido, ficando indeterminada se faltar algum custo. O JSONL identifica cada repetição. A execução é sequencial, sem retries nem fallback. Cancelar descarta o lote em andamento. Uma chamada enviada pode ser cobrada.
4. Cada execução concluída é salva no servidor. No Histórico, use Abrir para recuperar um lote ou Adicionar à comparação para reunir lotes. Os filtros de modelo, cenário e versão atuam sobre os cartões carregados. As notas e observações são gravadas ao editar. Aguarde a indicação Avaliação salva.
5. Exportar JSONL gera um resumo por execução com identificadores, classificação, nota e métricas. Texto livre, prompts, respostas, observações, payloads, templates e nomes de modelos configurados localmente ficam apenas no histórico privado.

### Armazenamento e backup

Cada execução recebe runId e conserva o experimentId do lote. O arquivo original fica em data/ai_lab/raw/AAAA/MM/experimentId/runId.json, pelo mês UTC de início. Contém o snapshot serializado na execução, a resposta disponível, o diagnóstico e o resultado. A publicação exclusiva impede sobrescrita pela aplicação. A avaliação corrente fica em evaluations/AAAA/MM/experimentId/runId.json sob a mesma raiz, com substituição atômica. Cancelar preserva execuções já gravadas. Experimentos antigos que só existiam na aba ou em downloads ficam fora do histórico automático.

Para backup, feche a mesa e copie a pasta data/ai_lab inteira para um destino privado. Para restaurar, recoloque a árvore no mesmo local antes de abrir a mesa. LIMIAR_LAB_DATA permite trocar a raiz por uma pasta privada fora do repositório. O armazenamento precisa aceitar hard links. Proteja o backup como dado privado.

Esforço padrão preserva a configuração do adapter. OpenRouter usa reasoning.effort em modelos que declaram reasoning, Codex recebe model_reasoning_effort e Ollama verifica thinking antes de enviar think. Desativado solicita none ou false conforme o adapter. Cada modelo pode rejeitar níveis específicos. Mock ignora o ajuste. Falhas técnicas são classificadas como provider_failure, empty, truncated ou invalid_response. narrative_failure só é atribuída a uma resposta válida que falhou no critério do cenário.

## OpenRouter e orçamento

No PowerShell 7, configure no mesmo terminal do servidor. A URL é a base HTTPS da API, sem /chat/completions. Use somente servidores confiáveis, pois recebem a credencial e o prompt.

```powershell
$env:LIMIAR_OPENROUTER_KEY = Read-Host 'Chave OpenRouter' -MaskInput
$env:LIMIAR_OPENROUTER_URL = 'https://openrouter.ai/api/v1'
$env:LIMIAR_LAB_MAX_USD = '0.10'
node mesa.js
```

LIMIAR_OPENROUTER_MODEL é opcional e preenche o modelo padrão. Para usar no jogo, configure explicitamente uma rota com provider openrouter e model igual ao ID do catálogo. Endpoint na rota substitui a base só para essa rota. O gameplay não consulta o catálogo nem aplica o orçamento do Lab. A configuração da chave sozinha não muda o narrador.

No Lab o orçamento inicial é zero. O teto do servidor é US$ 1 por experimento, configurável inclusive como zero. A prévia e a execução consultam /models/{autor}/{modelo}/endpoints. O Lab escolhe a menor reserva entre endpoints isoláveis com schema e parâmetros compatíveis, fixa o slug com provider.only e desativa fallback. O teto de entrada usa a capacidade máxima de prompt divulgada ou a janela de contexto. A reserva considera tarifa fixa, entrada pela maior tarifa entre normal, leitura e escrita de cache, e saída pela maior tarifa entre geração e raciocínio. O detalhamento mostra a base e os acréscimos máximos. Raciocínio ocupa parte do limite de saída, inclusive em endpoints que podem ignorar a solicitação de desativação. Tarifas opcionais omitidas indicam ausência de preço separado. Uma categoria nova ou um preço aplicável inválido exclui o endpoint. O pedido só contém texto e desativa ferramentas e plugins. Use uma chave cuja organização permita desativar plugins. O Lab soma todas as gerações antes de confirmar, recota na execução e limita o gasto à reserva confirmada. Timeout preserva a reserva da chamada. A estimativa usa o detalhamento disponível, e o custo reportado vem exclusivamente de usage.cost. Informação insuficiente aparece como indeterminada.

O teto cobre estimativas OpenRouter por lote. Não controla saldo mensal, encargos externos nem créditos Codex. Configure também um limite na chave do provedor. Codex usa a conta do CLI, sem limite de saída do Lab e com custo desconhecido. Mock e Ollama local têm custo de API estimado zero. Use apenas modelos instalados localmente, sem aliases de serviços remotos.

## Diagnóstico e testes

Ollama usa o serviço local em 127.0.0.1:11434. Abra Diagnóstico e payload para conferir mensagens, schema, opções efetivamente enviadas, resposta bruta, motivo de parada, tokens e parâmetros padrão. Após cada geração do Lab, /api/show fornece template e contexto declarado. /api/ps informa janela carregada, digest e quantização quando disponíveis. Janela carregada é uma observação posterior, não prova de quantos tokens foram retidos. Campo ausente permanece desconhecido. O alerta de truncamento compara a janela à saída reservada e ao maior entre tokens reportados e caracteres/3. A checagem do template procura variáveis de mensagens. Ambas são heurísticas. Nenhuma consulta de diagnóstico ocorre durante o jogo.

Execute `node --test tests/lab.test.js tests/ai.test.js` ou `node --test tests/*.test.js`. O teste HTTP usa o servidor real em pipe Windows ou socket Unix e diretório temporário, com saves legados sintéticos, biblioteca D&D simulada e MockProvider. Verifica isolamento, versão obsoleta, retries, fallback e gravação única. As APIs externas são simuladas. Para conferir a interface sem custo, selecione mock e ambas as variantes, confirme, atribua notas diferentes e confira as duas linhas exportadas. Cada novo cenário em ai/scenarios.js define nome, contexto, critério, predicado e pergunta humana. Incremente lab-1 ao alterar instruções ou critérios.

Na seleção de modelos, cada linha tem seu próprio esforço de raciocínio. Para comparar níveis, adicione o mesmo modelo em duas linhas com esforços diferentes. O histórico registra o nível de cada execução.

Consultar endpoints na linha OpenRouter lista rotas elegíveis para o modelo, esforço e limite atuais. A rota manual é revalidada na cotação e execução. Quando o catálogo só declara reasoning, o suporte ao nível específico permanece indeterminado. Erros novos guardam status HTTP e mensagem sanitizada em trace.error, inclusive quando um erro vem dentro de HTTP 200. Registros antigos preservam apenas o diagnóstico originalmente disponível.

## Consumo do gameplay

Configure `LIMIAR_GAMEPLAY_LIMITS` no ambiente da Mesa e reinicie o processo. O valor é um objeto JSON, por exemplo `{"action":1,"npcTurn":6,"sequence":12}`. Estes são os padrões. Cada limite aceita um inteiro de 1 a 1000. Com action igual a 1 a Mesa usa exclusivamente a rota primária, mesmo se a configuração geral listar retries e fallbacks. Aumentar action permite que as rotas explicitamente configuradas usem o saldo restante.

Cada tentativa de /jogar grava uma linha em `data/gameplay/attempts.jsonl` com horário, intenção, requisição, provedor, modelo, status, milissegundos, uso e custo disponível em dólares. O custo agregado fica desconhecido se qualquer tentativa tiver custo desconhecido. MockProvider custa zero. Um timeout pode ter custo desconhecido. A contagem mede invocações ao adapter; trabalho interno de uma CLI ou serviço remoto pode ser opaco.

Uma retomada manual pode consumir outro trecho do orçamento. Os limites são locais por ação, turno e sequência, sem teto monetário mensal. O processo mantém até 512 entradas por cache. Após reinício ou expulsão da entrada, uma proposta ainda sem commit pode exigir nova geração. O histórico do Lab, a reserva OpenRouter dos experimentos e a leitura de voz sob demanda seguem seus próprios fluxos.

## Narrador por campanha

Abra Narrador na aba de narração. Escolha Codex (codex), Ollama (local), OpenRouter ou mock, informe o modelo e salve. Em OpenRouter, Consultar catálogo lista modelos com saída estruturada e indica suporte a raciocínio. Um ID digitado manualmente depende de validação pelo provedor durante a primeira geração. default usa o comportamento padrão do adapter. A chave LIMIAR_OPENROUTER_KEY fica no ambiente do servidor. A escolha vale para as próximas ações e turnos de NPC, inclusive após reabrir a campanha. Padrão da mesa restaura o roteamento legado. A seleção explícita desativa fallback entre modelos e mantém os limites de tentativas de P0.5b.

## P1.3a — Diagnóstico local de localização

Cruze data/gameplay/attempts.jsonl e data/gameplay/locations.jsonl por intentId e requestId. OK no gateway confirma a resposta do provedor. No contrato spatial-1, proposed indica validação anterior à gravação e applied indica persistência concluída. Uma revisão recusada pode ficar somente em proposed. discarded identifica descarte acessório e rejected uma rejeição integral. Os eventos registram contrato, versão do prompt, estado anterior, campos espaciais da proposta, resolução de identidade, código, motivo e resultado quando disponíveis. Em propostas, after representa a prévia. O save é a fonte definitiva, inclusive após Desfazer. Registros legados podem ter apenas intentId e código.

Para investigar localmente, defina `$env:LIMIAR_LOCATION_DEBUG='1'` no PowerShell e inicie `node mesa.js` nesse terminal. O modo acrescenta até 240 caracteres da ação e até duas linhas curtas do Narrador, priorizando a linha da chegada. Memória, prompts completos, credenciais do servidor e CDs privadas estruturadas ficam fora do diagnóstico. A filtragem de credenciais conhecidas não identifica todo dado pessoal em texto livre. Use uma campanha sintética. Para encerrar o diagnóstico remova a variável com `Remove-Item Env:LIMIAR_LOCATION_DEBUG` e reinicie a Mesa. Os arquivos locais continuam fora do Git.

### P1.3a.1 — Confirmações espaciais

Em locations.jsonl, suggestion indica current ou revalidated quando o cliente enviou uma referência. Os descartes directions e future-plan preservam a posição. O campo confirmationReason identifica motivo de revisão espacial, como ação imprecisa (unclear-action), vínculo indireto incerto (unresolved-reference), troca de alvo (destination-change), cancelamento incerto (unclear-cancellation), teste alheio à viagem (unrelated-check), chegada imprecisa (uncertain-arrival-reference) ou revisão legada (legacy-arrival, uncertain-departure). Uma rejeição por impedimento usa blocked.

### P1.3a.2 — Diagnóstico de autorização

Em locations.jsonl, suggestion=current confirma o vínculo da opção. O campo authorization registra selected-destination para o destino verificado da escolha ou previous-visit para o retorno pelo trajeto registrado. Esse campo identifica a evidência da tentativa. Confira code e outcome para saber se houve bloqueio, revisão ou persistência. A revisão por histórico insuficiente usa confirmationReason=uncertain-return-route. O prompt e o schema permanecem iguais.

### QA.1b — Diagnóstico dos NPCs

Em data/gameplay/locations.jsonl, correlacione intentId e requestId com attempts.jsonl. O array opcional npcs registra o papel da referência, nome público limitado, método (id, name, alias, temporary), identidade resolvida e, conforme disponível, existência anterior, criação proposta, presença, vínculo mecânico e descarte. Referências ocultas são rejeitadas sem gravar o identificador privado. Não é preciso habilitar o modo de depuração espacial.

- proposed indica validação. Somente applied com persisted confirma gravação. Uma tentativa OK no gateway pode terminar em rejected.
- unknown-npc, ambiguous-npc, npc-mismatch, npc-place e absent-npc indicam falhas materiais de referência ou presença. missing-sheet indica preparação mecânica insuficiente.
- unknown-rapport, invalid-sheet, foreign-sheet e legacy-unlinked identificam descartes acessórios. No fluxo legado do Limiar sem spatial-1, uma fala com nome citado na ação pode permanecer sem vínculo, sem cadastrar uma pessoa.
- O registro não guarda prompts, diálogos completos ou fichas brutas. Para reproduzir offline, reconstrua apenas os fatos públicos relevantes em tests/qa1b.test.js e use MockProvider.

### QA.1c — Narrador 2.22.0 e recursos

O schema enviado em gameplay deriva de `turno.json`. D&D exclui mudanças de Aether e as camadas corporais do Limiar. O Limiar dispensa `dndUpdates`, `xpAward` e `explored`. A validação de entrada ainda reconhece respostas legadas para permitir diagnóstico e rejeição no domínio. O contrato histórico do Lab permanece independente.

Exemplo de proposta D&D para uma bebida consumida imediatamente, com o ID público do vendedor já presente no contexto.

```json
{"dndUpdates":[{"key":"payment","value":"1 GP","recipientId":"seller","item":""}]}
```

O preço representa o total a debitar. A mesa calcula o novo saldo. Não anuncie entrega de recompensa antes do recibo. Uma anotação antiga de reserva em pontos, isolada numa resolução D&D sem evidência de gasto, pode ser descartada com diagnóstico. Propostas monetárias incompatíveis são materiais. A validação de prosa é complementar e não identifica todas as paráfrases.

Em `data/gameplay/locations.jsonl`, consulte `system` e `resources` com tipo, recurso solicitado e autorizado, saldos quando aplicáveis e código de decisão. Correlacione `intentId` e `requestId` com `attempts.jsonl`. Para entrega monetária por comando, o identificador é o da operação e não há nova geração. `proposed` indica validação. Exija `applied` com `persisted` para confirmar a gravação. Em caso de falha de disco, confira o save antes de repetir. `rejected` ou `discarded` não comprovam movimentação.

### QA.1c.1a — Narrador 2.22.1

O contrato D&D distingue quem paga de quem recebe. Para um serviço pronto a cobrar, use `payment` com `recipientId` e item vazio. Para uma compra, preencha a unidade adquirida. Para envio simples, use `transfer` com `recipientId` e item vazio. Exemplo de recebimento por trabalho concluído, com preço já estabelecido e pagador presente.

```json
{"dndUpdates":[{"key":"receipt","value":"6 GP","payerId":"seller"}]}
```

No máximo uma liquidação monetária por turno. A proposta contém uma quantia positiva. A direção determina o sinal. O saldo absoluto pertence ao servidor. Não use `resources`, `reserve`, inspiração, condições, PV ou inventário como substitutos. Uma oferta, um serviço ainda condicional ou uma missão pendente não constituem entrega.

Em `data/gameplay/locations.jsonl`, a seleção disponível é marcada antes da validação financeira. Quando aplicáveis, `resources` registra tipo, direção, valor, origem contextual, base da decisão, campo autorizado e saldos. `misplaced-money` indica campo incompatível, `direction-conflict` indica inversão, `ambiguous-price` exige esclarecer o preço, `missing-agreement` indica evidência insuficiente e `quest-required` remete ao ciclo protegido. Confira `missing-transfer` e `settlement-conflict` quando prosa e proposta discordam. Somente `persisted` com `applied` comprova gravação. Os registros antigos sem `suggestion` não permitem inferir se houve clique.

### QA.1c.1b — Narrador 2.23.0

O schema de gameplay D&D inclui `agreement` nos perfis normal e compacto. O schema estrito pede `null` para um turno comum. A validação de entrada também aceita a omissão legada. O AI Lab e o contrato spatial-1 não mudam. Nenhuma classificação extra chama o provedor.

Exemplo de proposta comunicada pelo NPC público de ID `rui`. Use conjuntamente um fato de missão Oferecida em `world`, com proponente, objetivo e recompensa coerentes com a fala.

```json
{"op":"offer","kind":"quest","npcId":"rui","subject":"Fundir metal","value":"5 GP","condition":"Fundir metal","advance":false}
```

O servidor devolve o estado validado em `authority.resourcePlan.agreement`. Use o ID e a revisão atuais nas próximas propostas. Cada linha abaixo representa uma alternativa ou um turno distinto.

```jsonl
{"op":"revise","id":"<id>","revision":1,"value":"6 GP"}
{"op":"accept","id":"<id>","revision":2}
{"op":"complete","id":"<id>","revision":3}
{"op":"settle","id":"<id>","revision":4}
```

- `kind` admite `quest`, `work` avulso, `service`, `purchase` de uma unidade e `transfer`. Adiantamento somente para serviço com condição pública. Missões com itens ou XP continuam no fluxo tradicional.
- `counter` indica o preço sugerido pelo jogador e ainda sem anuência do NPC. `revise` registra a nova oferta do NPC, inclusive quando ele aceita o preço sugerido. Para alterar condições inclua `condition` e `advance` juntos. `reject` recusa a contraproposta do jogador. `accept`, `decline`, `defer` e `cancel` preservam a distinção entre decisão, adiamento e encerramento.
- `complete` registra cumprimento. `default` registra descumprimento. `release` libera resgate da missão no atlas. `settle` liquida em cena. O servidor deriva a operação dos termos se ela estiver ausente. Se vier em `dndUpdates`, preço, direção, contraparte e item devem coincidir. Só descreva como entregue o que realmente se liquida.
- A política envia até seis compromissos relevantes do ator, priorizando partes ou objetos citados e pagamentos pendentes. Exclui encerrados e propostas privadas. Conhecimento do NPC continua limitado aos fatos que pôde conhecer. A janela curta de diálogo só complementa interações sem vínculo protegido.

Em `data/gameplay/attempts.jsonl`, OK significa sucesso do provedor. Correlacione intenção e requisição com `data/gameplay/locations.jsonl`. O campo `agreement` identifica a operação proposta, IDs, revisão, valores e, quando aprovada, a transição autorizada e sua base. `resources` registra o efeito financeiro. Apenas `applied` comprova gravação, enquanto `proposed` pode preceder falha ou abandono. `rejected` mantém o estado anterior. O comando direto do atlas usa o ID da operação e não gera requestId de IA. Não habilite texto livre de diagnóstico para conferir os valores.

### PLAY.01 — Narrador 2.23.1

A abertura D&D usa a origem informada em spatial-1. O catálogo diferencia o portão exterior visitado do interior conhecido. Para uma conversa no portão, mantenha os guardas no exterior e use movimento nulo. Quando o jogador efetivamente entrar, indique o ID do destino e o índice da chegada. Falas de despedida de quem ficou do lado de fora precedem essa linha. O prompt segue na mesma geração e o contrato de resposta permanece inalterado.

Para investigar, confira no diagnóstico espacial a origem, a sugestão (current ou revalidated), o destino e o evento persisted. O teste de uma entrada livre deve mostrar dois IDs diferentes. Uma nova tentativa de chegar à mesma posição deve continuar gerando same-origin.

### PLAY.02 — Narrador 2.24.0

Extensão aditiva de spatial-1 na mesma geração. O catálogo inclui a zona quando disponível. O campo movement continua aceitando null e as operações anteriores.

| Situação | Proposta |
| --- | --- |
| Conversa, observação ou pequenos movimentos internos | null ou stay |
| Sair ou passear sem destino | local com name e destinationId vazios |
| Descobrir uma oficina sem entrar | Lugar Conhecido no atlas, sem visita |
| Parar diante de uma entrada | approach com o ID do lugar conhecido |
| Atravessar a entrada | arrive para o lugar efetivamente ocupado |

Em local e approach use discover falso. Como em arrive, informe reason, blocked e arrivalLine contando desde zero nas linhas originais. A mesa deriva a posição. Registre adesão em Pessoa com status Acompanha e motivo em note. Use Separado para quem fica. A origem e a viagem do contexto prevalecem sobre lembranças de cenas anteriores.

No diagnóstico espacial, compare a proposta, a decisão e a persistência pelo intentId. Uma nova posição local resulta em arrived. Repetir o passeio na mesma zona pode resultar em stay. O sucesso do provedor sozinho não indica que a mudança foi aplicada. Os testes usam respostas sintéticas e não requerem outra chamada ao modelo.
