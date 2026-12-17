// @vitest-environment jsdom
import { it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Theme, Avatar } from '../../apps/web/src/ui'
import { clean } from '../../apps/web/src/editor/exports'
it('offers an accessible theme toggle and readable initials', () => {
  render(
    <>
      <Theme />
      <Avatar name="Maya Kapoor" />
    </>,
  )
  expect(screen.getByText('MK')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }))
  expect(document.documentElement.classList.contains('dark')).toBe(true)
  expect(localStorage.theme).toBe('dark')
})
it('strips executable markup, unsafe links and external CSS from export', () => {
  const value = clean(
    '<b>Hello</b><script>alert(1)</script><a href="javascript:void(0)">Link</a><p style="background:url(https://example.org)">Hi</p>',
  )
  expect(value).toContain('<b>Hello</b>')
  expect(value).not.toMatch(/script|javascript|example.org/)
})
