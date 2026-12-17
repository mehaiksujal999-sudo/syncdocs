import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { EditorContent, useEditor } from '@tiptap/react'
import * as Y from 'yjs'
import {
  Copy,
  Link2,
  Users,
  LockKeyhole,
  History,
  Bookmark,
  ChevronRight,
  Clock3,
  RotateCcw,
  Check,
  UserPlus,
} from 'lucide-react'
import { identity } from '../../../../packages/shared/models'
import type { Doc, Member, Version, Activity } from '../../../../packages/shared/models'
import { api, copy, date, report } from '../api'
import { Avatar, Modal, Skeleton, Empty, Problem, useConfirm } from '../ui'
import { extensions } from './extensions'
import { reload, type Stats } from './live'
export function Pages({ page, count, go }: { page: number; count?: number; go: (n: number) => void }) {
  return (
    <div className="row pages">
      {page > 1 && (
        <button className="secondary" onClick={() => go(page - 1)}>
          Previous
        </button>
      )}
      {count === 30 && (
        <button className="secondary" onClick={() => go(page + 1)}>
          Next
        </button>
      )}
    </div>
  )
}
export function Sharing({ d, close }: { d: Doc; close: () => void }) {
  const path = '/documents/' + d.id
  const q = useQuery({
    queryKey: ['members', d.id],
    queryFn: () => api<Member[]>(path + '/members'),
    enabled: d.role === 'OWNER',
    refetchInterval: 10000,
  })
  const pending = useQuery({
    queryKey: ['invitations', d.id],
    enabled: d.role === 'OWNER',
    queryFn: () =>
      api<{ id: string; invitedEmail: string; role: string; expiresAt: string }[]>(
        path + '/invitations',
      ),
    refetchInterval: 15000,
  })
  const { ask, confirmation } = useConfirm()
  const [error, setError] = useState('')
  const [link, set] = useState('')
  const [issuing, send] = useState(false)
  async function change(id: string, role?: string) {
    try {
      await api(path + '/members/' + id, role ? 'PATCH' : 'DELETE', role ? { role } : undefined)
      q.refetch()
      set('')
    } catch (e) {
      report(e)
    }
  }
  const options = (
    <>
      <option value="VIEWER">Viewer</option>
      <option value="EDITOR">Editor</option>
    </>
  )
  return (
    <Modal title="Share document" icon={Users} className="sharing" close={close}>
      <p className="shared-title">{d.title}</p>
      {d.role === 'OWNER' && (
        <>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              set('')
              send(true)
              setError('')
              try {
                const r = await api<{ token: string }>(
                  path + '/invitations',
                  'POST',
                  Object.fromEntries(new FormData(form)),
                )
                set(location.origin + '/invite#' + r.token)
                pending.refetch()
                form.reset()
              } catch (e) {
                setError((e as Error).message)
              } finally {
                send(false)
              }
            }}
          >
            <div className="row invite-fields">
              <label className="grow min-w-0">
                Registered email
                <input
                  data-focus
                  type="email"
                  name="email"
                  required
                  placeholder="teammate@example.com"
                />
              </label>
              <select name="role" aria-label="Invitation role">
                {options}
              </select>
            </div>
            {error && <Problem>{error}</Problem>}
            <div className="row invite-action">
              <small>Viewers can read. Editors can also write and comment.</small>
              <button className="primary" disabled={issuing}>
                <UserPlus />
                {issuing ? 'Creating…' : 'Create invitation'}
              </button>
            </div>
          </form>
          {link && (
            <div className="stack private-link">
              <small role="status">
                Share this private link with the invited account within 48 hours.
              </small>
              <div className="row">
                <input
                  aria-label="Invitation link"
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                />
                <button aria-label="Copy invitation" className="secondary" onClick={() => copy(link)}>
                  <Copy />
                  Copy
                </button>
              </div>
            </div>
          )}
          {pending.isError && <Problem>Couldn’t load pending invitations.</Problem>}
          {!!pending.data?.length && (
            <section className="stack split">
              <h3>Pending invitations</h3>
              {pending.data.map((i) => (
                <div className="row spread member" key={i.id}>
                  <span className="truncate">
                    {i.invitedEmail}
                    <small>
                      {i.role === 'EDITOR' ? 'Editor' : 'Viewer'} · expires {date(i.expiresAt)}
                    </small>
                  </span>
                  <button
                    className="danger"
                    onClick={async () => {
                      try {
                        await api(path + '/invitations/' + i.id, 'DELETE')
                        set('')
                        await pending.refetch()
                      } catch (e) {
                        report(e)
                      }
                    }}
                  >
                    Cancel link
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
      <section className="stack split">
        <h3>{d.role === 'OWNER' ? 'People with access' : 'Document owner'}</h3>
        <div className="row member">
          <Avatar {...identity(d.owner)} />
          <b className="grow">{d.owner.name}</b>
          <span className="muted">Owner</span>
        </div>
        {d.role === 'OWNER' && (
          <>
            {q.isPending && <Skeleton />}
            {q.isError && <Problem>Couldn’t load collaborators.</Problem>}
            {q.data?.map((m) => (
              <div key={m.user.id} className="member row">
                <Avatar {...identity(m.user)} />
                <div className="grow min-w-0">
                  <b>{m.user.name}</b>
                  <small className="truncate" title={m.user.email}>
                    {m.user.email}
                  </small>
                </div>
                <select
                  aria-label={'Role for ' + m.user.name}
                  value={m.role}
                  onChange={(e) => change(m.user.id, e.target.value)}
                >
                  {options}
                </select>
                <button
                  className="danger"
                  onClick={() =>
                    ask({
                      title: 'Remove access?',
                      detail: m.user.name + ' will lose access to this document and its history.',
                      action: 'Remove access',
                      danger: true,
                      proceed: () => change(m.user.id),
                    })
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </>
        )}
      </section>
      <div className="split stack">
        <div className="row muted">
          <LockKeyhole />
          Only people with access can open this link.
        </div>
        <div className="row spread">
          <button className="secondary" onClick={() => copy(location.origin + '/doc/' + d.id)}>
            <Link2 />
            Copy document link
          </button>
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      </div>
      {confirmation}
    </Modal>
  )
}
function ReadOnly({ snapshot }: { snapshot: string }) {
  const y = useMemo(() => {
    const y = new Y.Doc()
    Y.applyUpdate(
      y,
      Uint8Array.from(atob(snapshot), (c) => c.charCodeAt(0)),
    )
    return y
  }, [snapshot])
  useEffect(() => () => y.destroy(), [y])
  const editor = useEditor(
    {
      extensions: extensions(y),
      editable: false,
      editorProps: { attributes: { 'aria-label': 'Version preview', 'aria-readonly': 'true' } },
    },
    [y],
  )
  return <EditorContent editor={editor} className="preview" />
}
export function Versions({ d, sync }: { d: Doc; sync: string }) {
  const [page, go] = useState(1),
    [v, select] = useState<Version & { snapshot: string }>()
  const path = '/documents/' + d.id + '/versions'
  const q = useQuery({
    queryKey: [path, page, d.grant, d.generation],
    gcTime: 0,
    queryFn: () => api<Version[]>(path + '?page=' + page),
    refetchInterval: 10000,
  })
  const owner = d.role === 'OWNER'
  const { ask, confirmation } = useConfirm()
  const [busy, setBusy] = useState(false)
  return (
    <div className="stack versions">
      {owner && (
        <form
          className="stack composer"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            setBusy(true)
            try {
              await api(path, 'POST', Object.fromEntries(new FormData(form)))
              go(1)
              q.refetch()
              form.reset()
            } catch (e) {
              report(e)
            } finally {
              setBusy(false)
            }
          }}
        >
          <label>
            Name a checkpoint
            <input
              name="versionName"
              required
              aria-label="Version name"
              maxLength={100}
              placeholder="e.g. Ready for review"
            />
          </label>
          {sync !== 'Synchronized' && (
            <small>Wait for the document to sync before saving a version.</small>
          )}
          <button className="primary" disabled={busy || sync !== 'Synchronized'}>
            <Bookmark />
            Save version
          </button>
        </form>
      )}
      {q.isPending && <Skeleton />}
      {q.isError && <Problem>History unavailable. Retrying…</Problem>}
      {q.data?.length === 0 && (
        <Empty title="No checkpoints yet" icon={History}>
          <p>Saved versions will appear here for review.</p>
        </Empty>
      )}
      {q.data?.length ? (
        <div className="timeline">
          <h3>Saved versions</h3>
          {q.data.map((v) => (
            <button
              key={v.id}
              className="event row"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  select(await api<Version & { snapshot: string }>(path + '/' + v.id))
                } catch (e) {
                  report(e)
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Clock3 />
              <span className="grow">
                <b>{v.versionName}</b>
                <small>{date(v.createdAt)}</small>
                <small>{v.creator?.name || 'System'}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      ) : null}
      <Pages page={page} count={q.data?.length} go={go} />
      {v && (
        <Modal wide title={v.versionName} icon={History} close={() => select(undefined)}>
          <p className="muted">
            {date(v.createdAt)} · {v.creator?.name || 'System'} · Read-only preview
          </p>
          <ReadOnly snapshot={v.snapshot} />
          {owner && (
            <div className="actions row">
              <button className="secondary" onClick={() => select(undefined)}>
                Close preview
              </button>
              <button
                className="primary"
                disabled={sync !== 'Synchronized' || busy}
                onClick={() =>
                  ask({
                    title: 'Restore for everyone?',
                    action: 'Confirm restore',
                    detail:
                      'The current server draft will be saved as a checkpoint. Unsynced edits stay in the previous generation.',
                    proceed: async () => {
                      setBusy(true)
                      try {
                        await api(path + '/' + v.id + '/restore', 'POST', {
                          expectedGeneration: d.generation,
                        })
                        await reload(d.id)
                      } catch (e) {
                        report(e)
                      } finally {
                        setBusy(false)
                      }
                    },
                  })
                }
              >
                <RotateCcw />
                Restore version
              </button>
            </div>
          )}
          {confirmation}
        </Modal>
      )}
    </div>
  )
}
export function Events({ d }: { d: Doc }) {
  const [page, go] = useState(1)
  const path = '/documents/' + d.id + '/activity'
  const q = useQuery({
    queryKey: [path, page, d.grant, d.generation],
    gcTime: 0,
    queryFn: () => api<Activity[]>(path + '?page=' + page),
    refetchInterval: 10000,
  })
  return (
    <>
      {q.isPending && <Skeleton />}
      {q.isError && <Problem>Activity unavailable. Retrying…</Problem>}
      {q.data?.length === 0 && <Empty title="No activity yet" icon={Clock3} />}
      {q.data?.map((a) => (
        <div className="event row" key={a.id}>
          {a.user ? <Avatar {...identity(a.user)} /> : <Clock3 />}
          <div>
            <b>{a.user?.name || 'System'}</b> {a.action}
            <small>{date(a.createdAt)}</small>
          </div>
        </div>
      ))}
      <Pages page={page} count={q.data?.length} go={go} />
    </>
  )
}
export function Insights({ stats: s, d }: { stats: Stats; d: Doc }) {
  const [size, update] = useState(0)
  useEffect(() => {
    const measure = () => {
      if (s.live) update(Y.encodeStateAsUpdate(s.live.ydoc).byteLength)
    }
    measure()
    const t = setInterval(measure, 3000)
    return () => clearInterval(t)
  }, [s.live])
  return (
    <div className="stack insights">
      <h3 className="row" data-state={s.sync}>
        <span className="dot" />
        {s.sync}
        {s.sync === 'Synchronized' && <Check />}
      </h3>
      {[
        ['WebSocket', s.status],
        ['People online', s.peers.length],

        ['IndexedDB', s.local],
        ['Reconnect attempts', s.attempts],
        ['Last sync', s.when?.toLocaleTimeString() || 'Waiting'],
        ['Encoded state', size.toLocaleString() + ' bytes'],
        ['Generation', d.generation],
        ['Role', d.role],
      ].map(([k, v]) => (
        <div className="row spread" key={k}>
          <span>{k}</span>
          <strong>{v}</strong>
        </div>
      ))}
      <small>
        New edits enter the server journal before acknowledgement. Snapshots are compacted separately.
        Size includes Yjs metadata.
      </small>
    </div>
  )
}
