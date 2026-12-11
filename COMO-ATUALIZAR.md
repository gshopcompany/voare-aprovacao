# Como colocar um mês novo

A planilha e o Apps Script continuam os mesmos. Só entram arquivos novos no site.

## Jeito fácil: pedir para o Claude Code

Abra o Claude Code com este projeto e cole (trocando o mês e anexando a grade):

> Aqui está a grade de **janeiro/2027** (anexo) e as artes, se houver, na pasta `midia/2027-01`.
> Prazo de aprovação: **__/__**.
> Converta para `dados/2027-01.json` seguindo o mesmo formato de `dados/2026-12.json`, sem alterar
> nenhum texto. Crie a pasta do mês com um trecho aleatório no nome (ex.: `janeiro-2027-xxxxx/`),
> copiando `dezembro-2026-77fdd/index.html` e trocando o `data-mes`. Adicione o mês em `dados/meses.json`.
> Me mostre a tabela de conferência (nº, data, formato, título) e os campos vazios. Depois de eu
> aprovar, publique e me passe o link do mês.

## Passo a passo manual (se preferir)

1. **Dados:** crie `dados/AAAA-MM.json` no mesmo formato do mês anterior.
   O `id` de cada item começa com o mês (`2027-01-p01`). Preencha `prazo`, `titulo` e `mes_curto` (ex.: `Jan/27`).
2. **Artes (opcional):** coloque em `midia/AAAA-MM/` com os nomes `p01-1.jpg`, `p01-2.jpg`…
   e liste no campo `imagens` do post (`"midia/2027-01/p01-1.jpg"`).
   Exporte do Canva em JPG e reduza para no máximo 1080px de largura, para carregar rápido no 4G.
   Link do Canva ou do Drive não funciona direto: exporte o arquivo e coloque na pasta.
3. **Página:** copie a pasta do mês anterior com um nome novo e difícil de adivinhar
   (ex.: `janeiro-2027-h3k9q`) e, no `index.html`, troque `data-mes="2026-12"` por `data-mes="2027-01"`.
4. **Lista de meses:** adicione uma linha em `dados/meses.json`.
5. **Publicar:** envie os arquivos para o GitHub (o Claude faz isso). Em 1 ou 2 minutos o link
   `https://gshopcompany.github.io/voare-aprovacao/janeiro-2027-h3k9q/` está no ar.

Os meses anteriores continuam acessíveis pelos links antigos.

## Outro cliente no futuro

Faça uma cópia deste projeto (um repositório por cliente). Troque `assets/tema.css` (cores e fontes),
`assets/config.js` (marca e nomes) e use uma planilha + Apps Script novos para esse cliente.
