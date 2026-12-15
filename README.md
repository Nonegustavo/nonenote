# NoneNote

Notas pessoais, no celular (Android) e no computador: texto em markdown com listas, caixas de marcar e tabelas, imagens da galeria, fotos tiradas na hora, desenhos e gravações de áudio com o texto do que foi dito, modelos, uma nota por dia, lixeira, tags, livros para separar as notas e links de uma nota para outra. Uma nota pode virar tarefa no [NoneTask](https://github.com/Nonegustavo/nonetask), com um link de volta para ela. É irmão do [NoneFit](https://github.com/Nonegustavo/fitness), do [NoneCash](https://github.com/Nonegustavo/nonecash) e do NoneTask e usa o mesmo projeto do Supabase e a mesma conta, com uma tabela e uma pasta de imagens só dele.

## Como funciona

- **Notas:** a lista, das mais recentes para as mais antigas (as fixadas primeiro), com busca e filtros por livro e por tag.
- **Uma nota:** título, livro, tags e o texto sobre a pauta. Uma nota nova abre com o cursor no texto e o teclado aberto.
- **Markdown:** o texto é markdown, e a edição já mostra a formatação com os sinais à vista, mais apagados (como no Obsidian). `#` faz títulos, `- ` itens, `1. ` numeração, `- [ ] ` caixas de marcar, `> ` citações, `---` uma linha, três crases um bloco de código, e `**negrito**`, `*itálico*`, `~~riscado~~`, `==destaque==` e `` `código` `` marcam palavras. A barra acima do teclado faz tudo isso com um toque. Na leitura, tocar numa caixa a marca, e por padrão o item marcado desce para o fim da lista (desligável em Ajustes).
- **Tabelas:** o botão Tabela põe uma tabela em markdown (`| a | b |`). Com o cursor nela, a barra ganha Linha, Coluna e Alinhar, que acerta as colunas.
- **Anexos no texto:** fotos, imagens, desenhos e gravações ficam no ponto do texto onde o cursor estava (uma linha `![](media:<id>)`), e aparecem ali na edição e na leitura. Um anexo que ainda não está no texto aparece embaixo, e o visualizador tem "Pôr no texto".
- **Áudio:** o botão Áudio grava e escreve o que foi dito enquanto grava (Android 13 ou mais novo, com o APK novo; no computador, no Chrome e no Edge). A gravação fica na nota com o texto embaixo.
- **Modelos:** o botão de modelo no topo da nota faz dela um modelo. Modelos ficam no filtro Modelos, e o botão de modelo na lista cria uma nota a partir de um, com `{{data}}`, `{{hora}}`, `{{dia}}` e `{{titulo}}` preenchidos.
- **Nota do dia:** o calendário na lista abre a nota de hoje (uma por dia, com setas para o dia anterior e o seguinte), feita a partir do modelo escolhido em Ajustes. O NoneTask pode abrir a nota de um dia; o formato está em [`docs/nonetask-nota-do-dia.md`](docs/nonetask-nota-do-dia.md).
- **Lixeira:** apagar uma nota a põe na lixeira, de onde ela volta em até 30 dias. Depois disso ela some de vez. A lixeira fica em Ajustes e no fim da lista.
- **Compartilhar:** o botão Compartilhar manda o título, o texto e as imagens da nota para outro app (no computador, copia o texto quando o navegador não compartilha). No Android, o NoneNote aparece no Compartilhar dos outros apps: um texto, um link ou fotos viram uma nota nova (com o APK novo).
- **Links entre notas:** `[[Título da outra nota]]`, ou o botão Link, que abre a lista das notas. Um link para uma nota que ainda não existe fica tracejado, e tocar cria a nota. Ao mudar o título de uma nota, os links das outras acompanham. Cada nota mostra para quais notas aponta e em quais é citada.
- **Imagens, fotos e desenhos:** Foto abre a câmera, Imagem abre a galeria (várias de uma vez), Desenho abre uma folha (lisa ou pontilhada) com cores, espessuras, borracha, desfazer e refazer. As imagens são reduzidas no aparelho (lado maior com 1600 px) antes de irem para o servidor. Os desenhos são guardados como traços, e podem ser editados depois.
- **Livros e tags:** cada nota fica em um livro (ou em nenhum) e pode ter várias tags. A aba Livros cria, renomeia, muda a cor e apaga livros (as notas ficam, sem livro) e mostra todas as tags.
- **Enviar ao NoneTask:** o botão NoneTask manda a nota como tarefa, evento ou nota para hoje, amanhã, um dia ou um mês. O item no NoneTask leva o link da nota, e a nota mostra o que foi enviado e o andamento lá (aberta, feita, migrada…). Precisa estar conectado à conta. O que o NoneTask precisa para mostrar e abrir o link está em [`docs/nonetask-link-da-nota.md`](docs/nonetask-link-da-nota.md).

## Rodar no computador

Precisa do Node 24 ou mais novo.

```bash
npm install
npm run dev
```

O app abre em http://localhost:5173.

- `npm test`: testes da lógica, da sincronização e do SQL do Supabase
- `npm run typecheck` e `npm run lint`: tipos e regras dos hooks
- `npm run build:pages`: gera o site em `dist/`
- `npm run build:android`: gera a versão do app Android e copia para `android/`

## Sincronização (Supabase)

O NoneNote usa o projeto do Supabase do NoneFit, com a mesma conta. As notas ficam na tabela `note_records`, e as imagens num bucket privado do Storage, `note-media`, numa pasta de cada usuário.

1. No Supabase, abra **SQL Editor** e rode, nesta ordem, [`supabase/migrations/20261215000000_note_records.sql`](supabase/migrations/20261215000000_note_records.sql) (a tabela, as regras e a função de envio) e [`supabase/migrations/20261215000001_note_media.sql`](supabase/migrations/20261215000001_note_media.sql) (o bucket privado e as regras dele) e [`supabase/migrations/20261216000000_note_media_audio.sql`](supabase/migrations/20261216000000_note_media_audio.sql) (o bucket passa a aceitar gravações de áudio, até 25 MB). Cada usuário só vê o que é seu, e os conectores do Claude só leem. Todos podem ser rodados de novo sem estragar nada.
2. Crie o arquivo `.env.local` na raiz (modelo em [`.env.example`](.env.example)) com a URL do projeto e a **publishable key**, as mesmas do NoneFit:

   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

3. Abra **Ajustes** e entre com a mesma conta do NoneFit.

A publishable key pode ficar dentro do app: quem protege os dados é o login e as regras do banco.

## Site (GitHub Pages)

Cada push na `main` publica o site em https://nonegustavo.github.io/nonenote/ e a versão que o app Android baixa sozinho ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)). Para ligar:

1. Com o repositório público, em **Settings → Pages**, escolha **GitHub Actions** como origem.
2. Em **Settings → Secrets and variables → Actions → Variables**, crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os mesmos valores do `.env.local`.

## App Android

O app é o mesmo código web dentro do Capacitor (`android/`), com um atalho no ícone para criar uma nota. Ele abre `nonenote://app/nota/<id>`, o link que o NoneTask usa para chegar a uma nota, e `nonenote://app/dia/AAAA-MM-DD`, a nota de um dia. Ele recebe textos, links e fotos do Compartilhar de outros apps (`ShareInPlugin.kt`) e grava áudio escrevendo o que foi dito (`RecorderPlugin.kt`, que pede o microfone na primeira gravação). O código web só usa esses recursos quando o APK instalado os tem, então um APK antigo continua se atualizando pelo site, só sem eles.

1. `npm run build:android`
2. Abra `android/` no Android Studio, ou rode `./gradlew assembleDebug` em `android/` com o Java do Android Studio.
3. Instale o APK pelo cabo (`adb install -r app/build/outputs/apk/debug/app-debug.apk`).

Depois disso, mudanças só no código web chegam ao celular sozinhas pelo site. Mudança no código nativo, no manifesto ou numa dependência `@capacitor/*` precisa de um APK novo.

## Ainda por vir

Conector do Claude para ler e escrever notas, e anexar PDFs e outros arquivos.
