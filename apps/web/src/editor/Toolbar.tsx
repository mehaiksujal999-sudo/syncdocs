import { useEditorState, type Editor } from '@tiptap/react'
import {
  Bold,
  ChevronLeft,
  ChevronRight,
  Italic,
  Underline,
  Strikethrough,
  Undo2,
  Redo2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  CodeXml,
  Link2,
  Table2,
  Minus,
  Highlighter,
  Baseline,
  RemoveFormatting,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Icon, Modal, Problem } from '../ui'
import { safeLink } from './extensions'
export default function Toolbar({ editor: e }: { editor: Editor }) {
  useEditorState({ editor: e, selector: ({ transactionNumber }) => transactionNumber })
  const run = () => e.chain().focus()
  function choice(label: string, I: LucideIcon, cb: () => unknown, active?: boolean, disabled = false) {
    return (
      <Icon
        label={label}
        aria-pressed={active}
        disabled={disabled}
        onMouseDown={(ev) => ev.preventDefault()}
        onClick={() => cb()}
      >
        <I />
      </Icon>
    )
  }
  const level = [1, 2, 3].find((level) => e.isActive('heading', { level })) ?? 0
  const [url, edit] = useState<string>()
  const [error, setError] = useState('')
  const track = useRef<HTMLDivElement>(null)
  const [arrows, setArrows] = useState({ left: false, right: false })
  const table = e.isActive('table')
  useEffect(() => {
    const el = track.current!
    const measure = () => {
      const overflow = el.scrollWidth > el.parentElement!.clientWidth + 1
      const left = overflow && el.scrollLeft > 1,
        right = overflow && el.scrollWidth - el.clientWidth - el.scrollLeft > 1
      setArrows((old) => (old.left === left && old.right === right ? old : { left, right }))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    el.addEventListener('scroll', measure)
    measure()
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [table])
  const page = (direction: number) => {
    const el = track.current!
    el.scrollBy({ left: direction * (el.clientWidth - 60) })
  }
  const size = e.getAttributes('textStyle').fontSize || ''
  return (
    <div className="toolbar" role="region" aria-label="Formatting">
      {(arrows.left || arrows.right) && (
        <Icon
          disabled={!arrows.left}
          className="step prev"
          label="Previous formatting tools"
          onClick={() => page(-1)}
        >
          <ChevronLeft />
        </Icon>
      )}
      <div className="toolbar-track" ref={track}>
        {choice('Undo', Undo2, () => run().undo().run(), undefined, !e.can().undo())}
        {choice('Redo', Redo2, () => run().redo().run(), undefined, !e.can().redo())}
        <i />
        <select
          aria-label="Paragraph style"
          value={level}
          onChange={(ev) => {
            const level = Number(ev.target.value) as 1 | 2 | 3
            if (level) run().setHeading({ level }).run()
            else run().setParagraph().run()
          }}
        >
          <option value={0}>Normal text</option>
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              Heading {n}
            </option>
          ))}
        </select>
        <select
          aria-label="Font size"
          value={size}
          onChange={(ev) => {
            const s = ev.target.value
            if (s) run().setFontSize(s).run()
            else run().unsetFontSize().run()
          }}
        >
          <option value="">Auto</option>
          {[10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60].map((n) => (
            <option key={n} value={n + 'px'}>
              {n}
            </option>
          ))}
        </select>
        <i />
        {choice('Bold', Bold, () => run().toggleBold().run(), e.isActive('bold'))}
        {choice('Italic', Italic, () => run().toggleItalic().run(), e.isActive('italic'))}
        {choice('Underline', Underline, () => run().toggleUnderline().run(), e.isActive('underline'))}
        {choice('Strike', Strikethrough, () => run().toggleStrike().run(), e.isActive('strike'))}
        <label className="paint icon" title="Text color">
          <Baseline />
          <input
            type="color"
            aria-label="Text color"
            defaultValue="#3755d4"
            onChange={(ev) => {
              ev.target.parentElement?.style.setProperty('--swatch', ev.target.value)
              run().setColor(ev.target.value).run()
            }}
          />
        </label>
        <label className="paint highlight icon" title="Highlight color">
          <Highlighter />
          <input
            type="color"
            aria-label="Highlight color"
            defaultValue="#ffe589"
            onChange={(ev) => {
              ev.target.parentElement?.style.setProperty('--swatch', ev.target.value)
              run().setHighlight({ color: ev.target.value }).run()
            }}
          />
        </label>
        {choice('Clear formatting', RemoveFormatting, () => run().unsetAllMarks().clearNodes().run())}
        <i />
        {(
          [
            ['left', AlignLeft],
            ['center', AlignCenter],
            ['right', AlignRight],
            ['justify', AlignJustify],
          ] as const
        ).map(([align, I]) => (
          <span key={align}>
            {choice(
              'Align ' + align,
              I,
              () => run().setTextAlign(align).run(),
              e.isActive({ textAlign: align }),
            )}
          </span>
        ))}
        <i />
        {choice('Bulleted list', List, () => run().toggleBulletList().run(), e.isActive('bulletList'))}
        {choice(
          'Numbered list',
          ListOrdered,
          () => run().toggleOrderedList().run(),
          e.isActive('orderedList'),
        )}
        {choice('Checklist', ListChecks, () => run().toggleTaskList().run(), e.isActive('taskList'))}
        {choice('Quote', Quote, () => run().toggleBlockquote().run(), e.isActive('blockquote'))}
        {choice('Code block', CodeXml, () => run().toggleCodeBlock().run(), e.isActive('codeBlock'))}
        <i />
        {choice(
          'Link',
          Link2,
          () => {
            setError('')
            edit(e.getAttributes('link').href || 'https://')
          },
          e.isActive('link'),
        )}
        {choice('Insert table', Table2, () =>
          run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
        )}
        {choice('Divider', Minus, () => run().setHorizontalRule().run())}
        {e.isActive('table') && (
          <select
            aria-label="Table actions"
            value=""
            onChange={(ev) => {
              const action = ev.target.value as
                'addRowAfter' | 'addColumnAfter' | 'deleteRow' | 'deleteColumn' | 'deleteTable'
              if (action) run()[action]().run()
            }}
          >
            <option value="">Table actions</option>
            <option value="addRowAfter">Add row</option>
            <option value="addColumnAfter">Add column</option>
            <option value="deleteRow">Remove row</option>
            <option value="deleteColumn">Remove column</option>
            <option value="deleteTable">Delete table</option>
          </select>
        )}
      </div>
      {(arrows.left || arrows.right) && (
        <Icon
          disabled={!arrows.right}
          className="step next"
          label="More formatting tools"
          onClick={() => page(1)}
        >
          <ChevronRight />
        </Icon>
      )}
      {url !== undefined && (
        <Modal
          title={e.isActive('link') ? 'Edit link' : 'Insert link'}
          icon={Link2}
          returnFocus={false}
          close={() => {
            edit(undefined)
            e.commands.focus()
          }}
        >
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault()
              const value = url.trim()
              if (!value) run().extendMarkRange('link').unsetLink().run()
              else {
                if (!safeLink(value) || !URL.canParse(value))
                  return setError('Enter a valid http, https or mailto address.')
                run().extendMarkRange('link').setLink({ href: value }).run()
              }
              edit(undefined)
            }}
          >
            <label>
              Link address
              <input
                data-focus
                value={url}
                onFocus={(ev) => ev.target.select()}
                onChange={(ev) => edit(ev.target.value)}
              />
            </label>
            {error ? (
              <Problem>{error}</Problem>
            ) : (
              <small>Use https:// or mailto: for email. Leave blank to remove the link.</small>
            )}
            <div className="row actions">
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  edit(undefined)
                  e.commands.focus()
                }}
              >
                Cancel
              </button>
              <button className="primary">Apply link</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
