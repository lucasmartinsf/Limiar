# NÚCLEO.QA.01 — Exportação de diagnóstico de sessões

Executor: Claude Code. Atribuição autorizada pelo mantenedor. Revisor: GPT.
Base de coordenação: master `7ba70b5`; 06.E integrada. Baseline reportado: 134 testes do núcleo e 200 do legado.
05.V segue bloqueada por ambiente local/credenciais. Zero inferências pagas; não integrar 06 nesta tarefa.

## Objetivo

Permitir que o mantenedor, após um playtest, gere um relatório local útil para GPT/Claude identificarem falhas de interpretação, resultados mecânicos, operações revertidas e problemas técnicos sem compartilhar o save bruto. Entrega pequena, preferencialmente um comando CLI e um relatório JSON legível, com resumo Markdown opcional. Não construir telemetria persistente, painel, serviço, nova rota HTTP ou sistema de replay.

Leia AGENTS.md, limiar-nucleo/AGENTS.md, .agents/README.md, STATUS e HANDOFF. Confirme HEAD, use branch e PR. Inspecione servidor/campanhas.js, arquivos.js, http.js, interprete.js e o contrato público existente antes de decidir o formato.

## 1. Fontes e correlação

- Ler somente campanha selecionada, usando a leitura e a validação de integridade existentes (arquivos.abrir/ler), sem salvar, migrar, reparar ou modificar campanha. Validar ID, formato, compatibilidade relevante e estrutura mínima antes de exportar. Falhar claramente em arquivo ausente/corrompido/incompatível; não despejar arquivo ou stack trace privada. Usar armazenamento configurável e fixture temporária nos testes.
- Reaproveitar o diário permanente: criação, ações por botão/texto, proposta do intérprete quando gravada, interação, etapas, resultado, teste público, efeitos mecânicos publicáveis e Desfazer. Distinguir ação solicitada, proposta, ação efetivamente resolvida e efeito confirmado; não atribuir efeito a uma etapa sem evidência. Mostrar ordem/revisão, relação de undo com alvo/ocultas e situação vigente/revertida; conversas sem efeito e rolagens sem evento continuam relevantes. Não confundir operação repetida com novo efeito; não reconstruir eventos privados como suposta narrativa.
- Métricas do intérprete já saem pelo observador do gateway (console). Aceitar opcionalmente arquivo local de registros existentes fornecido pelo mantenedor, sem ativar gravação automática. Correlacionar pela operação somente quando houver evidência suficiente da campanha; distinguir tentativas, falhas sem commit, duplicatas ambíguas, linhas malformadas e registros não correlacionáveis. Nunca atribuir por proximidade temporal, inventar campanha, descartar silenciosamente falhas, ou contar a mesma cobrança duas vezes. Quando não for possível atribuir com segurança, indicar indisponível/ambíguo, sem incluir conteúdo de outras campanhas.
- Expor apenas métricas disponíveis e válidas: provedor/modelo, status, latência, tokens e custo real/estimado/reservado conforme semântica do registro. Ausente != zero. Não somar estimativa com custo efetivo, não apresentar total parcial como consumo completo. Informar cobertura e limites de correlação. Botões não implicam chamada IA. Narrador ainda não integrado: seção indisponível, sem gerar prosa ou inferência.
- Não prometer recuperar erros de HTTP, retentativas, latência, tempo de sessão ou chamadas não registradas. Não modificar observador, persistência ou fluxo de operações para obter dados que não existem; documentar lacunas para 06/etapa futura.

## 2. Privacidade por construção

- Relatório compartilhável por allowlist explícita, sem espalhar objetos internos (estado, registro, proposta, erro, recibo, histórico, headers, configuração ou ambiente). Não exportar sementes, contadores RNG privados, CDs secretas, CA/PV de inimigos, flags/direitos internos, entidades ou missões não reveladas, conteúdo autoral oculto, prompts de sistema, payloads brutos, chaves, tokens de autenticação, caminhos locais ou outros saves. Rolagens/testes e efeitos somente quando já públicos; usar projeções/contratos existentes ou mapeamento pequeno e comprovável. Se não houver como garantir publicabilidade de um campo, omitir e documentar.
- IDs de campanha/operação no relatório substituídos por identificadores locais consistentes (ex. O001); correlação de undo preservada, não compartilhar mapa de IDs reais. Metadados de versão do formato e contexto sintético ou público necessários ao diagnóstico.
- Por padrão exportar metadados e resultados estruturados sem texto livre de jogador/modelo/NPC, inclusive sem referências textuais livres da proposta. Oferecer opção explícita de incluir os textos públicos já exibidos e, quando útil, pedido/proposta sanitizada por campos conhecidos. Avisar que texto livre pode conter dados pessoais ou segredos digitados pelo usuário, não garantir anonimização automática. Não incluir prompts completos ou mensagens de erro brutas mesmo com opção de texto. Prévia/revisão local antes de compartilhar. Não tentar resolver com regex genérico de segredos.
- Não transmitir nada pela rede. Saída apenas em diretório local ignorado pelo Git (preferencialmente armazenamento/diagnosticos ou equivalente já protegido), sem sobrescrever save/arquivo existente; documentar como exportar e compartilhar manualmente. Não criar arquivo versionado com dados reais, não usar campanha real nos testes. Não ampliar superfície HTTP ou expor leitura de disco no navegador.

## 3. Formato mínimo

- Cabeçalho: versão, revisão do save, versão/identificador público da aventura, modo de privacidade e limitações.
- Resumo: contagens reconciliáveis de operações por tipo, confirmadas/revertidas e interações visíveis/ocultas, resultados por categoria; métricas disponíveis/ausentes, falhas correlacionadas, sem confundir quantidade de registros com quantidade de tentativas.
- Linha do tempo: identificador local, ordem/revisão confirmada, tipo/origem, resultado, etapas públicas, efeitos públicos verificáveis, relações de undo; texto apenas por opção explícita. Separar tentativas técnicas sem confirmação das operações persistidas, se houver vínculo comprovável.
- JSON estruturado suficiente para análise posterior; Markdown opcional reutiliza a mesma projeção. Não escrever um segundo interpretador, reexecutar ações ou reconstituir estado narrativo. Sem inventar diagnóstico causal; distinguir fatos de lacunas.

## 4. Testes e aceitação

- Exercitar CLI em campanhas temporárias com criação, exploração, texto de consulta sem efeito, ação composta interrompida, persuasão pendente/rolagem, comércio, combate, undo (alvo e interações ocultas), reabertura e idempotência. Conferir contagens, ordem, vínculos e resultados com diário e visão pública reais. Confirmar hash/bytes do save antes e depois; exportação não chama modelo e não modifica estado/revisão.
- Cobrir metadados ausentes, arquivo de log parcial, falha técnica sem commit identificável, mesmo ID em outra campanha, múltiplas tentativas com mesmo ID, custo desconhecido, custo estimado versus efetivo e duplicatas. Não contar métricas de outras campanhas. Se contrato atual impede correlação segura, teste que a saída não atribui e explica a limitação.
- Testes de privacidade com sentinelas sintéticas em campos privados, prompts, proposta textual, erro, logs e texto do jogador: relatório padrão não vaza; modo texto permite somente conteúdo autorizado, com aviso explícito; nenhum dump de estado/log bruto. Testar caminho/ID inválido, arquivo corrompido e tentativa de sobrescrever save/relatório. Não permitir acesso arbitrário pela web.
- Rodar suítes do núcleo/legado, demonstração/ciclo; zero inferências pagas. Preservar corpus R2 e 06.E e seus hashes. Registrar o que realmente foi executado, exemplos sintéticos de relatório e procedimento local simples.
- Escopo: módulo de diagnóstico/CLI, testes e documentação, ajuste mínimo de .gitignore apenas se necessário. Sem mudança em engine, API/HTTP, persistência, UI, intérprete, narrador, gateway, orçamento, corpus ou legado. Se faltar dado, registrar limitação em vez de ampliar escopo.

Atualizar STATUS/HANDOFF/INBOX na branch, checkpoint, push e PR para revisão GPT. Não fazer merge. Não iniciar 05.V, integração 06 ou novas tarefas por iniciativa própria.

Checkpoint sugerido: NÚCLEO.QA.01: exportar diagnóstico local de sessão.
