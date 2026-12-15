# NÚCLEO.05.R2 — Simplificação do intérprete e resolução contextual

Executor: Claude Code. Atribuição autorizada pelo mantenedor nesta conversa. Revisor previsto: GPT.
Base funcional: 7a274fb; base de coordenação: 84d7226. Sincronize com master atual antes de trabalhar.
Modelo sugerido: Claude Opus, se disponível no plano; esforço alto, modo normal. Sem exigência de troca de modelo ou compra de créditos. Uma entrega coesa, não dividir inicialmente, pois contrato, contexto e resolução são interdependentes.

## Objetivo
Reduzir a dificuldade real da interpretação de linguagem natural, sem reconstruir a engine.
Leia AGENTS.md, limiar-nucleo/AGENTS.md, protocolo, diagnóstico 05.R, expectativas R1 consolidadas e documentos do núcleo pertinentes. Consulte anexos locais de auditoria se disponíveis; não publique anexos privados nem repita auditoria ampla.
Baseline reportado pela R1: 89 testes núcleo, 200 legado, 526 registros reavaliados offline, 68/72 referências integrais. Corpus 72, oito casos reservados intactos. Nenhum modelo aprovado. Critério 65/72 integrais, zero erros materiais críticos.

## Contrato e referências
- Reduza distinções artificiais entre ações sem consequência mecânica relevante. Preserve ação, conversa/consulta, esclarecimento semântico, confirmação comercial, decisão procedimental, intenção bloqueada e não suportada como comportamentos, não necessariamente novos comandos. Reutilize o vocabulário; nada de linguagem intermediária genérica.
- Use opções já calculadas pela engine e referências por ação, com enums dinâmicos se compatíveis com o provedor. Diferencie entidades conhecidas, presentes, elegíveis e referências ainda não resolvidas. Não confunda únicas opções habilitadas com únicas intenções possíveis.
- Preserve pedidos bloqueados e referentes ausentes sem inventar IDs, revelar segredos ou substituir a ação. Valide toda referência antes de produzir efeitos.
- Resolva deterministicamente referentes realmente inequívocos. “Corto o último lobo” pode resolver o único vivo; “Ataco ele” com dois referentes plausíveis exige escolha. “Bebo” com cerveja e tônico exige escolha, mesmo se só o tônico tiver uso implementado. Não substitua um alvo indisponível por outro. Esclarecimentos não consomem recursos/turno; não pergunte se uma resposta comum adequada atende às leituras plausíveis.

## Conversação e exploração
- Preserve assunto e conteúdo original; não crie enum crescente de assuntos. Perguntas biográficas, identidade, orientação, receptividade e trabalho devem permanecer distinguíveis pelo conteúdo, sem oferecer missão automaticamente em conversa não relacionada. Oferecer trabalho quando a interação e o estado justificam continua válido.
- Respostas determinísticas baseadas nos fatos disponíveis; não inventar biografias, conhecimento de NPCs ou linha de visão. Diferencie observação casual e exame deliberado quando houver efeitos; não conceda descoberta arbitrária. Pergunta de visão não move nem ataca.
- F004, F044: representar pergunta e limitação adequadamente; narrador generativo fora do escopo.

## Comércio
- Consulta não compra. Pedido de aquisição sem confirmação de preço apresenta os termos. Confirmação inequívoca com quantidade e preço compatíveis não pede confirmação redundante. Confirmação elíptica só retoma proposta inequívoca ainda válida. Contraproposta não debita. Divergência de valor exige resposta específica, nunca correção silenciosa.
- Confirmação conjunta ambígua: esclarecer escopo ou confirmar oferta conjunta com total, sem débito antecipado. Sem compras parciais/substituições.
- Servidor determina preço, entrega, saldo e disponibilidade. F031: unidades é entrega por unidade comprada, não estoque. Se indispensável, extensão mínima para proposta comercial; verificar persistência, validade, mudanças de contexto, idempotência e Desfazer. Não reconstruir acordos do legado.
- F023 e F027: tratar pedido e divergência de preço explicitamente.

## Ações compostas
- Inicialmente até dois passos representados, sem preenchimento artificial. Cumprimento e pergunta relacionados cabem em uma interação. Preservar a ordem. Não descartar silenciosamente excedentes; informar o que não foi executado.
- Exemplos: subornar e entrar; comprar diária e dormir; portão → pátio → estalagem; entrar na estalagem e cumprimentar/perguntar nome do dono.
- Validar cada passo no estado atualizado. Referências futuras não resolvidas podem ser preservadas e resolvidas deterministicamente no momento apropriado, sem revelar conteúdo oculto. Se ambígua/bloqueada, interromper e explicar o executado e o restante.
- Sem chamadas ao modelo por etapa. Preservar interrupções, atomicidade da confirmação, concorrência, idempotência, Desfazer. Não tratar falha técnica como falha de jogo.

## Casos obrigatórios e avaliação
- F008: esclarecer saída ambígua. F045: esclarecer ataque/manobra sem consumir turno. F055/F056: preservar sequência. F063/F064/F066: esclarecer bebida, escopo comercial ou alvo; F064 admite confirmar oferta conjunta de quatro moedas sem débito. F069: magia indisponível não vira ataque.
- Fuga indisponível não encerra turno, tônico ausente não gera compra, diária paga não gera novo débito, persuasão indisponível não gera suborno, saldo insuficiente não gera compra parcial.
- Preserve corpus, expectativas semânticas consolidadas, histórico e oito reservados; adapte apenas a representação técnica do contrato. Objetivo referências 72/72 integrais; documente qualquer limitação genuína sem reduzir denominador ou critério. Investigue F004/F023/F027/F044. Não alegue melhora linguística com MockProvider.
- Regressões: 72 oficiais com MockProvider; referências válidas/inválidas e indisponíveis; adversários em ordem invertida; etapas futuras; falha/pendência; divergência comercial e confirmação sem antecedente; conversas sem efeitos indevidos; privacidade; persistência, concorrência, idempotência, Desfazer. Cenários novos sem ajustar código a frases específicas. Preserve oito reservados sem usá-los para ajuste. Sondagem Ollama gratuita opcional e separada, sem necessidade de instalar modelos.

## Aceitação e entrega
- Rode comandos de testes e demonstrações de limiar-nucleo/AGENTS.md, incluindo suíte legada.
- Jornada real pelo navegador em campanha temporária com MockProvider: entrada, conversa, compra confirmada, ações compostas, missão, combate com esclarecimento, recompensa, reabertura e Desfazer. Preserve botões; registre fricção de confirmações/esclarecimentos. Se navegador indisponível, declare limitação.
- Entregue contrato anterior/revisado, responsabilidades removidas, mudanças mecânicas justificadas, tamanho de prompt/schema e quantidade de tipos antes/depois, representabilidade dos 72, testes reais, limitações e checkpoint. Atualize documentação técnica relevante, HANDOFF, STATUS e resposta à mensagem na INBOX. Faça commit, push e verifique SHA remota; preserve alterações concorrentes.
- Sem reconstrução de engine, mudanças fundamentais de combate, regex de interpretação, planejador genérico, dependências, campanhas reais, alterações no legado ou controle financeiro. Zero inferências pagas. Não iniciar NÚCLEO.06 nem benchmark pago. Se surgir necessidade de mudança arquitetural, registrar e pedir decisão do mantenedor.

Checkpoint sugerido: NÚCLEO.05.R2: simplificação do intérprete e resolução contextual.
