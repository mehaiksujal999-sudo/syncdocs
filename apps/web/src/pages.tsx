import { remember, explain } from './api'
import { Input } from './components/ui/input'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowRight,
  CloudOff,
  History,
  UsersRound,
  Check,
  FileText,
  Bold,
  Italic,
  Underline,
  List,
  Link2,
  ChevronDown,
  AlignLeft,
  MessageSquareText,
  Eye,
  EyeOff,
  LoaderCircle,
} from 'lucide-react'
import { useState } from 'react'
import { api, client, report, useMe } from './api'
import { Cover } from './components/Cover'
import { Brand, Theme, Problem, Icon } from './ui'
import { login, register, type User } from '../../../packages/shared/models'
const repo = import.meta.env.VITE_GITHUB_URL
export function Landing() {
  const { data } = useMe()
  return (
    <div className="landing">
      <nav className="row spread">
        <Brand />
        <div className="row">
          <Theme />
          {data ? (
            <Link className="primary" to="/app">
              Open workspace
            </Link>
          ) : (
            <>
              <Link to="/login">Log in</Link>
              <Link className="primary" to="/register">
                Get started
              </Link>
            </>
          )}
        </div>
      </nav>
      <main className="hero">
        <section>
          <h1>
            Write together.
            <br />
            <span>Work anywhere.</span>
          </h1>
          <p>
            Draft, edit, and leave comments together in real time. Keep writing offline and your changes
            sync when you reconnect.
          </p>
          <Link className="primary" to={data ? '/app' : '/register'}>
            {data ? 'Open workspace' : 'Create a workspace'} <ArrowRight />
          </Link>
        </section>
        <figure aria-label="Editor preview" className="sample">
          <figcaption className="row">
            <FileText />
            Field notes
            <span className="grow" />
            <small>Editor preview</small>
          </figcaption>
          <div className="samplebar row" aria-hidden="true">
            Normal text <ChevronDown />
            <i />
            <Bold />
            <Italic />
            <Underline />
            <i />
            <AlignLeft />
            <List />
            <Link2 />
          </div>
          <article>
            <h2>Along the ridge</h2>
            <p>
              We reached the summit just as <mark>the sun rose</mark> above the clouds. The whole valley
              turned blue.
            </p>
            <h3>Before the next hike</h3>
            <div className="row">
              <Check />
              Sketch the route
            </div>
            <div className="row">
              <Check />
              Compare field notes
            </div>
          </article>
          <div className="sample-note">
            <div className="row">
              <MessageSquareText />
              Comment
            </div>
            Let’s open with this scene.
          </div>
        </figure>
      </main>
      <section aria-label="Features" className="highlights">
        {[
          [
            UsersRound,
            'One shared draft',
            'See teammates’ selections as they type. Yjs combines simultaneous changes into one document.',
          ],
          [
            CloudOff,
            'Room to disconnect',
            'An open draft stays editable offline. Your changes merge when the connection returns.',
          ],
          [
            History,
            'A way back',
            'Name a milestone, preview an earlier draft, and restore it without losing the current version.',
          ],
        ].map(([I, h, t]) => {
          const Glyph = I as typeof History
          return (
            <div key={String(h)}>
              <span className="symbol">
                <Glyph />
              </span>
              <h2>{String(h)}</h2>
              <p>{String(t)}</p>
            </div>
          )
        })}
      </section>
      <footer className="row spread">
        <Brand />
        {repo?.startsWith('https://github.com/') && <a href={repo}>GitHub ↗</a>}
        <Link to="/login">Log in</Link>
      </footer>
    </div>
  )
}
export function Auth({ signup = false }: { signup?: boolean }) {
  const nav = useNavigate(),
    loc = useLocation()
  const {
    register: field,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string; password: string; name?: string }>({
    resolver: zodResolver(signup ? register : login),
  })
  const [error, set] = useState('')
  const [show, reveal] = useState(false)
  return (
    <main className="center auth-page">
      <nav className="row spread">
        <Brand />
        <Theme />
      </nav>
      <form
        className="auth stack"
        noValidate
        onChange={() => set('')}
        onSubmit={handleSubmit(async (values) => {
          try {
            const user = await api<User>(signup ? '/auth/register' : '/auth/login', 'POST', values)
            client.clear()
            client.setQueryData(['me'], user)
            remember('account-change', crypto.randomUUID())
            const from = loc.state?.from
            nav(typeof from === 'string' && /^\/(?:app$|doc\/|invite#)/.test(from) ? from : '/app', {
              replace: true,
            })
          } catch (e) {
            set(explain(e))
          }
        })}
      >
        <Cover index={signup ? 3 : 1} />
        <div>
          <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
          <p className="muted">
            {signup ? 'Start a workspace for your documents.' : 'Log in to your SyncDocs workspace.'}
          </p>
        </div>
        {signup && (
          <div className="form-field">
            <label htmlFor="name">Full name</label>
            <Input
              id="name"
              autoComplete="name"
              placeholder="Your name"
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? 'name-error' : undefined}
              {...field('name')}
            />
            {errors.name && (
              <small role="alert" id="name-error" className="danger">
                Enter a name between 2 and 60 characters.
              </small>
            )}
          </div>
        )}
        <div className="form-field">
          <label htmlFor="email">Email</label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...field('email')}
          />
          {errors.email && (
            <small role="alert" id="email-error" className="danger">
              {errors.email.message}
            </small>
          )}
        </div>
        <div className="form-field">
          <label htmlFor="password">Password</label>
          <div className="secret">
            <Input
              id="password"
              type={show ? 'text' : 'password'}
              autoComplete={signup ? 'new-password' : 'current-password'}
              placeholder={signup ? 'At least 10 characters' : 'Enter your password'}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'pass-error' : undefined}
              {...field('password')}
            />
            <Icon
              label={show ? 'Hide password' : 'Show password'}
              aria-pressed={show}
              onClick={() => reveal(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </Icon>
          </div>
          {errors.password && (
            <small role="alert" id="pass-error" className="danger">
              {signup ? errors.password.message : 'Enter your password.'}
            </small>
          )}
        </div>
        {error && <Problem>{error}</Problem>}
        <button className="primary" disabled={isSubmitting} aria-busy={isSubmitting}>
          {signup ? 'Create account' : 'Log in'}{' '}
          {isSubmitting ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
        </button>
        <p className="muted text-center">
          {signup ? 'Already have an account? ' : 'New to SyncDocs? '}
          <Link className="accent" state={loc.state} to={signup ? '/login' : '/register'}>
            {signup ? 'Log in' : 'Create account'}
          </Link>
        </p>
      </form>
    </main>
  )
}
export function Invite({ user }: { user: User }) {
  const nav = useNavigate()
  return (
    <main className="center auth-page">
      <nav className="row spread">
        <Brand />
        <Theme />
      </nav>
      <div className="auth stack">
        <Cover index={2} />
        <h1>Join a document</h1>
        <p>Accept this invitation as {user.email}.</p>
        <button
          className="primary"
          onClick={async () => {
            try {
              const { id } = await api<{ id: string }>('/invitations/accept', 'POST', {
                token: location.hash.slice(1),
              })
              nav('/doc/' + id, { replace: true })
            } catch (e) {
              report(e)
            }
          }}
        >
          Accept invitation
        </button>
        <Link className="accent text-center" to="/app">
          Back to workspace
        </Link>
      </div>
    </main>
  )
}
