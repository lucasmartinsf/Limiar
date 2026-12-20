# ALPHA.FIX.01 · evidências da [#39](https://github.com/lucasmartinsf/Limiar/issues/39)

Chrome headless 160.0.8195.44 no Windows, Node 26.15.0, perfil novo e mock local.
As capturas comparam a base `56f9e6f` e a correção usando o mesmo ensaio e dados sintéticos.
As dimensões móveis simulam a área de visualização, sem teclado virtual ou aparelho físico.

| Área | Diário | Histórico | Espera | Erro |
|---|---|---|---|---|
| 1366 × 768 | [antes](antes/diario-1366.jpg) · [depois](depois/diario-1366.jpg) | [antes](antes/historico-1366.jpg) · [depois](depois/historico-1366.jpg) | [antes](antes/espera-1366.jpg) · [depois](depois/espera-1366.jpg) | [antes](antes/erro-1366.jpg) · [depois](depois/erro-1366.jpg) |
| 390 × 844 | [antes](antes/diario-390.jpg) · [depois](depois/diario-390.jpg) | [antes](antes/historico-390.jpg) · [depois](depois/historico-390.jpg) | [antes](antes/espera-390.jpg) · [depois](depois/espera-390.jpg) | [antes](antes/erro-390.jpg) · [depois](depois/erro-390.jpg) |
| 360 × 800 | [antes](antes/diario-360.jpg) · [depois](depois/diario-360.jpg) | [antes](antes/historico-360.jpg) · [depois](depois/historico-360.jpg) | [antes](antes/espera-360.jpg) · [depois](depois/espera-360.jpg) | [antes](antes/erro-360.jpg) · [depois](depois/erro-360.jpg) |

Após marcar a saudação, o teste envia uma fala de 494 caracteres após remover o espaço final e confirma o esclarecimento.
Posições em pixels, relativas à borda superior do diário, arredondadas.

| Largura | Altura útil | Início antes | Início depois | Fim depois |
|---:|---:|---:|---:|---:|
| 1366 | 232 | 271 | 56 | 212 |
| 390 | 444 | 416 | 242 | 430 |
| 360 | 400 | 461 | 198 | 386 |

O botão **Fim** fica no cabeçalho quando há histórico abaixo. Uma sonda separada amplia o texto
somente no DOM para testar o início de uma resposta maior que a janela. A espera retém o mock e
o erro usa uma resposta inválida. O ensaio confere largura, posição, foco e acesso à parada.

## Reproduzir

Na raiz, com um Chromium instalado e uma pasta de saída opcional fora do projeto, execute

```powershell
$chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe"
node limiar-nucleo/testes/alpha-fix01-navegador.js $chrome "$env:TEMP/alpha-fix-capturas"
```

Para comparar, copie apenas o arquivo desse teste para o mesmo caminho em uma cópia descartável
de `56f9e6f` e escolha outra pasta de saída. O teste usa a entrada HTTP da Alpha com mock,
teclado pelo protocolo do Chromium e SQLite temporário. A última verificação aguarda o limite
real de consultas após uma falha simulada ao gravar o recibo e reinício do serviço.
A atualização manual faz um GET por clique. Ela não reconstitui recibos perdidos.
