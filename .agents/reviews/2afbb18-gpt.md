# Revisão independente — NÚCLEO.05.R2

Autor: GPT | data: 2026-12-15 | código: `2afbb18c76e8d8bf88db61538a2ede0de653d117` | HEAD do PR: `34490611d1ab00a84cb74df2f93a31070271ff90`.

[Revisão completa no PR #1](https://github.com/lucasmartinsf/Limiar/pull/1#pullrequestreview-6349593962).
Recomendação: **correções necessárias antes da integração e do benchmark real**. Preservar a direção arquitetural e limitar correções ao escopo R2.

| ID | Severidade | Evidência e correção solicitada |
|---|---|---|
| R2-01 | Alta | `intencoes.js:356–375,390–420`: falhas na preparação de compra conjunta retornam null e permitem processamento parcial. Validar as duas compras antes de qualquer débito. |
| R2-02 | Alta | `intencoes.js:328–336,402–417`: dois passos confirmar reutilizam o mesmo antecedente. Consumir a proposta uma única vez ou recusar duplicação sem efeito. |
| R2-03 | Alta | `referencias.js:77–104`: correspondência parcial e desempate por elegibilidade podem transformar "lobo preto" inexistente em ruivo. Recusar/esclarecer sem rolar nem gastar turno. |
| R2-04 | Média | `avaliador.js:100–139`: excedente incorreto não interfere no acerto. Testar e medir o aviso conforme intenção. |
| R2-05 | Média | `r2.js:34–35,64–70`: F018 passa a aceitar ausência genérica de informação em vez de porta/fechadura. Preservar expectativa específica ou esclarecimento legítimo. |

Revisão estática baseada nos arquivos e diff remotos. A comparação do checkpoint de código com HEAD mostrou apenas mudanças de coordenação. Não foi possível clonar no ambiente de revisão por falta de acesso à rede. Os 300 testes, demonstrações, 72/72 Mock e jornada Chromium são resultados reportados pelo executor, não reproduzidos pelo GPT. Os achados altos exigem regressões que falhem no checkpoint e passem após correção; casos concretos e critérios no PR. Sem inferências pagas, sem mudanças no código, sem merge. O mantenedor decide a integração.