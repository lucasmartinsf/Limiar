# Passagem de contexto

## NÚCLEO.QA.01 — exportação de diagnóstico de sessões

Tarefa: [NÚCLEO.QA.01](tasks/NUCLEO.QA.01.md) | autor: Claude Code | base: `d8baea1` (06.E integrada em `a5d18a9`) | checkpoint de código: `d3ce173` | branch: `claude/project-thread-btmsx6`.

- Alterações: só arquivos novos e documentação. `servidor/diagnostico.js` (CLI `listar` e `exportar`), `testes/diagnostico.test.js`, [DIAGNOSTICO-QA01.md](../limiar-nucleo/docs/DIAGNOSTICO-QA01.md) e uma referência em README e MODELO. Engine, HTTP, persistência, interface, intérprete, narrador, gateway, orçamento, corpus e legado intocados; `.gitignore` não precisou mudar (`armazenamento/` já ignorado).
- Decisões:
  - Leitura por `arquivos.ler` e validação por `criarServico().carregar` (mesmo `verificar` do servidor), com conferência da revisão entre as duas leituras. Nada é gravado no save. Erros viram mensagens curtas, sem conteúdo, caminho ou stack.
  - Relatório `diagnostico-qa01.1` por allowlist: cabeçalho, resumo reconciliável, linha do tempo com IDs locais `O001…`, estado final público, narrador indisponível e métricas. Markdown derivado do mesmo objeto.
  - Efeitos públicos: local, descoberta, moedas, inventário, equipamento, PV de Lia, fôlego, missão, relógio, hospedagem, pendência, início/fim/turno de combate, economia, aproximação e alvo de dano (sem valor). Flags, atitudes, NPCs, encontros, PV/dano de inimigos, faces não exibidas, semente e contador ficam fora. Rolagem aparece só como booleano.
  - IDs de conteúdo só quando pertencem à aventura e já foram revelados na campanha; senão `[omitido]`.
  - Textos livres (pedido, texto exibido, referências da proposta) só com `--texto`, com aviso no arquivo e no terminal.
  - Correlação de registros só pelo ID de operação de uma entrada de texto do diário. Linhas fora do diário ou de botão/criação/Desfazer são contadas sem conteúdo. Mais de um `OK` na mesma operação é ambíguo e sai do agregado. Duplicatas idênticas geram faixa de tentativas. Custos efetivo, estimado e reservado separados; soma `null` sem valor conhecido; agregado declarado como parcial.
  - Saída só em `<armazenamento>/diagnosticos/`, com `wx`, nome validado e remoção do par parcial em falha. UTF-16 com BOM (Windows PowerShell 5.1) aceito no arquivo de registros.
- Verificação em `d3ce173`: 137/137 no núcleo (134 + 3 novos), 200/200 no legado, demonstração e ciclo concluídos, `narrativa-avaliacao.js validar` reproduziu o corpus (`20bcf319…`). Os testes novos jogam uma sessão sintética pelo HTTP real com MockProvider (botão, texto sem efeito, composta interrompida, persuasão e rolagem, suborno, compra com termos, Desfazer com alvo e oculta, combate, repetição idempotente), conferem contagens, ordem, etapas, efeitos e vínculos com o diário e a visão pública, bytes do save antes e depois, ausência de chamadas ao modelo, reexportação idêntica, sentinelas de privacidade nos dois modos, registros parciais, malformados, de outra campanha, falha sem commit, duplicatas, ambiguidade, custo desconhecido e estimado, e a CLI (ID/caminho inválido, inexistente, corrompido, integridade alterada, aventura incompatível, sobrescrita, argumento desconhecido, ausência de rota HTTP). Zero inferências pagas.
- Limitações: os registros do intérprete não têm ID de campanha, então uma falha sem commit desta campanha não é atribuível e um ID repetido em outra campanha só é detectado quando gera mais de um `OK` ou cai numa operação que não é texto. Erros HTTP, cache de propostas, tempo de sessão e latência de botões não existem nos dados atuais (documentado como lacuna). Ofertas são tratadas como reveladas quando o NPC vendedor é conhecido. Não foi validado com playtest real nem com modelo local.
- Próximo passo: revisão GPT do PR. 05.V e integração 06 seguem bloqueadas.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo. Substitua o resumo atual quando houver nova entrega; não cole conversas inteiras.
