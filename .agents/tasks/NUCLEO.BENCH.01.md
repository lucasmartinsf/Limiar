# NÚCLEO.BENCH.01 — preparar comparação econômica do intérprete

**Estado: encerrada em 2026-12-20 pelo mantenedor.**
- c05 (GPT-6 Luna) é o intérprete principal do Alpha.
- c10 (GPT-5.1) é a alternativa manual.
- c02 foi excluído pelo critério de autonomia.

Registro completo em
[BENCH-01-EXECUTOR.md](../../limiar-nucleo/docs/BENCH-01-EXECUTOR.md) e backlog técnico em
[BENCH-01.md](../../limiar-nucleo/docs/BENCH-01.md). Próxima frente: ALPHA.INT.01.

Atribuição aprovada em 2026-12-18. Claude Code executa, GPT revisa, Lucas escolhe modelos e autoriza orçamento. Base de integração 16262e4. Partir da master com MSG-20261218-GPT-030 em branch e checkout próprios. Entregar PR sem merge. Esta etapa é exclusivamente offline, com custo externo zero.

## Objetivo

Preparar uma triagem reproduzível de dez modelos econômicos, com segunda rodada para até três e indicação de até dois finalistas para PLAY.01 supervisionado. Permitir nenhum finalista. QA.02.2 reprovada em referências (18/19). Os resultados são exploratórios. Sem promoção, certificação ou seleção automática definitiva.

## Entrega imediata

1. Inspecionar contratos R2/R3, gateway, orçamento, avaliador e ferramentas de replay existentes. Reutilizar o que servir em módulo próprio de benchmark, com testes e documentação próprios. Preservar R3.A, prompts, motor, histórico, QA.02.2 e JOGO.01. Não escrever nos arquivos de coordenação compartilhados durante a frente paralela. Passagem de contexto no PR.
2. Propor dez candidatos a partir de metadados públicos já disponíveis localmente, com alternativas e lacunas explícitas. Listar modelo, endpoint, contrato, suporte a saída estruturada, esforço, tokens máximos, contexto, preços de entrada, saída, cache, raciocínio e taxas, fonte e data. Desconhecido ou vencido bloqueia execução. Não inventar disponibilidade ou preços. Sem chamada a catálogo remoto ou provedor nesta etapa.
3. Propor matriz de triagem e aprofundamento com os mesmos casos por candidato, ordem balanceada, sementes, repetições, versão e hashes fixados antes de observar resultados. Separar treino, triagem e confirmação. Usar apenas casos públicos ou sintéticos no ensaio. Nunca acessar bateria, votos, pareceres privados, reservados ou saves oficiais. Incluir negação, condição, correferência, alvo ambíguo, duas etapas, compra, missão e combate. Diferenciar falha do modelo, do servidor, do avaliador e do provedor.
4. Entregar plano de custo por fase e total, com número de chamadas, estimativa e reserva conservadora em USD, incluindo pior caso. Nenhum teto presumido. Simular limites por chamada, candidato e rodada, persistência, concorrência, interrupção e retomada sem duplicação, ausência de recibo, excesso, preço desconhecido e falha de rede. Sem fallback, retry ou gasto automático. CLI de preparação e ensaio com MockProvider, bloqueada para tráfego pago. Nenhum segredo, prompt privado ou log bruto no Git.
5. Definir antes da execução critérios de corte e desempate, interrupção por erro crítico confirmado, denominadores, casos não executados e tratamento de dúvidas. Relatar intenção, referências, autonomia, efeitos, decisões extras, dano, resposta, falhas, latência mediana e p95, tokens e custo por interação útil. Mostrar contagens e incerteza de amostras pequenas. Auditar por amostra aprovações automáticas e revisar humanamente todos os riscos e referências dos finalistas. Sem depender da correção paralela. Se mudar o avaliador, separar versões e reavaliar o mesmo conjunto de saídas de todos os candidatos antes de comparar.
6. Entregar relatório simulado, comandos reproduzíveis, testes focados, suítes núcleo e legado, demonstração e ciclo. Resumir no PR a decisão solicitada a Lucas sobre lista, matriz, tarifas e teto. Parar antes de chamadas reais. Sem PLAY.01, integração narrativa ou nova homologação.
