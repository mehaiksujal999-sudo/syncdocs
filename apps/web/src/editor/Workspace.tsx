import { useState, useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { type Editor, EditorContent, useEditor } from '@tiptap/react'
import {
  ArrowLeft,
  Share2,
  Activity,
  History,
  FileText,
  FileDown,
  Printer,
  Clock3,
  Users,
  FileLock2,
  RefreshCw,
  HardDrive,
  Eye,
  MessageSquareText,
  X,
  CloudCheck,
  CloudOff,
  Maximize2,
  Minimize2,
} from 'lucide-react'
import { identity, cacheKey, type User, type Doc } from '../../../../packages/shared/models'
import { api, ApiError, changed, report } from '../api'
import { Avatar, Icon, Loading, Theme, Empty, Modal } from '../ui'
import { useLive, metaKey, reload, type Stats, type Live } from './live'
import { extensions, safeLink } from './extensions'
import { Sharing, Versions, Events, Insights } from './Panels'
import { Comments } from './Comments'
import Toolbar from './Toolbar'
import { Flyout } from '../components/ui/Flyout'
import { download } from './exports'
export default function Workspace({ user }: { user: User }) {
  const { id = '' } = useParams()
  const q = useQuery({
    queryKey: metaKey(id),
    queryFn: () => api<Doc>('/documents/' + id),
    refetchInterval: 6000,
    gcTime: 0,
    refetchOnMount: 'always',
  })
  useEffect(() => {
    api('/documents/' + id + '/open', 'POST').catch(() => undefined)
  }, [id])
  if (q.isPending) return <Loading />
  if (!q.data || (q.error instanceof ApiError && [401, 403, 404].includes(q.error.status)))
    return (
      <main className="center">
        <Empty icon={FileLock2} title="Document unavailable">
          <p>
            {q.error instanceof ApiError && [401, 403, 404].includes(q.error.status)
              ? 'The document may be in the trash or your access may have changed.'
              : 'Check your connection and try opening the document again.'}
          </p>
          <Link to="/app" className="primary">
            Back to workspace
          </Link>
        </Empty>
      </main>
    )
  return <Room user={user} d={q.data} key={cacheKey(user.id, q.data)} />
}
function Room({ user, d }: { user: User; d: Doc }) {
  const stats = useLive(user, d)
  if (!stats.live)
    return (
      <main className="center">
        <p role="status">
          {stats.sync} · {stats.local}
        </p>
        <Link to="/app">Back to workspace</Link>
      </main>
    )
  return <Canvas d={d} user={user} stats={stats} live={stats.live} />
}
function Canvas({ user, d, stats, live }: { user: User; d: Doc; stats: Stats; live: Live }) {
  const [panel, open] = useState(''),
    [sharing, share] = useState(false),
    [people, showPeople] = useState(false),
    [full, expand] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const closePanel = () => {
    open('')
    if (opener.current?.isConnected) opener.current.focus({ preventScroll: true })
  }
  const write = d.role !== 'VIEWER'
  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: extensions(live.ydoc, live, identity(user)),
      editable: write,
      editorProps: {
        handleClick: (_view, _pos, ev) => {
          const href = (ev.target as Element)?.closest?.('a')?.getAttribute('href')
          if (href && safeLink(href) && (!write || ev.ctrlKey || ev.metaKey)) {
            ev.preventDefault()
            window.open(href, '_blank', 'noopener,noreferrer')
            return true
          }
          return false
        },
        attributes: {
          'aria-label': 'Document body',
          role: 'textbox',
          'aria-multiline': 'true',
          spellcheck: 'true',
          'aria-readonly': String(!write),
        },
      },
    },
    [live],
  )
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      if (full) expand(false)
      else if (panel) closePanel()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [panel, full])
  useEffect(() => {
    if (panel) document.getElementById('panel-title')?.focus({ preventScroll: true })
  }, [panel])
  if (!editor) return <Loading />
  const toggle = (key: string) => {
    if (panel === key) {
      closePanel()
      return
    }
    const active = document.activeElement
    opener.current =
      active instanceof HTMLElement
        ? (active.closest('.flyout')?.querySelector('button') ?? active)
        : null
    open(key)
  }
  const PanelIcon =
    panel === 'Comments'
      ? MessageSquareText
      : panel === 'Version history'
        ? History
        : panel === 'Activity'
          ? Clock3
          : Activity
  const synchronized = stats.sync === 'Synchronized'
  return (
    <div className={'workspace ' + (full ? 'focus-mode' : '')}>
      <header className="row">
        <Link to="/app" className="icon" aria-label="Back to workspace">
          <ArrowLeft />
        </Link>
        <span className="file-mark">
          <FileText />
        </span>
        <input
          title={d.title}
          key={d.title}
          className="title"
          aria-label="Document title"
          maxLength={140}
          defaultValue={d.title}
          readOnly={!write || !stats.online}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              e.currentTarget.value = d.title
              e.currentTarget.blur()
            }
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={async (e) => {
            const el = e.currentTarget,
              title = el.value.trim()
            if (!title || title === d.title) {
              el.value = d.title
              return
            }
            try {
              await api('/documents/' + d.id, 'PATCH', { title })
              reload(d.id)
              changed()
            } catch (e) {
              el.value = d.title
              report(e)
            }
          }}
        />

        {!write && (
          <span className="readonly row">
            <Eye />
            View only
          </span>
        )}
        <button
          className="sync row"
          title="Collaboration Insights"
          aria-live="polite"
          data-state={stats.sync}
          onClick={() => toggle('Collaboration Insights')}
        >
          {synchronized ? <CloudCheck /> : stats.sync === 'Offline' ? <CloudOff /> : <RefreshCw />}
          {stats.sync}
        </button>
        <div className="grow" />
        {stats.peers.length > 0 && (
          <button className="faces" title="People online" onClick={() => showPeople(true)}>
            <span className="sr-only">People online ({stats.peers.length}) </span>
            {stats.peers.slice(0, 4).map((u) => (
              <Avatar key={u.id} {...u} />
            ))}
            {stats.peers.length > 4 && <span className="extra">+{stats.peers.length - 4}</span>}
          </button>
        )}
        <Icon label="Comments" aria-pressed={panel === 'Comments'} onClick={() => toggle('Comments')}>
          <MessageSquareText />
        </Icon>
        {write && (
          <Icon
            label="Version history"
            aria-pressed={panel === 'Version history'}
            onClick={() => toggle('Version history')}
          >
            <History />
          </Icon>
        )}
        <button className="primary share" aria-label="Share" onClick={() => share(true)}>
          <Share2 />
          <span>Share</span>
        </button>
        <Flyout label="More options">
          <button onClick={() => toggle('Activity')}>
            <Clock3 />
            Activity
          </button>
          <button onClick={() => toggle('Collaboration Insights')}>
            <Activity />
            Collaboration Insights
          </button>
          <button onClick={() => showPeople(true)}>
            <Users />
            People online
          </button>
          <hr />
          <button onClick={() => window.print()}>
            <Printer />
            Print / Save PDF
          </button>
          {['html', 'txt', 'md'].map((fmt) => (
            <button key={fmt} onClick={() => download(editor, d.title, fmt)}>
              <FileDown />
              Export {fmt.toUpperCase()}
            </button>
          ))}
          <hr />
          <Theme withLabel />
        </Flyout>
      </header>
      {write && (
        <>
          <button className="skip-editor" onClick={() => editor.commands.focus()}>
            Skip formatting tools
          </button>
          <Toolbar editor={editor} />
        </>
      )}
      <div className="stage">
        <main className="desk" aria-label={d.title}>
          <EditorContent editor={editor} className="paper" />
        </main>
        {panel && !full && (
          <aside className="panel" key={panel} aria-labelledby="panel-title">
            <div className="panel-header row">
              <PanelIcon />
              <h2 id="panel-title" tabIndex={-1} className="grow">
                {panel}
              </h2>
              <Icon label="Close sidebar" onClick={closePanel}>
                <X />
              </Icon>
            </div>
            <div className="panel-body">
              {panel === 'Comments' ? (
                <Comments d={d} user={user} editor={editor} synced={stats.sync === 'Synchronized'} />
              ) : panel === 'Version history' ? (
                <Versions d={d} sync={stats.sync} />
              ) : panel === 'Activity' ? (
                <Events d={d} />
              ) : (
                <Insights stats={stats} d={d} />
              )}
            </div>
          </aside>
        )}
      </div>
      <footer className="row">
        <Counts editor={editor} />
        {!write && <span className="mobile-role">View only</span>}
        <div className="grow" />
        <span className={'local row ' + (stats.local === 'Cache unavailable' ? 'danger' : '')}>
          <HardDrive />
          {stats.local}
        </span>
        <button
          className="row"
          onClick={() => {
            expand(false)
            toggle('Collaboration Insights')
          }}
          data-state={stats.sync}
          aria-pressed={panel === 'Collaboration Insights'}
          title="Collaboration Insights"
        >
          <span className="dot" />
          <span className="sr-only">Collaboration Insights, </span>
          {stats.sync} · {stats.peers.length} online
        </button>
        <Icon label={full ? 'Exit full screen' : 'Full screen'} onClick={() => expand(!full)}>
          {full ? <Minimize2 /> : <Maximize2 />}
        </Icon>
      </footer>
      {people && (
        <Modal title="People online" icon={Users} close={() => showPeople(false)}>
          {stats.peers.length === 0 && <p className="muted">Waiting for a connection…</p>}
          {stats.peers.map((u) => (
            <div className="row person" key={u.id}>
              <Avatar {...u} />
              <strong className="grow">
                {u.name}
                {u.id === user.id ? ' (you)' : ''}
              </strong>
              <span className="dot" />
              Online
            </div>
          ))}
        </Modal>
      )}
      {sharing && <Sharing d={d} close={() => share(false)} />}
    </div>
  )
}

// Presence notifications can be much more frequent than document changes.
// Keep text traversal and Unicode counting out of that render path.
function Counts({ editor }: { editor: Editor }) {
  const [counts, setCounts] = useState({ words: 0, characters: 0 })
  useEffect(() => {
    let timer = 0
    const measure = () => {
      if (editor.isDestroyed) return
      const text = editor.getText()
      setCounts({
        words: text.trim() ? text.trim().split(/\s+/).length : 0,
        characters: [...text].length,
      })
    }
    const schedule = () => {
      if (!timer)
        timer = window.setTimeout(() => {
          timer = 0
          measure()
        }, 120)
    }
    measure()
    editor.on('update', schedule)
    return () => {
      clearTimeout(timer)
      editor.off('update', schedule)
    }
  }, [editor])
  return (
    <>
      <span>{counts.words} words</span>
      <span className="chars">{counts.characters} characters</span>
    </>
  )
}
