# NoneTask: o link de volta para a nota do NoneNote

O NoneNote manda uma nota para o NoneTask gravando um item direto em `task_records` (coleção `entries`), pelo `push_task_records`, com a sessão do próprio app (sem `client_id`), no mesmo formato que o NoneTask e o conector dele usam. Nada muda no SQL do NoneTask.

## O que chega

Um item aberto como os outros, com um campo a mais:

```json
{
  "type": "task",
  "text": "Comprar as passagens",
  "log": "daily",
  "date": "2026-12-16",
  "status": "open",
  "order": 3,
  "migrationCount": 0,
  "priority": true,
  "time": "14:30",
  "note": { "id": "<id da nota>", "title": "Viagem" }
}
```

- `type` é `task`, `event` ou `note`. `log` é `daily` (com `date`), `monthly` ou `future` (com `month`).
- `priority` e `time` só vêm quando escolhidos. `time` só vem em evento.
- `note.title` é o título no momento do envio (pode ficar vazio). O link usa só o `id`.

## O que o NoneTask precisa fazer

1. **Tipo:** aceitar `note?: { id: string; title: string }` nas anotações (`src/db/types.ts`). A sincronização já guarda o objeto inteiro, então o campo chega sem mudar nada nela.
2. **Mostrar:** no item que tem `note`, um sinal de link (um ícone pequeno no fim da linha, com o título da nota como nome acessível), na página do dia, no mês e no futuro.
3. **Abrir:** tocar no sinal abre a nota:
   - no site: `https://nonegustavo.github.io/nonenote/#/nota/<id>`, numa aba nova (`window.open(url, '_blank', 'noopener')`);
   - no app Android: `window.location.href = 'nonenote://app/nota/<id>'`. O Capacitor entrega o endereço ao Android, que abre o NoneNote direto na nota. Se o NoneNote não estiver instalado nada abre, então vale cair no endereço do site quando a página continuar visível depois de um instante (por exemplo, `setTimeout` de 1,5 s checando `document.visibilityState === 'visible'`).
4. **Migrar e agendar:** a cópia criada ao levar o item para outro dia ou mês deve manter o `note`, para o link seguir junto.
5. **Opcional, para o caminho de volta:** a nota no NoneNote lista o que foi enviado e abre o NoneTask em `#/?dia=AAAA-MM-DD` (dia) ou `#/mes?mes=AAAA-MM` (mês), e no Android em `nonetask://app/?dia=…` e `nonetask://app/mes?mes=…`. Se a página Hoje passar a ler `?dia=` e a página Mês ler `?mes=`, o NoneTask abre direto no dia ou mês do item. Sem isso, abre em hoje e no mês atual.
6. **Conector do Claude (opcional):** o `ler_paginas` pode devolver o título da nota ligada, para o Claude saber de onde veio o item.

Editar o texto do item no NoneTask não muda a nota, e apagar a nota não apaga o item.
