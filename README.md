# NoneNote

Notas pessoais, no celular (Android) e no computador: texto com listas e caixas de marcar, imagens da galeria, fotos tiradas na hora, desenhos, tags, livros para separar as notas e links de uma nota para outra. Uma nota pode virar tarefa no [NoneTask](https://github.com/Nonegustavo/nonetask), com um link de volta para ela. É irmão do [NoneFit](https://github.com/Nonegustavo/fitness), do [NoneCash](https://github.com/Nonegustavo/nonecash) e do NoneTask e usa o mesmo projeto do Supabase e a mesma conta, com uma tabela e uma pasta de imagens só dele.

## Como funciona

- **Notas:** a lista, das mais recentes para as mais antigas (as fixadas primeiro), com busca e filtros por livro e por tag.
- **Uma nota:** título, livro, tags e o texto sobre a pauta. No texto, `# ` faz um título, `- ` um item, `- [ ] ` uma caixa de marcar (toca para marcar), `**assim**` fica em negrito e endereços da web viram links.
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

1. No Supabase, abra **SQL Editor** e rode, nesta ordem, [`supabase/migrations/20261215000000_note_records.sql`](supabase/migrations/20261215000000_note_records.sql) (a tabela, as regras e a função de envio) e [`supabase/migrations/20261215000001_note_media.sql`](supabase/migrations/20261215000001_note_media.sql) (o bucket privado e as regras dele). Cada usuário só vê o que é seu, e os conectores do Claude só leem. Os dois podem ser rodados de novo sem estragar nada.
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

O app é o mesmo código web dentro do Capacitor (`android/`), com um atalho no ícone para criar uma nota. Ele abre `nonenote://app/nota/<id>`, o link que o NoneTask usa para chegar a uma nota.

1. `npm run build:android`
2. Abra `android/` no Android Studio, ou rode `./gradlew assembleDebug` em `android/` com o Java do Android Studio.
3. Instale o APK pelo cabo (`adb install -r app/build/outputs/apk/debug/app-debug.apk`).

Depois disso, mudanças só no código web chegam ao celular sozinhas pelo site. Mudança no código nativo, no manifesto ou numa dependência `@capacitor/*` precisa de um APK novo.

## Ainda por vir

Conector do Claude para ler e escrever notas, e anexar PDFs e outros arquivos.
