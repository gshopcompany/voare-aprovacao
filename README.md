# Aprovação de grade · VOARE ACROFIT

Site onde a cliente aprova a grade do mês **antes da produção do design**, sem login.
Cada resposta vai na hora para uma Planilha Google, e a Débora recebe um e-mail.

## Como funciona

```
Cliente abre o link do mês ──► site (GitHub Pages)
        │ toca em Aprovar / Ajustes / Alteração
        ▼
Google Apps Script (App da Web) ──► Planilha: Respostas · Status atual · Comentários gerais
        └──► e-mail para a Débora
```

- **Sem internet?** A resposta fica guardada no celular da cliente e é reenviada sozinha.
- **Reabriu o link?** O site busca o status atual na planilha.
- **Mudou de ideia?** "Mudar minha resposta" atualiza a aba `Status atual`. O histórico completo fica em `Respostas`.

## Pastas

| Caminho | O que é |
|---|---|
| `dezembro-2026-77fdd/` | Página do mês (link para a cliente). Cada mês tem a sua pasta. |
| `dados/2026-12.json` | Conteúdo da grade do mês (copiado sem alterações). |
| `dados/meses.json` | Lista dos meses. A página inicial abre sempre o mais recente. |
| `midia/2026-12/` | Artes, quando houver (`p01-1.jpg`, `p01-2.jpg`…). |
| `painel/` | Resumo do mês só para a Débora (pede código). |
| `assets/config.js` | URL do Apps Script, nomes de quem responde. |
| `assets/tema.css` | Cores e fontes da marca. |
| `apps-script/Code.gs` | Código para colar no Google Apps Script. |
| `marca/` | Arquivos de identidade (logo etc.). |

## Identidade visual usada

Tirada da grade de dezembro: marrom-quase-preto `#1C1613`, creme `#F5EDE0`, laranja `#E2A04A`,
terracota `#A9472B`, texto `#4D4038`. Fontes do Google Fonts: **Instrument Serif** (títulos) e **Inter** (texto).
Logo: o nome "VOARE ACROFIT" escrito. Para usar um arquivo de logo, coloque em `marca/` e preencha
`LOGO: "marca/logo.png"` em `assets/config.js`.

## Planilha e Apps Script (uma vez só)

1. Em [sheets.new](https://sheets.new), crie uma planilha chamada **Aprovações VOARE**.
2. Menu **Extensões > Apps Script**. Apague o que estiver lá e cole todo o `apps-script/Code.gs`.
3. No topo do código, preencha o `CONFIG`: `EMAIL_DESTINO`, `CODIGO_PAINEL` (invente um) e `SITE_URL`.
   Esses dados ficam só no Google e nunca vão para o site público.
4. Salve (💾). No menu de funções, escolha **configurarPlanilha** e clique em **▶ Executar**.
   Autorize: Revisar permissões > sua conta > Avançado > Acessar (não seguro) > Permitir.
   (O aviso aparece porque o script é seu e não passou pela verificação do Google. É normal.)
5. **Implantar > Nova implantação** > engrenagem ⚙ > **App da Web**.
   Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**. Clique em **Implantar**.
6. Copie a **URL do app da Web** (termina em `/exec`) e cole em `assets/config.js`, no `API_URL`.

Se mudar o código depois: **Implantar > Gerenciar implantações > ✏️ > Versão: Nova versão > Implantar**.
Assim a URL continua a mesma.

## Testar no computador

Na pasta do projeto:

```bash
python3 -m http.server 8000
```

Abra `http://localhost:8000`. Com o `API_URL` vazio, o site fica em **modo de teste**
(as respostas ficam só no navegador).

## Segurança

- Link do mês com trecho aleatório, `noindex` e `robots.txt` bloqueando buscadores.
- O Apps Script só aceita itens que existem na grade do mês, valida status e tamanho dos textos,
  usa `LockService`, ignora envio repetido e impede que textos virem fórmula na planilha.
- O site exibe tudo como texto (nada é interpretado como código).
- Só o nome de quem respondeu é coletado.
