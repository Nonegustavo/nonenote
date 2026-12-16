import { Library, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/Toast'
import { Button, Card, Empty, Field, IconButton, Page, SkeletonCard, TextInput, cx } from '../../components/ui'
import { useBooks, useNotes } from '../../db/hooks'
import { patch } from '../../db/repo'
import { db } from '../../db/schema'
import { BOOK_COLORS, type Book, type BookColor } from '../../db/types'
import { tagCounts } from './logic'
import { BookSpine, TagChip, bookColor } from './parts'
import { createBook, deleteBook, restoreBook } from './store'

const COLOR_NAMES: Record<BookColor, string> = {
  amber: 'Âmbar',
  rose: 'Rosa',
  violet: 'Violeta',
  blue: 'Azul',
  teal: 'Verde-água',
  green: 'Verde',
  stone: 'Cinza',
}

/** The books that keep the notes apart, and every tag in use. */
export default function BooksPage() {
  const books = useBooks()
  const notes = useNotes()
  const toast = useToast()
  const [editing, setEditing] = useState<Book | 'new'>()

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const note of notes ?? []) if (!note.deleted) map.set(note.bookId ?? 'none', (map.get(note.bookId ?? 'none') ?? 0) + 1)
    return map
  }, [notes])
  const tags = useMemo(() => tagCounts(notes ?? []), [notes])

  const remove = async (book: Book) => {
    const moved = await deleteBook(book.id)
    setEditing(undefined)
    toast({
      message: moved.length > 0 ? `Livro apagado. ${moved.length === 1 ? 'A nota ficou' : `As ${moved.length} notas ficaram`} sem livro.` : 'Livro apagado.',
      action: { label: 'Desfazer', onClick: () => void restoreBook(book.id, moved) },
    })
  }

  return (
    <Page title="Livros" icon={Library} tone="books" actions={<Button size="sm" onClick={() => setEditing('new')}><Plus size={16} /> Novo livro</Button>}>
      <Card>
        {!books || !notes ? (
          <SkeletonCard lines={3} />
        ) : (
          <ul className="-my-1 divide-y divide-line">
            {books.map((book) => (
              <li key={book.id} className="flex items-center gap-1 py-1">
                <Link to={`/?livro=${book.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 hover:bg-surface-2">
                  <BookSpine color={book.color} className="h-7" />
                  <span className="min-w-0 flex-1 truncate font-medium">{book.name}</span>
                  <span className="text-sm text-muted tabular-nums">{counts.get(book.id) ?? 0}</span>
                </Link>
                <IconButton label={`Editar ${book.name}`} onClick={() => setEditing(book)}>
                  <Pencil size={18} />
                </IconButton>
              </li>
            ))}
            <li className="py-1">
              <Link to="/?livro=none" className="flex min-h-11 items-center gap-3 rounded-xl px-1 text-ink-2 hover:bg-surface-2">
                <span className="h-7 w-1.5 rounded-full border border-dashed border-line" />
                <span className="flex-1">Sem livro</span>
                <span className="pr-11 text-sm text-muted tabular-nums">{counts.get('none') ?? 0}</span>
              </Link>
            </li>
          </ul>
        )}
        {books?.length === 0 && <p className="mt-3 text-sm text-ink-2">Crie um livro para separar as notas, como Trabalho, Casa ou Estudos.</p>}
      </Card>

      <Card title="Tags">
        {tags.length === 0 ? (
          <Empty>Nenhuma tag ainda. Elas são postas na própria nota.</Empty>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {tags.map(({ tag, count }) => (
              <Link key={tag} to={`/?tag=${encodeURIComponent(tag)}`}>
                <TagChip tag={tag}>
                  <span className="ml-1 text-muted tabular-nums">{count}</span>
                </TagChip>
              </Link>
            ))}
          </div>
        )}
      </Card>

      {editing && <BookSheet book={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} onDelete={remove} />}
    </Page>
  )
}

/** Name and color of a book: a new one, or one to change (or delete). */
export function BookSheet({ book, onClose, onDelete, onCreated }: { book?: Book; onClose: () => void; onDelete?: (book: Book) => void; onCreated?: (book: Book) => void }) {
  const [name, setName] = useState(book?.name ?? '')
  const [color, setColor] = useState<BookColor>(book?.color ?? 'amber')
  const save = async () => {
    const trimmed = name.trim()
    if (!trimmed) return
    if (book) await patch(db.books, book.id, { name: trimmed, color })
    else {
      // Made first, then handed on: `onCreated?.(await createBook(…))` would skip making it when no one asks.
      const created = await createBook(trimmed, color)
      onCreated?.(created)
    }
    onClose()
  }
  return (
    <Modal open title={book ? 'Editar livro' : 'Novo livro'} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <Field label="Nome">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoFocus={!book} placeholder="Trabalho, Casa, Estudos…" />
        </Field>
        <Field label="Cor" group>
          <div role="radiogroup" aria-label="Cor" className="flex flex-wrap gap-2">
            {BOOK_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={COLOR_NAMES[c]}
                title={COLOR_NAMES[c]}
                onClick={() => setColor(c)}
                className={cx('size-9 rounded-full border-2 transition active:scale-90', color === c ? 'border-ink' : 'border-transparent')}
              >
                <span className="block size-full rounded-full" style={{ background: bookColor(c) }} />
              </button>
            ))}
          </div>
        </Field>
        <div className="flex gap-2">
          {book && onDelete && (
            <Button variant="ghost" onClick={() => onDelete(book)}>
              <Trash2 size={16} /> Apagar
            </Button>
          )}
          <Button type="submit" variant="primary" className="flex-1" disabled={!name.trim()}>
            {book ? 'Salvar' : 'Criar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
