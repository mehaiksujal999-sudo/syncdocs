import {
  Check,
  MessageSquareText,
  Undo2,
  Send,
  Pencil,
  Trash2,
  AlertCircle,
  TextSelect,
} from 'lucide-react'
import { useEditorState } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Editor } from '@tiptap/react'
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from '@tiptap/y-tiptap'
import * as Y from 'yjs'
import { identity, type User, type Doc, type Thread } from '../../../../packages/shared/models'

import { api, date, report } from '../api'
import { Flyout } from '../components/ui/Flyout'
import { Avatar, Empty, Skeleton, Problem, Modal, useConfirm } from '../ui'
import { Pages } from './Panels'
function selection(editor: Editor) {
  const { from, to } = editor.state.selection
  const quote = editor.state.doc.textBetween(from, to, ' ').slice(0, 300)
  const state = ySyncPluginKey.getState(editor.state)
  if (!state || !quote) throw new Error('Select some text in the document first.')
  const anchor = (pos: number) =>
    btoa(
      String.fromCharCode(
        ...Y.encodeRelativePosition(
          absolutePositionToRelativePosition(pos, state.type, state.binding.mapping),
        ),
      ),
    )
  return { startAnchor: anchor(from), endAnchor: anchor(to), quote }
}
export function locate(editor: Editor, t: Thread, d: Doc) {
  const state = ySyncPluginKey.getState(editor.state)
  if (!state || d.generation !== t.generation) return null
  try {
    const offset = (anchor: string) =>
      relativePositionToAbsolutePosition(
        state.doc,
        state.type,
        Y.decodeRelativePosition(Uint8Array.from(atob(anchor), (c) => c.charCodeAt(0))),
        state.binding.mapping,
      )
    const from = offset(t.startAnchor),
      to = offset(t.endAnchor)
    return from !== null &&
      to !== null &&
      from < to &&
      to <= editor.state.doc.content.size &&
      editor.state.doc.textBetween(from, to).length
      ? { from, to }
      : null
  } catch {
    return null
  }
}
// Decorations belong to the open panel, never to the shared document or its exports.
const annotations = new PluginKey<DecorationSet>('threads')
function useAnchors(editor: Editor, threads: Thread[] | undefined, d: Doc) {
  useEffect(() => {
    const plugin = new Plugin<DecorationSet>({
      key: annotations,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, previous) => tr.getMeta(annotations) ?? previous.map(tr.mapping, tr.doc),
      },
      props: { decorations: (state) => annotations.getState(state) },
    })
    editor.registerPlugin(plugin)
    return () => {
      if (!editor.isDestroyed) editor.unregisterPlugin(annotations)
    }
  }, [editor])
  useEffect(() => {
    const paint = () => {
      if (editor.isDestroyed) return
      const marks = (threads ?? []).flatMap((t) => {
        const r = !t.resolvedAt && locate(editor, t, d)
        return r ? [Decoration.inline(r.from, r.to, { class: 'annotated' })] : []
      })
      editor.view.dispatch(
        editor.state.tr.setMeta(annotations, DecorationSet.create(editor.state.doc, marks)),
      )
    }
    // Wait for Yjs to finish updating its mapping before resolving relative positions.
    let frame = requestAnimationFrame(paint)
    const queue = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(paint)
    }
    editor.on('update', queue)
    return () => {
      cancelAnimationFrame(frame)
      editor.off('update', queue)
    }
  }, [editor, threads, d])
}
export function Comments({
  d,
  user,
  editor,
  synced,
}: {
  d: Doc
  user: User
  editor: Editor
  synced: boolean
}) {
  const [page, go] = useState(1),
    [content, set] = useState('')
  const base = '/documents/' + d.id + '/comments'
  const q = useQuery({
    queryKey: [base, page, d.grant, d.generation],
    gcTime: 0,
    queryFn: () => api<Thread[]>(base + '?page=' + page),
    refetchInterval: 3000,
  })
  const { ask, confirmation } = useConfirm()
  const [editing, edit] = useState<{ path: string; body: string }>()
  const [busy, working] = useState(false)
  useAnchors(editor, q.data, d)
  const quote = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { from, to } = editor.state.selection
      return editor.state.doc.textBetween(from, Math.min(from + 150, to), ' ').trim()
    },
  })
  const write = d.role !== 'VIEWER'
  async function change(path: string, method = 'POST', body?: unknown) {
    try {
      working(true)
      await api(path, method, body)
      await q.refetch()
      return true
    } catch (e) {
      report(e)
      return false
    } finally {
      working(false)
    }
  }

  return (
    <div className="stack comments">
      {write && (
        <form
          className="composer stack"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              if (
                await change(base, 'POST', { content, ...selection(editor), generation: d.generation })
              ) {
                set('')
                go(1)
              }
            } catch (error) {
              report(error)
            }
          }}
        >
          <div className="row target">
            <TextSelect />
            <span className="truncate">
              {quote ? '“' + quote + '”' : 'Select text in the document to comment'}
            </span>
          </div>
          <textarea
            aria-label="Comment"
            maxLength={4000}
            required
            placeholder="Write a comment…"
            value={content}
            onChange={(e) => set(e.target.value)}
          />
          <div className="row spread">
            <Avatar {...identity(user)} />
            <button className="primary" disabled={!synced || !quote || !content.trim() || busy}>
              Add comment
            </button>
          </div>
          {!synced && (
            <small className="warning">
              <AlertCircle />
              Wait for the document to sync before posting.
            </small>
          )}
        </form>
      )}
      {q.isPending && <Skeleton />}
      {q.isError && <Problem>Comments unavailable. Retrying…</Problem>}
      {q.data?.length === 0 && (
        <Empty icon={MessageSquareText} title="No comments yet">
          <p>Discussions about this document will appear here.</p>
        </Empty>
      )}
      {q.data?.map((t) => {
        const path = '/comments/' + t.id,
          range = locate(editor, t, d)
        return (
          <article className="thread stack" key={t.id}>
            <div className="row spread">
              <span className={t.resolvedAt ? 'resolved row' : 'thread-state row'}>
                <span className="dot" />
                {t.resolvedAt ? 'Resolved' : 'Open'}
              </span>
              {write && (
                <button
                  className="row resolve"
                  disabled={busy}
                  onClick={() => change(path + (t.resolvedAt ? '/reopen' : '/resolve'))}
                >
                  {t.resolvedAt ? (
                    <>
                      <Undo2 />
                      Reopen
                    </>
                  ) : (
                    <>
                      <Check />
                      Resolve
                    </>
                  )}
                </button>
              )}
            </div>
            <button
              className="excerpt"
              disabled={!range}
              onClick={() => {
                const current = locate(editor, t, d)
                if (current) editor.chain().focus().setTextSelection(current).scrollIntoView().run()
                else report(new Error('Original selection unavailable.'))
              }}
            >
              {range ? '“' + t.quote + '”' : 'Original selection unavailable · ' + t.quote}
            </button>
            {[t, ...t.replies].map((m) => {
              const endpoint = m === t ? path : '/replies/' + m.id
              const own = m.author.id === user.id
              return (
                <div className="post" key={m.id}>
                  <div className="row">
                    <Avatar {...identity(m.author)} />
                    <div className="grow min-w-0">
                      <b>{m.author.name}</b>
                      <small>{date(m.createdAt)}</small>
                    </div>
                    {write && (own || d.role === 'OWNER') && (
                      <Flyout label={'Message actions for ' + m.author.name}>
                        {own && (
                          <button onClick={() => edit({ path: endpoint, body: m.content })}>
                            <Pencil />
                            Edit
                          </button>
                        )}
                        <button
                          className="danger"
                          onClick={() =>
                            ask({
                              title: m === t ? 'Delete discussion?' : 'Delete reply?',
                              detail:
                                m === t
                                  ? 'The comment and all its replies will be removed.'
                                  : 'This reply will be removed for everyone.',
                              action: 'Confirm deletion',
                              danger: true,
                              proceed: () => change(endpoint, 'DELETE'),
                            })
                          }
                        >
                          <Trash2 />
                          Delete
                        </button>
                      </Flyout>
                    )}
                  </div>
                  <p className="message">{m.content}</p>
                </div>
              )
            })}
            {write && !t.resolvedAt && (
              <form
                className="row response"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  if (await change(path + '/replies', 'POST', Object.fromEntries(new FormData(form))))
                    form.reset()
                }}
              >
                <input
                  name="content"
                  required
                  maxLength={4000}
                  aria-label="Reply"
                  placeholder="Write a reply…"
                />
                <button className="icon" aria-label="Send reply" title="Send reply" disabled={busy}>
                  <Send />
                </button>
              </form>
            )}
          </article>
        )
      })}
      <Pages page={page} count={q.data?.length} go={go} />
      {editing && (
        <Modal title="Edit message" icon={Pencil} close={() => edit(undefined)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await change(editing.path, 'PATCH', Object.fromEntries(new FormData(e.currentTarget))))
                edit(undefined)
            }}
          >
            <textarea
              data-focus
              name="content"
              aria-label="Message"
              maxLength={4000}
              required
              defaultValue={editing.body}
            />
            <button disabled={busy} className="primary">
              Save message
            </button>
          </form>
        </Modal>
      )}
      {confirmation}
    </div>
  )
}
