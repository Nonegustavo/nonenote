# NoneTask: abrir a nota do dia no NoneNote

O NoneNote tem uma nota por dia, achada sempre pelo mesmo endereço. O NoneTask só precisa abrir esse endereço a partir da página de um dia. Nada muda no SQL de nenhum dos dois, e o NoneTask não grava nada no NoneNote.

## Como a nota do dia funciona

- Cada dia tem uma nota de id fixo: `dia-AAAA-MM-DD` (por exemplo `dia-2026-12-15`), com o campo `daily: "AAAA-MM-DD"` e o título escrito por extenso ("Terça, 15 de dezembro de 2026").
- Ela é criada na primeira vez que alguém abre o endereço daquele dia, a partir do modelo escolhido em Ajustes, ou em branco. Se estava na lixeira, volta. Como o id é fixo, dois aparelhos chegam à mesma nota.
- `hoje` vale no lugar da data: o NoneNote usa o dia do aparelho.

## Os endereços

| Onde | Endereço |
| --- | --- |
| Site | `https://nonegustavo.github.io/nonenote/#/dia/AAAA-MM-DD` |
| App Android | `nonenote://app/dia/AAAA-MM-DD` |

O app Android do NoneNote já abre qualquer `nonenote://app/<rota>` na tela certa, então esse endereço funciona com o APK que já está instalado, assim que o site novo do NoneNote for publicado.

## O que o NoneTask precisa fazer

1. **Botão:** na página de um dia (Hoje e qualquer dia aberto), um botão "Nota do dia" (ícone de caderno), com nome acessível "Abrir a nota do dia no NoneNote".
2. **Abrir:** o mesmo jeito do link da nota em `nonetask-link-da-nota.md`:
   - no site: `window.open('https://nonegustavo.github.io/nonenote/#/dia/' + dia, '_blank', 'noopener')`;
   - no app Android: `window.location.href = 'nonenote://app/dia/' + dia`, caindo no endereço do site se a página continuar visível depois de 1,5 s (NoneNote não instalado).
3. **Data:** a do dia mostrado, no formato `AAAA-MM-DD`, não a de hoje.
4. **Opcional, mostrar que existe:** o NoneTask pode ler `note_records` (só leitura, com a sessão do usuário, se o app já tiver acesso ao mesmo projeto) procurando o registro de id `dia-AAAA-MM-DD`, coleção `notes`, sem `deleted` e sem `trashedAt`, para mostrar o botão cheio quando a nota já tem texto. Sem isso, o botão aparece sempre e a nota nasce ao ser aberta.

Apagar a nota do dia no NoneNote não muda nada no NoneTask; abrir o endereço de novo cria (ou traz de volta) a nota.
