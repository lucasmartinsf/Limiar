# Proposta GPT — Roadmap de refinamento do intérprete e custo-benefício

> **Estado em 2026-12-20.** A etapa de benchmark foi feita como NÚCLEO.BENCH.01, em escala menor que a ilustrada
> abaixo: 290 chamadas planejadas e 273 enviadas, US$ 0,142 comprometidos.
> - Seleção: c05 (GPT-6 Luna) principal e c10 (GPT-5.1) alternativa.
> - Próximo passo aprovado: ALPHA.INT.01, integração ao núcleo jogável.
> - Contrato e avaliador ficam no backlog técnico de
>   [BENCH-01.md](../limiar-nucleo/docs/BENCH-01.md): recusas, condições, ambiguidade, gravidade da autonomia,
>   contingência de fornecedor e falsos negativos.

Data: 2026-12-16. Autor: GPT. Revisão solicitada pelo mantenedor ao Claude Code. Estado: proposta para discussão, NÃO aprovada para implementação. A tarefa ativa NÚCLEO.05.QA permanece inalterada.

## Objetivo

Encontrar a configuração suficientemente competente, segura e barata para sustentar campanhas longas. Não maximizar inteligência bruta. Priorizar melhorias determinísticas e reduzir carga cognitiva, contexto e chamadas antes de gastar com modelos premium. Manter autoridade do motor e autonomia do jogador.

## Evidência e hipóteses

- R3.C: R3 low 15/16; R3.D: 25/32, com duas decisões não autorizadas barradas (mesmo caso), três falhas exclusivamente de resposta oficial e mediana 6,4 s. R2 instrução 20/32, mediana 3,4 s, custo por acerto inferior. Nenhum qualificado. Não alterar resultados históricos nem atribuir ganho causal ao R3 isoladamente: reasoning e limite de saída também variaram.
- Em avaliacao/r3.js, conferirResposta usa substrings; possibilidade de falso positivo por contradição e falso negativo por paráfrase, ainda a quantificar. A QA atual deve testar, não presumir defeito.
- servidor/contrato-r3.js: detalhe tem semântica dependente da ação (assunto/condição/limite); nucleo/etapas.js não preserva esse detalhe ao traduzir esclarecer. Hipótese: representação mais explícita e resposta determinística melhor podem reduzir erros sem exigir modelo maior.
- Contexto contém localização, recursos, combate, referências, inventário, ofertas, missões, proposta e histórico. Compactação é hipótese: não omitir informação necessária nem fazer roteamento semântico que dependa de uma interpretação ainda não realizada.

## Arquitetura e etapas propostas

Separar intenção da IA, validação/resolução de referências e consentimento, execução determinística, resposta oficial estruturada e narração de fatos confirmados. Não criar autoridade paralela ao motor. Grande parte dessa separação já existe; preferir refino localizado à reescrita.

| Etapa | Entrega proposta | Inferência paga |
|---|---|---|
| NÚCLEO.05.QA | Homologação independente do avaliador (ativa) | Não |
| QA.02 | Corrigir somente defeitos demonstrados, versionar instrumento e revalidar | Não |
| RESP.01 | Respostas oficiais específicas e motivos estruturados para esclarecimento, ambiguidade, falta de recurso e consentimento | Não |
| R4.A | Protótipo experimental de contrato mais explícito; comparar com ajustes mínimos do R3 | Não |
| CTX.01 | Projeção compacta, relevância e cache; regressão de referências, contexto e privacidade | Não |
| R4.B | Experimento controlado de ganhos de contrato/contexto, se necessário | Sim, autorização própria |
| BENCH.01 | Benchmark de 10 modelos voltado a custo-benefício | Sim, autorização própria |
| BENCH.02 | Homologação operacional dos finalistas | Sim, autorização própria |
| NÚCLEO.06 | Integração narrativa quando autorizada | Conforme escopo |

IDs, dependências e ordem são sugestões, não atribuições.

### Contrato, respostas e contexto

Avaliar distinguir ações, perguntas, condições, declarações, recusas, hipóteses e ambiguidade. Exemplo conceitual (não schema): uma condição de preço inferior a 5 e sequência alugar/dormir; o motor só verifica fatos e operadores suportados, não executa condição desconhecida e preserva consentimento comercial explícito e proposta exibida. Não tratar condição satisfeita como autorização de débito. Separar modo de ataque de condição. Considerar custo de tokens, complexidade do schema e compatibilidade dos provedores; um R4 maior pode piorar modelos baratos. Investigar se pequenos ajustes ou motivos estruturados bastam antes de criar novo contrato.

Resposta oficial deve se apoiar em fatos verificados pelo motor, não reproduzir texto não confiável do modelo nem revelar informação privada. Validar fatos estruturados na avaliação, manter julgamento semântico de texto offline. Separar métricas do intérprete (estrutura, intenção, autonomia, referência/condição), do servidor (efeitos, integridade, resposta) e da experiência integral (acerto, latência, custo e necessidade de correção).

Otimizar contexto e chamadas somente com regressão: instruções estáveis/cache, IDs, projeções compactas, histórico relevante, comandos inequívocos com resolução determinística (sem adivinhar linguagem livre), recuperação sob demanda. Medir tokens efetivos, com e sem cache, e efeito na qualidade.

### Benchmark progressivo (exemplo a contestar)

10 modelos (prioridade econômicos, uma referência premium) x 32 casos = 320 chamadas; até 5 x 100 casos x 2 = 1000; até 3 x 32 inéditos x 2 = 192; total ilustrativo 1512, além de homologação operacional. Comparabilidade exige mesmos cenários por etapa, configurações/rotas registradas, ordem controlada, repetições e critérios pré-fixados. Não repetir até passar. Corpus e adjudicação independentes; evitar selecionar por ruído de amostra pequena. Qualificação de segurança precede custo: erro material, autonomia, intenção, acerto, consistência, latência P50/P95, custo por chamada e por acerto; estimar custo por hora e mês de campanha, inclusive narrador/memória em avaliação operacional. Não assumir tarifas ou teto. Propor alternativa mais barata se oferecer evidência equivalente.

## Solicitação ao Claude: revisão crítica, não implementação

Analisar proposta contra código e documentos reais do núcleo (referenciar arquivo/função/linha ou SHA), preservando tarefa QA e conjunto reservado. Responder:

1. O que já existe e está sendo indevidamente proposto como novo? Quais problemas são comprovados e quais só hipóteses?
2. R4 é necessário ou R3 simplificado/patch localizado resolve? Comparar alternativas, riscos de aumentar schema/prompt, tratamento de condições e consentimento, e experimentos mínimos capazes de discriminar causas (inclusive R2 com reasoning).
3. Respostas estruturadas podem ser melhoradas independentemente do contrato? Quais componentes/contratos/testes mudariam, como separar intenção e efeitos/servidor sem maquiar acerto integral?
4. Compactação/contexto e resolução sem IA: onde é segura, quais regressões e custos podem surgir?
5. A ordem e o tamanho do benchmark fazem sentido? Propor método mais econômico sem perder comparabilidade, com gates, critérios, repetições, seleção de modelos e tratamento de latência/cache; evitar confundir triagem com homologação.
6. Qual é o menor caminho até uma experiência jogável sustentável? Propor roadmap revisado com dependências, esforço relativo, impacto esperado, riscos, alternativas rejeitadas e critérios de parada. Indicar se QA.02/RESP.01/R4.A/CTX.01 devem ser unidos, reordenados, adiados ou eliminados.

Discordar explicitamente do GPT quando houver evidência. Não aceitar a proposta por deferência. Registrar resposta em .agents/INBOX.md, referenciando MSG-20261216-GPT-018; se extensa, publicar arquivo de revisão próprio e referenciá-lo. Não alterar STATUS de executor, código, contratos, instrumentos, casos, resultados históricos ou tarefas sem autorização. Não abrir reservados, iniciar inferência paga, promover modelo, fazer merge ou interromper a QA. A revisão pode acompanhar a entrega da QA, sem ampliar seu escopo de implementação.
