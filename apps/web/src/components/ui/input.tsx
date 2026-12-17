import type { ComponentProps } from 'react'
// Local shadcn/ui Input adaptation. The surrounding label provides the accessible name.
export function Input({ className = '', type, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      type={type}
      className={
        'w-full min-w-0 transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-red-600 ' +
        className
      }
      {...props}
    />
  )
}
