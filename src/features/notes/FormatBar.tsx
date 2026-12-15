import type { EditorState, TransactionSpec } from '@codemirror/state'
import { BetweenHorizontalEnd, BetweenVerticalEnd, Code, Columns3, Highlighter, Italic, Link2, List, ListOrdered, Minus, SquareCheck, Strikethrough, Table, TextQuote } from 'lucide-react'
import type { ReactNode } from 'react'
import { insertBlock, insertTable, linePrefix, startLink, tableAction, wrap } from './commands'

type Run = (make: (state: EditorState) => TransactionSpec | undefined) => void

/**
 * The marks of Markdown at a tap, above the note's tools while writing: they change the text where the
 * cursor is, and the marks stay in view. In a table, the first buttons add a row or a column and line the
 * columns up.
 */
export function FormatBar({ run, inTable }: { run: Run; inTable: boolean }) {
  return (
    <div role="toolbar" aria-label="Formatar o texto" className="scroll-fade-x mx-auto flex max-w-3xl gap-0.5 overflow-x-auto border-b border-line px-2 py-1">
      {inTable && (
        <>
          <Mark label="Linha na tabela" onClick={() => run((s) => tableAction(s, 'row'))}>
            <BetweenHorizontalEnd size={18} />
          </Mark>
          <Mark label="Coluna na tabela" onClick={() => run((s) => tableAction(s, 'column'))}>
            <BetweenVerticalEnd size={18} />
          </Mark>
          <Mark label="Alinhar a tabela" onClick={() => run((s) => tableAction(s, 'format'))}>
            <Columns3 size={18} />
          </Mark>
          <span className="mx-1 my-2 w-px shrink-0 bg-line" aria-hidden />
        </>
      )}
      <Mark label="Título" onClick={() => run((s) => linePrefix(s, '# '))}>
        <span className="text-[15px] font-bold">H</span>
      </Mark>
      <Mark label="Negrito" onClick={() => run((s) => wrap(s, '**'))}>
        <span className="text-[15px] font-extrabold">B</span>
      </Mark>
      <Mark label="Itálico" onClick={() => run((s) => wrap(s, '*'))}>
        <Italic size={18} />
      </Mark>
      <Mark label="Riscado" onClick={() => run((s) => wrap(s, '~~'))}>
        <Strikethrough size={18} />
      </Mark>
      <Mark label="Destacar" onClick={() => run((s) => wrap(s, '=='))}>
        <Highlighter size={18} />
      </Mark>
      <Mark label="Caixa de marcar" onClick={() => run((s) => linePrefix(s, '- [ ] '))}>
        <SquareCheck size={18} />
      </Mark>
      <Mark label="Lista" onClick={() => run((s) => linePrefix(s, '- '))}>
        <List size={18} />
      </Mark>
      <Mark label="Lista numerada" onClick={() => run((s) => linePrefix(s, '1. '))}>
        <ListOrdered size={18} />
      </Mark>
      <Mark label="Tabela" onClick={() => run(insertTable)}>
        <Table size={18} />
      </Mark>
      <Mark label="Link para nota" onClick={() => run(startLink)}>
        <Link2 size={18} />
      </Mark>
      <Mark label="Citação" onClick={() => run((s) => linePrefix(s, '> '))}>
        <TextQuote size={18} />
      </Mark>
      <Mark label="Código" onClick={() => run((s) => (s.selection.main.empty ? insertBlock(s, '```\n\n```', 4) : wrap(s, '`')))}>
        <Code size={18} />
      </Mark>
      <Mark label="Linha divisória" onClick={() => run((s) => insertBlock(s, '---\n'))}>
        <Minus size={18} />
      </Mark>
    </div>
  )
}

function Mark({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      // The editor keeps the focus (and the keyboard stays up).
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-2 transition hover:bg-surface-2 active:scale-90"
    >
      {children}
    </button>
  )
}
