import { labelColor } from './components/labelColor'
import { remember } from './api'
import * as Dialog from '@radix-ui/react-dialog'
import { Moon, Sun, X, CircleAlert, CircleCheck, LoaderCircle, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

export function Modal({
  title,
  close,
  children,
  wide = false,
  className = '',
  icon: Glyph,
  returnFocus = true,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
  className?: string
  icon?: LucideIcon
  returnFocus?: boolean
}) {
  const [trigger] = useState(() => document.activeElement)
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={'modal ' + (wide ? 'wide ' : '') + className}
          onOpenAutoFocus={(event) => {
            const field = (event.target as HTMLElement).querySelector<HTMLElement>('[data-focus]')
            if (field) {
              event.preventDefault()
              field.focus()
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (
              returnFocus &&
              trigger instanceof HTMLElement &&
              trigger.isConnected &&
              !trigger.closest('[inert],[aria-hidden=true]')
            )
              trigger.focus({ preventScroll: true })
          }}
        >
          <div className="row modal-heading">
            {Glyph && (
              <span className="symbol">
                <Glyph />
              </span>
            )}
            <Dialog.Title className="grow">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Icon label="Close">
                <X />
              </Icon>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

type Decision = { title: string; detail: string; action: string; proceed: () => void; danger?: boolean }
export function useConfirm() {
  const [question, ask] = useState<Decision>()
  const close = () => ask(undefined)
  const confirmation = question && (
    <Modal
      title={question.title}
      close={close}
      className={question.danger ? 'caution' : ''}
      icon={CircleAlert}
    >
      <p className="muted">{question.detail}</p>
      <div className="row actions">
        <button className="secondary" data-focus onClick={close}>
          Cancel
        </button>
        <button
          className={'primary ' + (question.danger ? 'destructive' : '')}
          onClick={() => {
            close()
            question.proceed()
          }}
        >
          {question.action}
        </button>
      </div>
    </Modal>
  )
  return { ask, confirmation }
}

export function Icon({
  label,
  children,
  className = '',
  ...attrs
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" title={label} aria-label={label} className={'icon ' + className} {...attrs}>
      {children}
    </button>
  )
}
export function Brand() {
  return (
    <Link to="/" className="brand">
      <img src="/mark.svg" alt="" />
      SyncDocs
    </Link>
  )
}
export function Avatar({ name, color }: { name: string; color?: string }) {
  return (
    <span
      title={name}
      className="avatar"
      style={{ backgroundColor: color ? labelColor(color) : undefined }}
    >
      {name
        .trim()
        .split(/\s+/)
        .map((w) => Array.from(w)[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Theme({ withLabel = false }: { withLabel?: boolean }) {
  const [dark, set] = useState(document.documentElement.classList.contains('dark'))
  const label = dark ? 'Light theme' : 'Dark theme'
  return (
    <Icon
      label={label}
      onClick={() => {
        document.documentElement.classList.toggle('dark', !dark)
        remember('theme', dark ? 'light' : 'dark')
        set(!dark)
      }}
    >
      {dark ? <Sun /> : <Moon />}
      {withLabel && label}
    </Icon>
  )
}
export function Notices() {
  const [msg, set] = useState<{ text: string; error: boolean }>()
  useEffect(() => {
    let timer: number
    const show = (event: Event) => {
      set((event as CustomEvent).detail)
      clearTimeout(timer)
      timer = window.setTimeout(() => set(undefined), 5500)
    }
    window.addEventListener('notice', show)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('notice', show)
    }
  }, [])
  return msg ? (
    <div role={msg.error ? 'alert' : 'status'} className={'toast ' + (msg.error ? 'failure' : '')}>
      {msg.error ? <CircleAlert /> : <CircleCheck />}
      {msg.text}
      <Icon label="Dismiss message" onClick={() => set(undefined)}>
        <X />
      </Icon>
    </div>
  ) : null
}
export function Loading({ label = 'Opening workspace…' }: { label?: string }) {
  return (
    <div className="loading row" role="status">
      <LoaderCircle className="animate-spin" />
      {label}
    </div>
  )
}
export function Empty({
  title,
  icon: Glyph,
  children,
}: {
  title: string
  icon: LucideIcon
  children?: ReactNode
}) {
  return (
    <div className="blank">
      <span className="symbol">
        <Glyph />
      </span>
      <h2>{title}</h2>
      {children}
    </div>
  )
}
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div className="error row" role="alert">
      <CircleAlert />
      <span>{children}</span>
    </div>
  )
}
export function Skeleton({ cards = false }: { cards?: boolean }) {
  return (
    <div role="status" className={cards ? 'cards' : 'stack'}>
      <span className="sr-only">Loading…</span>
      {Array.from({ length: cards ? 6 : 2 }, (_, i) => (
        <div className="skeleton animate-pulse" key={i} />
      ))}
    </div>
  )
}
