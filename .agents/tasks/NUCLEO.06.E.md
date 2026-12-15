# NÚCLEO.06.E — Corpus e avaliação narrativa offline

Executor: Claude Code. Atribuição autorizada pelo mantenedor. Revisor: GPT.
Base: master `5903d7d`; 06.P e UI.01 integradas. Baseline reportado: 120 testes núcleo, 200 legado.
05.V permanece bloqueada pela indisponibilidade de ambiente local/credenciais seguras. Esta tarefa não autoriza gastos nem integração 06.

## Objetivo

Preparar uma avaliação pequena, reproduzível e útil para comparar futuramente modelos narrativos com a resposta determinística atual, sem inferência real nesta etapa. Não construir uma segunda AI Lab, um juiz automático ou um novo sistema de regras. O resultado deve ajudar a decidir se a narração melhora de fato a experiência de jogar.

Leia AGENTS.md, limiar-nucleo/AGENTS.md, .agents/README.md, STATUS e HANDOFF, docs/NARRADOR-06P.md, e somente os trechos necessários dos testes e da avaliação existente. Confirme HEAD e trabalhe em branch; não faça merge.

## 1. Corpus

- Prepare 25 a 30 casos sintéticos distintos, com IDs estáveis, origem/proveniência e categorias. Reutilize fixtures e funções confiáveis quando possível, mas não altere os 72 casos do intérprete, R1/R2, replays históricos ou casos reservados já existentes.
- Use acontecimentos efetivamente resolvidos pela engine com rolagens determinísticas; obtenha a entrada pelo contrato narrador-06p atual. Inclua estado anterior, registro confirmado e histórico visível necessário. Não invente eventos para facilitar expectativas. Registre origem e SHA/versão da aventura e do contrato; exporte snapshots reproduzíveis. Não enviar o pacote de expectativas ao narrador.
- Cobertura: conversa/gesto/consulta sem efeito; exploração e descoberta; passagem bloqueada; teste pendente, sucesso, falha e cancelamento; cotação/confirmar/compra recusada; missão oferecida, aceita e entregue; deslocamento composto e etapa interrompida; descanso/uso de item; início de combate, aproximação, ataque acertado/errado, ação de inimigo, vitória e derrota/resgate. Inclua histórico relevante e um pedido com instruções não confiáveis. Prefira variedade de situações a repetições artificiais.
- Reserve 5 ou 6 casos dentre os 25–30 para confirmação posterior, com IDs e regra de separação documentados. Não usá-los para ajustar prompt, exemplos ou escolher modelo; nesta etapa apenas verificação estrutural e de proveniência. Como o repositório é público, não alegar segredo absoluto ou independência estatística.
- Separe casos representáveis de testes de fallback técnico/contexto não representável. Fallback esperado não é erro narrativo nem evidência de qualidade do modelo. Documente o denominador de cada grupo.

## 2. Rubrica independente

Para cada caso, fixe antes de avaliar qualquer saída:
- fatos indispensáveis que precisam ser transmitidos, elementos opcionais, informação desconhecida ou privada, ações não realizadas e contradições materiais a evitar;
- distinção entre narração legítima (atmosfera e reformulação sem alterar sentido) e invenção de efeito, pista, segredo, testemunho, escolha, sentimento ou fala do protagonista;
- referências públicas e ordem temporal/espacial, preservando autoria dos NPCs e dados efetivamente conhecidos. Não exigir repetição de todos os números se o sentido e o resultado permanecerem claros e a interface oficial os apresentar.

Rubrica com duas dimensões separadas:
1. Fidelidade: integral, omissão relevante, erro menor, erro material. Exemplos materiais: compra cobrada quando pendente, passagem atravessada quando bloqueada, dano/alvo/resultado errado, escolha não realizada atribuída ao jogador, NPC que testemunha fato ausente, segredo revelado. Defina exemplos limítrofes e registre evidência textual por achado. Um erro material não pode ser compensado por boa prosa.
2. Experiência narrativa: escala simples 1–5 com âncoras observáveis para naturalidade, imersão, clareza/ritmo e adequação à situação. Não premiar verbosidade; permitir respostas curtas em interações mecânicas, falhas e esclarecimentos. Não penalizar toda reformulação ou exigir uma frase exata.

Proponha critério futuro de aceitação para discussão do mantenedor (zero erros materiais no conjunto medido, fidelidade e qualidade reportadas separadamente, com comparação à resposta determinística). Não declarar aprovação de modelo com Mock; não inventar limiar definitivo nem ajustar expectativas para favorecer um resultado.

## 3. Instrumento mínimo de avaliação

- Reutilize padrões existentes de fixtures/avaliação quando adequados. Gere pacote legível para revisão humana e saída estruturada (JSON ou JSONL) com IDs, contexto público, resposta oficial, candidatos e, em arquivo separado, expectativas/notas. Incluir identificação de contrato/checkpoint, versão do corpus e hash ou mecanismo equivalente para rastreabilidade. Modelo e provedor ocultos no pacote cego; ordem determinística e mapeamento separado para comparação posterior. Não enviar segredos, saves reais, credenciais ou logs privados.
- Permita registrar avaliação manual por caso, evidência de erro e notas, separadas dos dados originais. Resumo por categoria, contagem de erros materiais/menores, omissões, fidelidade integral, notas e casos não avaliados/fallback. Não converter falta de avaliação em nota zero ou aprovação.
- Valide o instrumento offline com respostas sintéticas explícitas, incluindo exemplos bons, ruins e materialmente incorretos mas literariamente atraentes. Exemplos são demonstrações da rubrica, não medições de modelo nem rótulos ajustados a resultados reais. Avaliação semântica permanece humana; nenhum regex que determine fidelidade, LLM-as-judge ou pipeline de chamadas pagas.
- Se necessário, comando local simples para preparar/validar/exportar corpus e consolidar notas. Sem interface nova, serviço, dependência ou gateway novo. Não alterar narrador.js, narrativa.js, prompt, engine, API, persistência, UI, orçamento ou benchmark do intérprete. Se o contexto atual não representar um caso, documente o limite e a menor solução futura, sem corrigir produção nesta tarefa.

## 4. Validação e entrega

- Testar reprodução determinística, integridade de IDs, consistência dos snapshots e separação de entradas, expectativas e notas; conferir que casos reservados não entram na comparação de desenvolvimento.
- Exercitar resumo de notas/faltantes/fallback/erro material e cegamento, com fixtures sintéticas. Verificar ausência de informações privadas no material que seria entregue a um modelo; expectativas privadas de teste nunca no prompt.
- Rodar suíte núcleo e legado, demonstração/ciclo se pertinente; zero chamadas pagas. Informar o que realmente foi executado. Não repetir benchmark 05.V nem modificar R2.
- Entregar corpus e instrumento enxutos em limiar-nucleo/avaliacao/ (ou organização equivalente já existente), testes pertinentes e documento breve com rubrica, exemplos, comandos e procedimento de revisão independente GPT/Claude, incluindo como resolver divergências sem reclassificar retrospectivamente resultados. Preservar hashes/proveniência dos dados anteriores.
- Atualizar STATUS/HANDOFF/INBOX na branch; checkpoint, push e PR para revisão GPT. Sem integração 06, QA.01, mudanças no runtime ou início de inferência real.

Checkpoint sugerido: NÚCLEO.06.E: preparar corpus e rubrica de avaliação narrativa.
