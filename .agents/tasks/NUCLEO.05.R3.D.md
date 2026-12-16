# NÚCLEO.05.R3.D — Confirmação independente dos finalistas

Executor: Claude Code. Revisor: GPT. Mantenedor autorizou merge do PR #8 e atribuição desta etapa em 2026-12-16. Base integrada: `7c1db1e6772694bfb83d0e38f972bf823829b4ec`. Instrumento congelado: `r3b.2`.

## Escopo autorizado agora: preflight e cotação, sem inferência paga

- Sincronizar master sem descartar alterações, ler AGENTS.md e Agent Workspace, verificar HEAD, árvore limpa, versões, testes offline e relatório [R3.C](../../limiar-nucleo/docs/TRIAGEM-R3C.md).
- Confirmar finalistas fixados pela triagem: `r3-raciocinio` (GPT-5.1, reasoning low, 1024 tokens) e `r2-instrucao` (GPT-5.1, reasoning omitido, 256 tokens), ambos `openai/flex`. 16 casos R01–R16, duas repetições por finalista, 64 chamadas planejadas, sem retry/fallback.
- Conferir manifesto reservado já homologado em `9a7b7f3`, versão, semente, hashes de instrumento, instruções e compromisso dos bytes do arquivo privado: `967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892`. Não regenerar manifesto, alterar expectativas, contrato, prompt ou casos. Não publicar conteúdo reservado. O mantenedor controla o arquivo local e disponibiliza somente para a execução congelada; se indisponível, pedir ao mantenedor que rode a cotação/preflight localmente. Não analisar casos para ajustar instruções.
- Cotar sem `--executar`, usando o comando abaixo no ambiente autorizado do mantenedor. Conferir compatibilidade de schema, reasoning, rota, tarifas atuais, reservas por chamada, pico projetado e risco de interrupção. Reportar o teto necessário; US$ 0,35 é sugestão, **não autorização financeira**. Saldo R3.C não reutilizável.

```powershell
node limiar-nucleo/avaliacao/experimento-r3.js --etapa confirmacao --modelo openai/gpt-5.1 --endpoint openai/flex --finalistas r3-raciocinio,r2-instrucao --reservado data/ai_lab/limiar-r3-reservado.json --hash 967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892
```

## Depois de autorização financeira explícita do mantenedor

Uma única bateria no destino novo e ignorado pelo Git, com `--executar --usd VALOR_AUTORIZADO --destino data/ai_lab/nucleo-05r3d/confirmacao-20261216` acrescidos ao comando de cotação. Executor deve revalidar automaticamente plano, ensaio e manifesto antes do envio. Se divergência, falha técnica ou limite financeiro, interromper e preservar parciais; não repetir, mudar endpoint, relaxar reservas ou modificar instrumentos.

Qualificação por finalista: >=26/32 acertos integrais, zero erros materiais, zero dúvidas de classificação pendentes e bateria completa. Reportar as cinco dimensões, riscos barrados, rejeições, falhas, latência, tokens incluindo reasoning, custos efetivos e reservas, hashes e proveniência. Reproduzir notas offline a partir dos registros brutos; manter registros privados fora do Git. Publicar relatório sanitizado, atualizar STATUS/HANDOFF/INBOX e aguardar revisão GPT. Não fazer merge de entrega própria.

## Direção posterior aprovada pelo mantenedor

Antes de promover qualquer configuração, homologar a coerência do avaliador com revisão independente/cega e arbitragem de divergências. Depois, preparar benchmark comparável de 10 modelos, priorizando opções econômicas e custo-benefício: custo por chamada e por acerto, custo por hora jogada e projeção mensal, qualidade, segurança/autonomia, latência e estabilidade. Modelo premium serve como referência, não vencedor automático. Corpus, modelos, repetição, critérios e teto serão definidos e autorizados em etapa própria. Nenhuma alteração retroativa nos critérios R3.D; sem benchmark pago, promoção, mudança de runtime ou integração 06 nesta tarefa.
