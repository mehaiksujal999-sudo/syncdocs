import { preference, remember } from './api'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Files,
  Clock3,
  Star,
  Users,
  Trash2,
  LayoutGrid,
  List,
  Search,
  Plus,
  PanelLeft,
  Copy,
  PencilLine,
  RotateCcw,
  CloudOff,
  SearchX,
  ArrowDownWideNarrow,
  FilePlus2,
  Keyboard,
  ChevronDown,
  FileText,
  ChevronRight,
  LockKeyhole,
  ChevronLeft,
  X,
} from 'lucide-react'
import type { User, Doc } from '../../../packages/shared/models'
import { api, changed, date, report } from './api'
import { Avatar, Brand, Icon, Modal, Theme, Empty, Problem, Skeleton, useConfirm } from './ui'
import { Account } from './components/Account'
import { Cover, coverIndex } from './components/Cover'
import { Flyout } from './components/ui/Flyout'
import * as Dialog from '@radix-ui/react-dialog'
const views = [
  ['all', 'All documents', Files],
  ['recent', 'Recent', Clock3],
  ['starred', 'Starred', Star],
  ['shared', 'Shared with me', Users],
  ['trash', 'Trash', Trash2],
] as const
export default function Dashboard({ user }: { user: User }) {
  const [view, setView] = useState('all'),
    [grid, setGrid] = useState(preference('layout') !== 'list'),
    [search, setSearch] = useState(''),
    [q, filter] = useState(''),
    [sort, order] = useState('updatedAt'),
    [page, go] = useState(1)
  const input = useRef<HTMLInputElement>(null)
  const { ask, confirmation } = useConfirm()
  const [shortcuts, help] = useState(false)
  const [mobile, setMobile] = useState(matchMedia('(max-width: 760px)').matches)
  const [saving, save] = useState(false),
    [error, setError] = useState('')
  const [profile, setProfile] = useState(false),
    [collapsed, toggle] = useState(matchMedia('(max-width: 760px)').matches)
  const [editing, edit] = useState<Doc | 'new' | null>(null)
  const nav = useNavigate()
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return
      const field = (event.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        input.current?.focus()
        input.current?.select()
      } else if (!field && !event.altKey && !event.metaKey && !event.ctrlKey) {
        if (event.key === '?') help(true)
      } else if (!field && event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        edit('new')
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
  useEffect(() => {
    setError('')
  }, [editing])
  useEffect(() => {
    const query = matchMedia('(max-width: 760px)')
    const sync = () => {
      setMobile(query.matches)
      toggle(query.matches)
    }
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    const t = setTimeout(() => {
      filter(search)
      go(1)
    }, 250)
    return () => clearTimeout(t)
  }, [search])
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['documents', user.id, view, sort, q, page],
    queryFn: () =>
      api<{ items: Doc[]; more: boolean }>(
        '/documents?' + new URLSearchParams({ view, sort, q, page: String(page) }),
      ),
    refetchInterval: 30000,
  })

  const pins = useQuery({
    queryKey: ['documents', user.id, 'starred', 'updatedAt', '', 1],
    queryFn: () => api<{ items: Doc[]; more: boolean }>('/documents?view=starred&sort=updatedAt&page=1'),
    enabled: !collapsed,
    refetchInterval: 30000,
  })
  async function act(d: Doc, action: string, method = 'POST') {
    try {
      await api('/documents/' + d.id + action, method)
      await changed()
      if (action === '/duplicate') report('Document duplicated.')
      if (action === '/restore') report('Document restored.')
    } catch (e) {
      report(e)
    }
  }
  useEffect(() => {
    if (data && !data.items.length && page > 1) go(page - 1)
  }, [data, page])
  const trash = view === 'trash'
  const current = views.find((v) => v[0] === view)!
  const sidebar = (
    <nav className="nav" aria-label="Workspace">
      <div className="row spread nav-heading">
        <Brand />
        <Icon label={mobile ? 'Close navigation' : 'Collapse sidebar'} onClick={() => toggle(true)}>
          {mobile ? <X /> : <PanelLeft />}
        </Icon>
      </div>
      <div className="nav-items">
        <small>Workspace</small>
        {views.map(([key, label, I]) => (
          <button
            key={key}
            aria-current={key === view ? 'page' : undefined}
            className="row"
            onClick={() => {
              setView(key)
              go(1)
              setSearch('')
              filter('')
              if (mobile) toggle(true)
            }}
          >
            <I />
            {label}
          </button>
        ))}
        {!!pins.data?.items.length && (
          <>
            <small>Quick access</small>
            {pins.data.items.slice(0, 5).map((item) => (
              <button
                key={item.id}
                className="row pin"
                aria-label={'Open starred document ' + item.title}
                onClick={() => nav('/doc/' + item.id)}
              >
                <FileText className={'tone' + coverIndex(item.title)} />
                <span className="truncate">{item.title}</span>
              </button>
            ))}
          </>
        )}
      </div>
      <div className="account-block">
        {!mobile && (
          <button className="row" onClick={() => help(true)}>
            <Keyboard />
            Keyboard shortcuts<kbd>?</kbd>
          </button>
        )}
        <button
          className="row profile"
          title="Profile settings"
          onClick={() => {
            if (mobile) toggle(true)
            setProfile(true)
          }}
        >
          <Avatar name={user.name} />
          <span className="truncate grow">
            {user.name}
            <small className="truncate">{user.email}</small>
          </span>
          <ChevronDown />
        </button>
      </div>
    </nav>
  )
  return (
    <div className="dashboard">
      {!collapsed &&
        (mobile ? (
          <Dialog.Root open onOpenChange={(v) => toggle(!v)}>
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content
                className="drawer"
                aria-describedby={undefined}
                onCloseAutoFocus={() => document.getElementById('show-nav')?.focus()}
              >
                <Dialog.Title className="sr-only">Workspace navigation</Dialog.Title>
                {sidebar}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        ) : (
          sidebar
        ))}
      <main className="min-w-0 grow">
        <header className="row library-top">
          {collapsed && (
            <Icon id="show-nav" label="Open navigation" onClick={() => toggle(false)}>
              <PanelLeft />
            </Icon>
          )}
          <div className="search row">
            <Search />
            <input
              ref={input}
              type="search"
              aria-label="Search documents"
              placeholder="Search documents"
              aria-keyshortcuts="Control+k Meta+k"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {!search && <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>}
          </div>
          <div className="grow" />
          <Theme />
          <button className="account row" title="Account" onClick={() => setProfile(true)}>
            <span className="sr-only">Account for {user.name}, </span>
            <Avatar name={user.name} />
          </button>
        </header>
        <section className="library" aria-label="Documents">
          <div className="row spread heading">
            <h1>{current[1]}</h1>
            <button
              className="primary"
              aria-label="New document"
              aria-keyshortcuts="Alt+n"
              onClick={() => edit('new')}
            >
              <Plus />
              New<span> document</span>
            </button>
          </div>
          <div className="row spread filters">
            {view === 'recent' ? (
              <span className="row">
                <Clock3 />
                Last opened
              </span>
            ) : (
              <div className="order row">
                <ArrowDownWideNarrow />
                <select
                  aria-label="Sort documents"
                  value={sort}
                  onChange={(e) => {
                    order(e.target.value)
                    go(1)
                  }}
                >
                  <option value="updatedAt">Last modified</option>
                  <option value="createdAt">Date created</option>
                  <option value="title">Name A–Z</option>
                </select>
                <ChevronDown />
              </div>
            )}
            <div className="switch" role="group" aria-label="Document layout">
              {[true, false].map((v) => (
                <Icon
                  key={String(v)}
                  aria-pressed={grid === v}
                  label={v ? 'Grid' : 'List'}
                  onClick={() => {
                    setGrid(v)
                    remember('layout', v ? 'grid' : 'list')
                  }}
                >
                  {v ? <LayoutGrid /> : <List />}
                </Icon>
              ))}
            </div>
          </div>
          {isError ? (
            <Empty title="Couldn’t load documents" icon={CloudOff}>
              <p role="alert">Check your connection and try again.</p>
              <button className="secondary" onClick={() => refetch()}>
                Retry
              </button>
            </Empty>
          ) : isPending ? (
            <Skeleton cards={grid} />
          ) : !data?.items.length ? (
            <Empty title={q ? 'No matches' : 'No documents yet'} icon={q ? SearchX : current[2]}>
              <p>
                {q
                  ? 'Try a different title or clear the search.'
                  : {
                      all: 'Create your first document to start writing.',
                      recent: 'Your recently opened documents will appear here.',
                      starred: 'Star a document to keep it within reach.',
                      shared: 'You’ll find documents here after accepting an invitation.',
                      trash: 'Documents you move to trash will appear here.',
                    }[current[0]]}
              </p>
              {q ? (
                <button
                  className="secondary"
                  onClick={() => {
                    setSearch('')
                    input.current?.focus()
                  }}
                >
                  Clear search
                </button>
              ) : (
                view === 'all' && (
                  <button className="secondary" onClick={() => edit('new')}>
                    <FilePlus2 />
                    Create your first document
                  </button>
                )
              )}
            </Empty>
          ) : (
            <div className={grid ? 'cards' : 'rows'}>
              {!grid && (
                <div className="list-head" aria-hidden="true">
                  <span>Document</span>
                  <span>Owner</span>
                  <span>Last modified</span>
                  <span>Access</span>
                </div>
              )}
              {data.items.map((d) => (
                <article key={d.id} className="card">
                  {grid && <Cover index={coverIndex(d.title)} />}
                  <div className="doc-name row">
                    <FileText className={'tone' + coverIndex(d.title)} />
                    <h2 className="truncate" title={d.title}>
                      {trash ? d.title : <Link to={'/doc/' + d.id}>{d.title}</Link>}
                    </h2>
                  </div>
                  <span className="owner truncate" title={d.owner.name}>
                    {d.owner.id === user.id ? 'You' : d.owner.name}
                  </span>
                  <time dateTime={d.updatedAt} title={date(d.updatedAt)}>
                    {new Date(d.updatedAt).toLocaleDateString('en', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </time>
                  <span className="access row">
                    {d.shared ? (
                      <>
                        <Users />
                        Shared
                      </>
                    ) : (
                      <>
                        <LockKeyhole />
                        Private
                      </>
                    )}
                  </span>
                  {!trash && (
                    <Icon
                      className="favorite"
                      label={d.favorite ? 'Unstar' : 'Star'}
                      aria-pressed={d.favorite}
                      onClick={() => act(d, '/favorite', d.favorite ? 'DELETE' : 'POST')}
                    >
                      <Star className={d.favorite ? 'gold' : ''} />
                    </Icon>
                  )}
                  <Flyout label={'Actions for ' + d.title}>
                    {trash ? (
                      <>
                        <button onClick={() => act(d, '/restore')}>
                          <RotateCcw />
                          Restore
                        </button>
                        <button
                          className="danger"
                          onClick={() =>
                            ask({
                              title: 'Delete forever?',
                              detail:
                                '“' +
                                d.title +
                                '” and its history will be permanently deleted. This cannot be undone.',
                              action: 'Delete permanently',
                              danger: true,
                              proceed: () => act(d, '/permanent', 'DELETE'),
                            })
                          }
                        >
                          <Trash2 />
                          Delete forever
                        </button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => nav('/doc/' + d.id)}>
                          <FileText />
                          Open document
                        </button>
                        {d.role !== 'VIEWER' && (
                          <>
                            <button onClick={() => edit(d)}>
                              <PencilLine />
                              Rename
                            </button>
                            <button onClick={() => act(d, '/duplicate')}>
                              <Copy />
                              Duplicate
                            </button>
                            {d.role === 'OWNER' && (
                              <>
                                <hr />
                                <button
                                  className="danger"
                                  onClick={() =>
                                    ask({
                                      title: 'Move to trash?',
                                      detail:
                                        'Collaborators will lose access to “' +
                                        d.title +
                                        '” until you restore it.',
                                      action: 'Confirm move',
                                      danger: true,
                                      proceed: () => act(d, '', 'DELETE'),
                                    })
                                  }
                                >
                                  <Trash2 />
                                  Move to trash
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </>
                    )}
                  </Flyout>
                </article>
              ))}
            </div>
          )}
          <div className="row pages">
            {page > 1 && (
              <button onClick={() => go(page - 1)} className="secondary">
                <ChevronLeft />
                Previous
              </button>
            )}
            {data?.more && (
              <button className="secondary" onClick={() => go(page + 1)}>
                Next
                <ChevronRight />
              </button>
            )}
          </div>
        </section>
      </main>
      {editing && (
        <Modal
          icon={editing === 'new' ? FilePlus2 : PencilLine}
          title={editing === 'new' ? 'New document' : 'Rename document'}
          close={() => {
            if (!saving) edit(null)
          }}
        >
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const title = String(new FormData(e.currentTarget).get('title')).trim()
              if (!title) return setError('Enter a document title.')
              save(true)
              try {
                const d = await api<Doc>(
                  '/documents' + (editing === 'new' ? '' : '/' + editing.id),
                  editing === 'new' ? 'POST' : 'PATCH',
                  { title },
                )
                edit(null)
                changed()
                if (editing === 'new') nav('/doc/' + d.id)
              } catch (err) {
                setError((err as Error).message)
              } finally {
                save(false)
              }
            }}
          >
            <label>
              Document title
              <input
                data-focus
                name="title"
                required
                maxLength={140}
                defaultValue={editing === 'new' ? 'Untitled document' : editing.title}
                onFocus={(e) => e.target.select()}
              />
            </label>
            {error && <Problem>{error}</Problem>}
            <div className="row actions">
              <button className="secondary" type="button" disabled={saving} onClick={() => edit(null)}>
                Cancel
              </button>
              <button className="primary" disabled={saving}>
                {editing === 'new' ? 'Create document' : 'Save'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {profile && <Account user={user} close={() => setProfile(false)} />}
      {shortcuts && (
        <Modal icon={Keyboard} title="Keyboard shortcuts" close={() => help(false)}>
          <div className="row spread">
            Search documents<kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
          </div>
          <div className="row spread">
            New document<kbd>Alt N</kbd>
          </div>
          <div className="row spread">
            Close a menu or dialog<kbd>Esc</kbd>
          </div>
          <div className="row spread">
            Show shortcuts<kbd>?</kbd>
          </div>
        </Modal>
      )}
      {confirmation}
    </div>
  )
}
