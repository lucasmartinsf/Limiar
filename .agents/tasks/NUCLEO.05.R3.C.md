# NÚCLEO.05.R3.C — Preparação da triagem

Mantenedor autorizou merge da R3.B e início da preparação em 2026-12-16. Base: `f8946bf`, instrumento `r3b.2`. Autorização financeira da triagem registrada abaixo em 2026-12-16.

## Compromisso do conjunto reservado

- Autor: GPT (revisor independente do autor do contrato).
- 16 casos candidatos R01–R16, distribuição idêntica por categoria à triagem, novas situações e frases; inclui condições de fala, modo de ataque, proposta composta, cancelamento e histórico após Desfazer.
- Arquivo privado: `limiar-r3-reservado.json`, 30.203 bytes UTF-8/LF. SHA-256 dos bytes: `967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892`.
- Estado: **homologado offline pelo mantenedor**. Terminal reportou geração de `r3-manifesto-reservado.json` após ensaio nas quatro configurações. GPT verificou em `9a7b7f3` o hash original, IDs R01–R16, versão r3b.2 e igualdade do hash do instrumento e das instruções com manifesto público; não reexecutou o ensaio localmente.
- Manter o arquivo fora do Git e não o entregar ao autor da instrução antes da seleção. Não publicar frases, roteiros ou referências. Somente o mantenedor/revisor independente deve ensaiar.
- Antes de qualquer envio real: executar, a partir da raiz do checkout sincronizado, `node limiar-nucleo/avaliacao/experimento-r3.js --congelar --reservado data/ai_lab/limiar-r3-reservado.json --hash 967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892`.
- Se falhar, informar ao revisor apenas IDs e evidência mínima; corrigir somente antes da triagem, com novo hash, versão de compromisso rastreável e novo ensaio. Se passar, versionar exclusivamente `limiar-nucleo/dados/avaliacao/r3-manifesto-reservado.json` (só hashes e metadados); verificar hash e árvore limpa. Não alterar contrato/expectativas após primeiro envio real.

## Preflight e autorização da triagem

- Conferir master, manifesto público e reservado, versão de módulos e testes offline. Cotar pela CLI sem `--executar`, modelo GPT-5.1, endpoint openai/flex, 16 casos x quatro configurações = 64 requisições.
- Reportar compatibilidade real de schema, reasoning low e limite 1024, tarifas atuais, reserva máxima por requisição, teto necessário e condições de interrupção. As três primeiras configurações omitem reasoning (default do provedor); a quarta altera reasoning e max_tokens.
- Solicitar autorização financeira específica, sem assumir teto sugerido de US$ 0,30. Só depois executar etapa paga; uma instância de orçamento, sem retry/fallback, preservar parciais e logs privados. Manter critérios do instrumento r3b.2. Até dois finalistas, dúvidas de classificação e custo que afetam vagas submetidas ao mantenedor.
- A confirmação com os reservados terá autorização separada; não iniciar 06, promover R3 ou modificar gameplay.


## Execução autorizada — 2026-12-16

Executor: Claude Code. Revisor: GPT. Base de atribuição: `9a7b7f3`. Mantenedor autorizou explicitamente o teto de **US$ 0,30** após apresentar a cotação real. Uma única bateria de até 64 requisições; sem autorização para repetição, ampliação de teto, chamadas adicionais ou confirmação dos finalistas.

Cotação reportada pelo mantenedor: GPT-5.1, endpoint `openai/flex`, 64 chamadas. Reservas de US$ 0,17128 para cada chamada das três primeiras configurações, US$ 0,17512 para a quarta; soma sem liberações US$ 11,02336. A estimativa de US$ 0,10 deriva da simulação e histórico, não é garantia. Teto inclui reservas retidas; o executor pode interromper antes das 64 chamadas. Não relaxar proteção financeira.

1. Sincronizar master em checkout limpo, conferir SHA, manifesto público e existência/compromisso do manifesto reservado (somente metadados). Não abrir o arquivo privado reservado, não executar seu ensaio, não transmitir seu conteúdo. A execução da triagem usa somente E01–E16.
2. Conferir ambiente, credencial existente sem exibi-la, versão Node, ausência de alterações rastreadas, ensaio público offline e cotação atual sem `--executar`. Confirmar quatro configurações, mesmo endpoint, schema e suporte a reasoning low. Se houver alteração material de tarifa/configuração, credencial ausente, divergência ou bloqueio, reportar e não gastar.
3. Uma única execução, em destino novo e ignorado pelo Git, a partir da raiz:

```powershell
node limiar-nucleo/avaliacao/experimento-r3.js --etapa triagem --modelo openai/gpt-5.1 --endpoint openai/flex --usd 0.30 --destino data/ai_lab/nucleo-05r3c/triagem-20261216 --executar
```

Se o destino já existir, não tentar outro para repetir a bateria: conferir os registros e reportar. Não contornar limites de ambiente, substituir modelo, alterar defaults, editar prompts, casos, manifesto, instrumento ou engine. Não executar sondas pagas adicionais. Qualquer falha de preflight impede envio; falha durante execução preserva parciais, sem retry, sem reiniciar orçamento e sem completar manualmente a bateria.

4. Entregar relatório por configuração com chamadas planejadas/enviadas/avaliadas/rejeitadas/técnicas, cinco dimensões e acertos integrais, IDs de materiais/dúvidas/riscos/falhas, tokens (incluindo reasoning observado), latência e custo efetivo/estimado/desconhecido, reservas e total financeiro (confirmado, retido, comprometido, pico, restante, bloqueio). Registrar SHA, hash do manifesto público, versão e hashes de módulos, rota efetiva disponível, motivo de interrupção e localização local dos registros. Preservar eventos.jsonl, resultados.jsonl e resumo.json fora do Git. Se o custo ou a classificação impedir seleção, não adjudicar por conta própria. A seleção automática é somente proposta de até dois finalistas, sujeita à revisão.
5. Atualizar STATUS/HANDOFF/INBOX com resultados sanitizados, publicar checkpoint de documentação sem respostas brutas ou casos privados, aguardar revisão GPT. Não iniciar R3.D, aprovação operacional, promoção de configuração ou 06. Nenhum novo gasto autorizado por esta entrega.
