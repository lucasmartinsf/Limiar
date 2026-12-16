# NÚCLEO.05.RESP.01 — Esclarecimentos determinísticos

Executor: Claude Code. Revisor: GPT. Mantenedor autorizou merge do PR #10 e atribuição da próxima tarefa em 2026-12-16. Base integrada: `4a391205f87a223aebd4f86c7278a67c0dd8556c`.

## Dependência obrigatória: concluir a etapa QA antes de mudar o servidor

A ferramenta de QA foi integrada, não o avaliador homologado. Consultar [NÚCLEO.05.QA](NUCLEO.05.QA.md), [guia](../../limiar-nucleo/docs/HOMOLOGACAO-QA.md) e [revalidação/parecer GPT](https://github.com/lucasmartinsf/Limiar/pull/10#pullrequestreview-6373608096).

- Primeiro ajudar o mantenedor com checklist e comandos de QA: confirmar a régua `rubrica-qa.2 / gate-qa.2`, hash `1dc9971e3c084c15e38056935b9182ef5fd14e4c8febfa0450a89df38daea954`; a aprovação explícita do gate pelo mantenedor e a designação dos julgadores/árbitro são pendentes, não inferir da autorização de merge.
- Após aprovação, registrar a autorização conforme o guia, sem alterar parâmetros silenciosamente. Gerar e preservar os dois pacotes cegos a partir do checkpoint histórico, com hashes, replay público e reservado. O mantenedor executa localmente o reservado; Claude não abre seu conteúdo, mapa, votos ou evidências privadas. Apenas contagens sanitizadas podem ser compartilhadas. Não abrir notas automáticas antes do fechamento.
- Dois julgadores independentes por conjunto, ao menos um sem autoria e preferencialmente sem exposição; declarar autoria/exposição do GPT. Árbitro distinto por padrão. Mantenedor designa as pessoas/agentes. Votos, arbitragem e consolidação precisam de execução efetiva e revisão; não declarar homologação por testes simulados. Material sinalizado apenas como dúvida deve ser adjudicado e reportado separadamente.
- Enquanto o gate/pacotes/votos estiverem pendentes, escopo autorizado é preparação consultiva de RESP.01 e apoio à QA (sem ler reservados, sem alterar gameplay/contratos). Entregar plano mínimo, pontos de código, regressões e checklist, reportar bloqueios. Não iniciar mudança do servidor antes de preservados os pacotes e encerrada a QA com decisão do mantenedor. QA pode terminar reprovada; isso não impede RESP.01 após registro da conclusão. Não alterar o instrumento histórico para obter aprovação.

## Implementação de RESP.01 após a dependência

Objetivo: melhorar resposta de esclarecimento com o estado visível, sem outra inferência e sem redesign do contrato. Referência: [parecer Claude](../reviews/824d1f5-claude.md), proposta GPT e resposta no PR #10.

1. Inspecionar `limiar-nucleo/nucleo/jogada.js` (`consultar`, `resolver`, proposta aberta, condicionada) e `nucleo/etapas.js`. Identificar caminho ativo e delimitar mudança; manter `intencoes.js` e caminho histórico das 216 avaliações oficiais intactos.
2. Quando houver proposta aberta, esclarecer os termos reais e o que falta decidir, usando somente dados oficiais já exibidos/visíveis. Não renovar, invalidar, confirmar, alterar preço, aceitar ou cobrar a proposta por pedir esclarecimento.
3. Sem proposta aberta, orientar pelo contexto relevante: candidatos ambíguos, teste pendente, saídas, ofertas ou alvos conhecidos, respeitando a cena e o conhecimento individual. Se não houver informação suficiente, solicitar esclarecimento sem escolher pelo jogador. Não listar opções irrelevantes ou inferir intenção pela frase.
4. Não reproduzir texto livre não confiável de `detalhe`, revelar estado privado, avaliar condições desconhecidas ou transformar perguntas/hipóteses em ações. Nenhuma mudança de estado apenas por responder. Preservar consentimento comercial e demais invariantes.
5. Preferir patch determinístico pequeno. Motivos estruturados só se demonstrada necessidade concreta, com compatibilidade e documentação. Não criar R4, compactar contexto, alterar prompts, integrar provedor pago ou narrador nesta tarefa.
6. Testes de regressão: proposta aberta com termos e preço; esclarecimento sem efeito/renovação/cobrança; múltiplos candidatos; sem candidatos; cena/combate/teste pendente; alvo desconhecido e privacidade; preservação de resposta histórica e consentimento. Demonstrar melhoria com fixtures públicas e sintéticas, não abrir reservados nem ajustar por seu conteúdo. Executar suítes núcleo e legado, demonstração, ciclo e testes históricos conforme AGENTS.md.
7. Preservar `r3b.2`, corpus/manifests e resultados R3.C/D. Alterações de texto podem romper expectativas antigas: reportar diferenças sem modificar o gabarito histórico nem reivindicar ganho de IA. Nova régua e novos casos em QA.02; replay histórico em checkout do checkpoint integrado desta QA. Entregar PR em branch própria, com testes reais, limitações e revisão GPT; não fazer merge próprio.

## Direção do roadmap (proposta conciliada)

QA → RESP.01 → QA.02 (corrigir/revalidar avaliador) → JOGO.01 (rota paga experimental, proteções e orçamento durável, teste simulado) → PLAY.01 (descartável, prévia e consentimento para toda ação mutável) → benchmark econômico de 10 modelos → playtest final → NÚCLEO.06. R4 e CTX.01 adiadas até evidência de gargalo. Benchmark de 432 chamadas é planejamento preliminar, não autorização. Etapas posteriores exigem autorização própria; nenhuma inferência paga nesta atribuição.
