# Como colocar um mês novo

A planilha e o Apps Script continuam os mesmos.

## Prompt pronto para o Claude Code

> Aqui está o HTML da grade de **janeiro/2027** (anexo). Publique no site de aprovação
> (repositório gshopcompany/voare-aprovacao) exatamente como está, seguindo o README:
> crie a pasta do mês com um trecho aleatório no nome (ex.: `janeiro-2027-xxxxx/index.html`),
> acrescente o `noindex` e as duas linhas do conector com `data-mes="2027-01"`, gere
> `dados/2027-01.json` com os itens que têm parecer (os mesmos ids do HTML) e adicione o mês
> em `dados/meses.json`. Prazo: **__/__**. Me mostre a tabela de conferência
> (id, item, título) antes de publicar e depois me passe o link.

## Passo a passo manual

1. Crie a pasta `janeiro-2027-abc12/` (nome difícil de adivinhar) e coloque o HTML como `index.html`.
2. Faça as 2 mudanças descritas no README ("O que muda no HTML do mês"), com `data-mes="2027-01"`.
3. Crie `dados/2027-01.json` no mesmo formato de `dados/2026-12.json`, com um item para cada
   bloco de parecer do HTML (`p01`…, `stories`, `rio`… conforme o mês) e `mes_curto` (ex.: `Jan/27`).
4. Adicione o mês em `dados/meses.json`.
5. Envie para o GitHub. Em 1 ou 2 minutos o link está no ar:
   `https://gshopcompany.github.io/voare-aprovacao/janeiro-2027-abc12/`

Os meses anteriores continuam acessíveis pelos links antigos.

## Outro cliente no futuro

Um repositório e uma planilha por cliente: copie este projeto, troque o HTML e o `MARCA` no Code.gs.
