import { labelColor } from '../components/labelColor'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle, FontSize, Color } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import { TaskList, TaskItem } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import Collaboration from '@tiptap/extension-collaboration'
import CollaborationCaret from '@tiptap/extension-collaboration-caret'
import type { Doc as YDoc } from 'yjs'
import type { Active, Live } from './live'
export function safeLink(url: string) {
  return /^(https?:\/\/|mailto:)/i.test(url)
}
export function extensions(ydoc: YDoc, live?: Live, user?: Active) {
  return [
    StarterKit.configure({
      undoRedo: false,
      link: {
        openOnClick: false,
        isAllowedUri: (url, ctx) => safeLink(url) && ctx.defaultValidate(url),
        defaultProtocol: 'https',
      },
    }),
    TextStyle,
    FontSize,
    Color,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Highlight.configure({ multicolor: true }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit,
    Collaboration.configure({ document: ydoc }),
    ...(live
      ? [
          CollaborationCaret.configure({
            provider: live.provider,
            user,
            render: (peer) => {
              const color = labelColor(peer.color)
              const caret = document.createElement('span')
              caret.className = 'collaboration-carets__caret'
              caret.setAttribute('aria-hidden', 'true')
              caret.style.borderColor = color
              const label = document.createElement('span')
              label.className = 'collaboration-carets__label'
              label.style.backgroundColor = color
              label.textContent = peer.name
              caret.append(label)
              return caret
            },
          }),
        ]
      : []),
  ]
}
