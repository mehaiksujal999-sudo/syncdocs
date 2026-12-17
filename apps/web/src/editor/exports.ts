import DOMPurify from 'dompurify'
import type { Editor } from '@tiptap/react'
import Turndown from 'turndown'
import { gfm } from 'turndown-plugin-gfm'
export function clean(raw: string) {
  const root = DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['form', 'iframe', 'img', 'video', 'audio', 'style', 'object', 'embed', 'source'],
    ALLOWED_URI_REGEXP: /^(https?:|mailto:)/i,
  })
  const box = document.createElement('div')
  if (!root) return ''
  box.append(root)
  box.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
    const allowed = ['color', 'background-color', 'text-align', 'font-size'].map((k) => [
      k,
      el.style.getPropertyValue(k),
    ])
    el.removeAttribute('style')
    for (const [k, v] of allowed)
      if (/^[a-z0-9#%., ()-]+$/i.test(v) && !/(url|var|expression)/i.test(v)) el.style.setProperty(k, v)
  })
  return box.innerHTML
}
export function download(editor: Editor, title: string, format: string) {
  const html = clean(editor.getHTML())
  const md = new Turndown({ headingStyle: 'atx', codeBlockStyle: 'fenced' }).use(gfm)
  const content =
    format === 'txt'
      ? editor.getText()
      : format === 'md'
        ? md.turndown(html)
        : '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;"><title>SyncDocs export</title><style>body{font:16px/1.7 system-ui;max-width:760px;margin:3rem auto}table{border-collapse:collapse}td,th{padding:6px;border:1px solid #bbb}pre{white-space:pre-wrap}</style><body>' +
          html +
          '</body></html>'
  const url = URL.createObjectURL(
    new Blob([content], { type: format === 'html' ? 'text/html' : 'text/plain' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = title.replace(/[^\p{L}\p{N} _-]/gu, '_') + '.' + format
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
