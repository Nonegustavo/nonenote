# NoneNote: guia para quem mexe no código

App de notas pessoal de um usuário só, em português do Brasil, irmão do NoneFit, do NoneCash e do NoneTask (mesmo jeito de montar, mesmo projeto do Supabase, tabela própria). O [README.md](README.md) explica a instalação.

## Comandos

- `npm run typecheck`, `npm run lint` e `npm test`: rodar os três antes de qualquer commit.
- `npm run build:android`: gera a versão do app Android e copia para `android/`.

## Publicar

- Cada push na `main` publica o site e a versão que o app Android baixa sozinho. Nada vai para a `main`, para o Supabase (SQL, buckets) ou para o celular sem o dono pedir.
- Mensagens de commit em português: uma frase dizendo o que mudou para quem usa.
- O repositório é público: nenhum dado pessoal real em teste, exemplo ou commit. Testes usam dados inventados.

## Dados

- **Local-first.** Tudo é gravado no IndexedDB (Dexie, `src/db`) e sincronizado depois. Gravar sempre por `save`, `patch`, `mutate`, `remove` e `restore` de `src/db/repo.ts`, ou pelas funções de `src/features/notes/store.ts`. Apagar é lógico (`deleted: 1`).
- **Tabelas sincronizadas:** `settings`, `books`, `notes` e `media` (imagens e desenhos de uma nota, por `noteId`). Tabela nova entra em `SYNCED_TABLES` e ganha uma versão nova do Dexie em `src/db/schema.ts`. O esquema só ganha coisas.
- **Links:** `[[Título]]` no texto, achado pelo título sem maiúsculas nem acentos (`fold`). Renomear reescreve os links das outras notas (`relinkRenamed`). A lógica pura fica em `src/features/notes/logic.ts`, com testes.
- **Imagens:** o arquivo fica em `blobs` (só local) e vai para o bucket `note-media` em `<user id>/<media id>.<ext>` por uma fila (`fileJobs`) que roda depois de cada sincronização (`src/features/notes/files.ts`). Apagar uma imagem apaga o arquivo um minuto depois, se não for desfeito. Desenhos não têm arquivo: são traços em `media.strokes`.
- **Texto:** markdown, lido por `src/features/notes/markdown.ts` (com testes) para a leitura (`Body.tsx`) e editado no CodeMirror 6 (`Editor.tsx`) em dois modos, guardados em `settings.editorMode`: `visual` (padrão, `livePreview.tsx` e `preview.ts`: os sinais somem fora da linha do cursor, listas com ponto, caixas de marcar clicáveis, tabelas e anexos desenhados) e `text` (o markdown com os sinais à vista). Os botões da barra são comandos em `commands.ts`. Um anexo no texto é uma linha `![](media:<id>)`.
- **Gravações:** `media.kind` `audio`, com `duration` e `transcript`, pelo mesmo caminho dos arquivos das imagens. No Android, `RecorderPlugin.kt` é o único dono do microfone e passa o som ao reconhecedor de fala por um pipe (Android 13+).
- **Modelos, nota do dia, lixeira:** `note.template`, `note.daily` (id fixo `dia-AAAA-MM-DD`, ver `docs/nonetask-nota-do-dia.md`) e `note.trashedAt` (some de vez depois de 30 dias, `purgeTrash`).
- **Grade da página:** a nota é papel pautado (`.paper`, `src/index.css`): cada linha do texto tem a altura de uma linha da pauta (`--g`), com a régua logo abaixo da linha de base (`--rule-at`) e a margem azul à esquerda.

## Visual

- Identidade "Folhas 2" da família None: tema grafite, claro ou escuro, destaque azul `#72A7F2` com texto escuro (`--on-accent`) sobre ele, Inter no app e Newsreader nos títulos e no texto das notas, as duas servidas pelo próprio app (`@fontsource-variable`).
- **Tema:** `settings.theme` (`system`, `light` ou `dark`, escolhido em Ajustes > Aparência). O escuro fica em `:root` no `src/index.css`; o claro o sobrescreve em `:root[data-theme='light']` (papel claro, `--accent-ink` `#2a64bd` para texto e ícones azuis, cores dos livros mais escuras). `src/lib/theme.ts` põe `data-theme` no `<html>`, a cor das barras e o estilo da barra de status do Android (`SystemBars`, do núcleo do Capacitor), e guarda a escolha em `localStorage` (`nonenote:theme`) para o script do `index.html` aplicar antes de desenhar. Cores sempre por variáveis (nada de hex fixo em componente, CodeMirror ou desenho: a tinta padrão de um traço é `ink`, pintada com `--ink`); o que muda só no claro usa a variante `light:` (ex.: sombras mais leves).
- **Altura das telas:** cada tela tem a altura da tela e não mais (`Page` é `min-h-dvh` em coluna; o que deve encher o resto ganha `flex-1`). Embaixo, só o espaço da barra fixa e um respiro de ~12 px: `BOTTOM_ROOM` (barra de seções, `ui.tsx`), `BOTTOM_ROOM_FAB` (com o botão + das notas) e, na nota, o que a barra de ferramentas cobre (normal ou editando, `NotePage.tsx`). Mudou a altura de uma barra, mudar a conta junto.
- No computador (`lg`, `useWide`): menu estreito à esquerda com a prancheta e os outros apps da família (`Layout.tsx`), e a lista de notas ao lado da nota aberta (`NotesShell.tsx`). No celular, a lista e a nota são telas separadas, como antes.
- O ícone é a prancheta da família (`components/brand.tsx`, `public/`, e no Android o ícone adaptativo em `res/drawable*/ic_launcher_*.xml` com os PNGs antigos em `res/mipmap-*`).

## Servidor (Supabase)

- A tabela é `note_records`, com a função `push_note_records`, e o bucket privado é `note-media`.
- SQL novo é um arquivo em `supabase/migrations`, que pode rodar de novo sem estragar, com teste em `supabase/records.test.ts` (pglite) e o passo no README. Aplicar é feito à mão, com o OK do dono.
- Tokens de conectores (OAuth, `client_id`) só leem `note_records` e os arquivos: as regras restritivas barram o resto.
- **NoneTask:** enviar uma nota grava um item direto em `task_records` pelo `push_task_records` (mesma conta, sessão do próprio app), no formato do NoneTask, com `note: { id, title }` (`src/features/task`). O que o NoneTask faz com esse campo está em `docs/nonetask-link-da-nota.md`.

## Android

- `applicationId` `io.github.nonegustavo.nonenote` e esquema `nonenote://` (`nonenote://app/nota/<id>` abre uma nota, `nonenote://app/nova` cria uma, `nonenote://app/dia/AAAA-MM-DD` abre a nota do dia).
- Plugins do próprio app em `android/.../nonenote/` (`AppInfo`, `ShareIn`, `Recorder`), registrados na `MainActivity`. O código web checa `Capacitor.isPluginAvailable` antes de usar, para um APK antigo seguir funcionando.
- A câmera vem pelo seletor de arquivos do WebView (`capture`), sem pedir permissão de câmera.
- **`native-level.json`:** um teste falha quando os fontes nativos mudam sem esse arquivo ser atualizado. Se o código web passou a depender do nativo novo, subir `level`; senão, só `node scripts/native-hash.mjs --write`.
