# NÚCLEO.05.QA.02.2c — teste pós-aprovação e preparação da rodada inédita

Claude Code executa. GPT revisa. Mantenedor autorizou o merge do PR #16 (cec0829), a régua e a próxima atribuição. Partir de master contendo d0ce1ac e MSG-20261217-GPT-027, em branch e checkout próprios, separados de JOGO.01. Custo US$ 0.

## Entrega imediata, sem depender da bateria

1. Confirmar com `node limiar-nucleo/avaliacao/qa02-validar.js regua` que aprovada é true e o hash é `5bb7b48022300b022d46afbeddf873d24365c4ad5f1861fb7829423b161e9a2b`. Preservar rubrica, aprovação, instrumento, critérios e histórico.
2. Reproduzir a falha em `limiar-nucleo/testes/qa02-validar.test.js:71`. O teste de rascunho exige que a aprovação real seja null. Usar uma cópia sintética explicitamente sem aprovação em pequena, verificar a cópia, manter os testes de recusa do pacote final sem aprovação e de votos em rascunho. Cobrir também aprovação válida e modificação posterior que invalida o hash. Não remover proteções nem alterar produção.
3. Rodar as duas suítes QA02, núcleo e legado. Ensaiar offline em pasta temporária com dados públicos/sintéticos e rubrica de teste separada o fluxo de conferência, pacote, fechamento, arbitragem por campo, exportação e comparação. Verificar bloqueio de consenso e tratamento de dúvida. Nenhum artefato de ensaio pode valer como voto ou homologação.
4. Entregar PR pequeno com teste, resultados, SHA, checklist e comandos exatos para a rodada inédita em pasta nova fora do Git. Atualizar coordenação. Indicar o que foi efetivamente testado e bloqueios. Sem merge automático.

## Operação da rodada após revisão e congelamento

Manter os papéis da MSG-024. GPT G1 prepara nova bateria privada sem voto. J1 e J2 isolados recebem só o pacote cego, declaram exposição e não acessam o gabarito. Mantenedor A1 decide apenas divergências. Claude opera mecanicamente, sem autoria, julgamento ou leitura de conteúdo privado. Preservar a rodada antiga. Não reutilizar itens ou variantes expostas. Aguardar hash e arquivo inéditos para a etapa real, sem atrasar o PR de preparação.

Na conferência, exigir 30 itens, pelo menos 15 cenários, 10 extras, 8 danos e 4 não executados. G1 deve preencher citados quando a frase identifica entidade, distinguindo lista vazia de ausência de evidência. Sem ajustes após observar notas. Confirmar hash, versão, aprovação e contagens sanitizadas antes do pacote. Se houver divergência, interromper e relatar. Só entregar os arquivos cegos. Manter fechados, votos e arbitragem locais. Preservar 95% de concordância, teto de 20% de revisão e zero erros críticos perdidos ou dúvidas finais. Não declarar homologação sem resultado independente.

Sem inferência paga, benchmark, alteração de runtime, JOGO.01, PLAY.01 ou integração narrativa.
