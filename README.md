# Aprovação de grade · VOARE ACROFIT

O site é **o próprio HTML da grade do mês**, sem mudanças de visual. A cliente abre o link,
marca o parecer de cada item (Aprovada · Pedir ajuste · Trocar pauta) e cada resposta vai
na hora para uma Planilha Google, com aviso por e-mail para a Débora.

## Como funciona

O HTML da grade salva as respostas com `claude.use('db')`. O arquivo `assets/conector.js`
oferece essa mesma função, mas gravando na planilha através do Google Apps Script.
Por isso o HTML entra no site praticamente intacto.

- **Sem internet?** A resposta fica guardada no aparelho e é reenviada sozinha (aparece um aviso).
- **Reabriu o link ou outra pessoa abriu?** O site busca o status atual na planilha.
- **Mudou de ideia?** A aba `Status atual` mostra a última resposta. O histórico completo fica em `Respostas`.
- **Planilha fora do ar?** O HTML continua funcionando como antes (guarda no aparelho + botão do WhatsApp no Parecer).

## Pastas

| Caminho | O que é |
|---|---|
| `dezembro-2026-77fdd/index.html` | HTML da grade de dezembro (link para a cliente). |
| `dados/2026-12.json` | Lista dos itens do mês que a planilha aceita (id, rótulo, título). |
| `dados/meses.json` | Lista dos meses. A página inicial abre sempre o mais recente. |
| `assets/conector.js` | Liga o HTML à planilha. |
| `assets/config.js` | URL do Apps Script. |
| `apps-script/Code.gs` | Código para colar no Google Apps Script. |

## O que muda no HTML do mês (sempre só isto)

1. Depois da linha `<meta name="viewport" …>`, acrescentar `<meta name="robots" content="noindex, nofollow">`.
2. Logo antes do `<script>` que começa com `{ const P=[`, acrescentar:
   ```html
   <script src="../assets/config.js"></script>
   <script src="../assets/conector.js" data-mes="AAAA-MM"></script>
   ```
3. Em dezembro também: retirada a nota interna do post 01 e incluído o prazo na capa.

## Planilha e Apps Script (uma vez só)

1. Em **sheets.new**, crie a planilha **Aprovações VOARE**.
2. **Extensões > Apps Script**. Apague o que estiver lá e cole todo o `apps-script/Code.gs`.
3. No `CONFIG`, coloque seu e-mail em `EMAIL_DESTINO`. Ele fica só no Google.
4. Salve. Escolha a função **configurarPlanilha** e clique em **▶ Executar**. Autorize
   (Revisar permissões > sua conta > Avançado > Acessar (não seguro) > Permitir).
5. **Implantar > Nova implantação** > ⚙ **App da Web** > Executar como: **Eu** >
   Quem pode acessar: **Qualquer pessoa** > **Implantar**.
6. Copie a URL que termina em `/exec` e coloque em `assets/config.js` (`API_URL`).

Se mudar o código depois: **Implantar > Gerenciar implantações > ✏️ > Nova versão > Implantar**
(a URL continua a mesma).

## Segurança

- Link com trecho aleatório, `noindex` e `robots.txt` bloqueando buscadores.
- O Apps Script só aceita itens listados em `dados/AAAA-MM.json`, valida status e tamanho dos textos,
  usa `LockService`, ignora envio repetido e impede que texto vire fórmula na planilha.
- O e-mail da notificação aparece com o texto escapado. Só o nome de quem respondeu é coletado.
