import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Ellipsis } from 'lucide-react'

// Use native buttons and tab order. Place the actions above the trigger near the viewport edge.
export function Flyout({
  label,
  children,
  trigger,
  className = '',
}: {
  label: string
  children: ReactNode
  trigger?: ReactNode
  className?: string
}) {
  const [open, set] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const close = () => {
    set(false)
    button.current?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    if (!open) return
    const el = menu.current!
    const place = () => {
      const r = button.current!.getBoundingClientRect()
      const height = el.offsetHeight
      el.style.left = Math.max(8, Math.min(r.right, innerWidth - 8) - el.offsetWidth) + 'px'
      el.style.top =
        Math.max(8, r.bottom + height + 12 < innerHeight ? r.bottom + 6 : r.top - height - 6) + 'px'
    }
    const outside = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) set(false)
    }
    place()
    el.querySelector('button')?.focus({ preventScroll: true })
    window.addEventListener('resize', place)
    document.addEventListener('scroll', place, true)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('resize', place)
      document.removeEventListener('scroll', place, true)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  return (
    <div
      ref={wrap}
      className="flyout"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          close()
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          if (!open) return set(true)
          const items = Array.from(menu.current!.querySelectorAll('button:not(:disabled)'))
          const index = items.indexOf(document.activeElement as Element)
          if (items.length)
            (
              items[
                (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
              ] as HTMLElement
            ).focus()
        }
      }}
    >
      <button
        type="button"
        className={className || 'icon'}
        ref={button}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={label}
        aria-label={label}
        onClick={() => set(!open)}
      >
        {trigger ?? <Ellipsis />}
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="group"
          aria-label="Available actions"
          className="menu"
          onClick={(e) => {
            if ((e.target as Element).closest('button')) close()
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
