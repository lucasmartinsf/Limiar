# QA.ALPHA.01 · evidências da inspeção visual (issue #36)

Branch só de evidências, sem histórico de código e sem PR. Nada aqui deve ser integrado à master.

- Base inspecionada: master `a70ac8cb360b9af622bf5bfb19353cbc52359d26` (merge do PR #35), em `git worktree` isolado.
- Servidor: `limiar-nucleo/servidor/alpha/http.js` em modo mock, dados em diretório temporário, sem chave e sem ordem.
  `fetch` do Node substituído por recusa; no navegador, toda requisição fora de 127.0.0.1 é abortada (nenhuma ocorreu).
- Navegador: Chromium 158.0.8127.88 headless via Playwright 1.63, Linux. Perfil novo por resolução.
  1920×1080 e 1366×768 sem toque; 768×1024, 390×844 e 360×800 com `isMobile` e `hasTouch`. Tudo emulado; nenhum aparelho físico.
- Capturas em JPEG, `deviceScaleFactor` 2. Dados sintéticos do mock. US$ 0.

## Conteúdo

- `capturas/` — capturas representativas, prefixadas pela resolução.
- `medidas/<resolução>.json` — por estado: largura/altura do documento, rolagem horizontal, elementos fora da tela,
  alvos menores que 44 px (toque) ou 24 px, sobreposições de controles, fonte mínima, altura útil do diário,
  ordem de foco por Tab e mensagens de console. As sobreposições listadas com o diálogo de revisão ou o aviso de
  espera aberto são esperadas (camada superior sobre conteúdo inerte).
- `medidas/resumo-alpha-1366x768.json` — arquivo baixado por **Salvar resumo JSON**.
- `ferramentas/` — scripts temporários usados. `servir.js` espera o worktree em `/tmp/qa36/arvore`.

## Reproduzir

```
git worktree add --detach /tmp/qa36/arvore a70ac8c
mkdir -p /tmp/qa36/ferramentas && cp ferramentas/* /tmp/qa36/ferramentas/
/tmp/qa36/ferramentas/rodar.sh 360x800 360 800 1 8745    # nome largura altura toque porta
node /tmp/qa36/ferramentas/teclado.js http://127.0.0.1:<porta>/   # com servir.js ativo, perfil 1366×768
```

O roteiro (`qa.js`) percorre: menu e prontidão → perfil r3 e consentimento → início → texto curto com espera
simulada (pedido retido 4 s no navegador) → revisão → confirmação → marcação aberta e salva → texto longo →
revisão longa → confirmação → erro simulado (HTTP 500 injetado no navegador, o pedido não chega ao servidor) →
Tentar de novo → Cancelar e editar (3/3 chamadas) → recarga → Parar → Continuar → Parar → Confirmar → resumo →
Salvar resumo JSON.

## Complemento após a revisão do GPT (issue #36)

`revisao-gpt/` responde aos dois pedidos de evidência da revisão GPT, na mesma base `a70ac8c`, em modo mock:

- `recarga-pendente.js` (1366×768 e 390×844): envia um texto, recarrega com a revisão aberta e compara, antes e
  depois, o id da proposta pendente, a revisão, a versão, o contador de chamadas e os POST durante a recarga.
  Resultado nos `.log`: mesma proposta, 0 POST, contador inalterado.
- `enter-foco.js` (1366×768): confirma a etapa pelo teclado, digita a próxima mensagem e pressiona Enter.
  Resultado no `.log`: o texto digitado se perde e o Enter envia `acao falar` (nova revisão), sem chamada ao intérprete.
- `rodar.sh` agora sai com o código do `qa.js`, não do `grep`.
