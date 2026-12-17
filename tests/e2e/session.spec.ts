import { test, expect, type Page, type Browser } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider'
import * as Y from 'yjs'
import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
const tag = randomUUID()
const origin = process.env.APP_ORIGIN!
let server: ChildProcess
const errors: string[] = []
test.afterEach(() => {
  expect(errors.splice(0)).toEqual([])
})
async function start() {
  server = spawn(process.execPath, ['--import', 'tsx', 'apps/api/src/server.ts'], { stdio: 'inherit' })
  await expect
    .poll(async () =>
      fetch('http://127.0.0.1:4011/api/v1/ready')
        .then((r) => r.ok)
        .catch(() => false),
    )
    .toBe(true)
}
async function stop() {
  if (server?.pid && server.exitCode === null && !server.signalCode) {
    const exit = once(server, 'exit')
    server.kill('SIGTERM')
    await exit
  }
}
test.beforeAll(start)
test.afterAll(async () => {
  await stop()
  await db.document.deleteMany({ where: { owner: { email: { endsWith: tag + '@syncdocs.test' } } } })
  await db.user.deleteMany({ where: { email: { endsWith: tag + '@syncdocs.test' } } })
  await db.$disconnect()
})
const email = (name: string) => name + tag + '@syncdocs.test'
const password = 'LongPassword!123'
async function account(browser: Browser, name: string, supplied?: Page) {
  const p = supplied ?? (await browser.newPage({ baseURL: origin }))
  p.setDefaultTimeout(12000)
  p.on('pageerror', (err) => errors.push(err.message))
  await p.goto('/register')
  await p.getByLabel('Full name').fill(name)
  await p.getByLabel('Email').fill(email(name))
  await p.getByLabel('Password', { exact: true }).fill(password)
  await p.getByRole('button', { name: 'Create account' }).click()
  await expect(p.getByText('All documents', { exact: true }).last()).toBeVisible()
  return p
}
const body = (p: Page) => p.locator('.paper .tiptap')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function ready(p: Page) {
  await expect(body(p)).toBeVisible()
  await expect(p.locator('footer')).toContainText('Synchronized')
}
async function create(p: Page) {
  await button(p, 'New document').click()
  await p.getByLabel('Document title').fill('Travel notes')
  await button(p, 'Create document').click()
  await ready(p)
  return p.url().split('/').pop()!
}
async function join(owner: Page, target: Page, name: string, role = 'EDITOR') {
  await button(owner, 'Share').click()
  await owner.getByLabel('Registered email').fill(email(name))
  await owner.getByLabel('Invitation role').selectOption(role)
  await button(owner, 'Create invitation').click()
  const field = owner.getByLabel('Invitation link')
  await field.waitFor()
  const url = await field.inputValue()
  await button(owner, 'Close').click()
  await target.goto(url)
  await button(target, 'Accept invitation').click()
  await ready(target)
}
async function put(p: Page, str: string, first = false) {
  await body(p).focus()
  await p.keyboard.press(first ? 'Control+Home' : 'Control+End')
  await p.keyboard.insertText(str)
}
async function content(p: Page) {
  return body(p).evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement
    copy.querySelectorAll('.collaboration-carets__caret').forEach((x) => x.remove())
    return copy.textContent
  })
}
async function agree(a: Page, b: Page, values: string[]) {
  for (const word of values) for (const p of [a, b]) await expect.poll(() => content(p)).toContain(word)
  await expect.poll(async () => (await content(a)) === (await content(b))).toBe(true)
}
async function request(p: Page, path: string, data?: unknown) {
  const url = origin + '/api/v1/documents/' + path
  const res = await p.request.fetch(url, {
    method: data ? 'POST' : 'GET',
    data,
    headers: { Origin: origin, 'X-SyncDocs': '1' },
  })
  expect(res.status()).toBe(200)
  return (await res.json()).data
}
test('parallel authors, presence, offline convergence, anchors, restore and restart', async ({
  browser,
}) => {
  const a = await account(browser, 'Anika'),
    b = await account(browser, 'Biren')
  const id = await create(a)
  await put(a, 'Intro')
  await a.keyboard.press('Enter')
  await a.keyboard.insertText('Ending')
  await join(a, b, 'Biren')
  await expect(a.locator('footer')).toContainText('2 online')
  await Promise.all([put(a, 'Start ', true), put(b, ' finish')])
  await agree(a, b, ['Start', 'Intro', 'Ending', 'finish'])
  await Promise.all([put(a, ' left'), put(b, ' right')])
  await agree(a, b, ['left', 'right'])
  await expect(a.locator('.paper .collaboration-carets__label').first()).toHaveText('Biren')
  await b.context().setOffline(true)
  await expect(b.locator('footer')).toContainText('Offline')
  await put(b, ' offline')
  await put(a, ' online')
  await expect(b.locator('footer')).toContainText('Saved locally')
  await expect.poll(() => content(a)).not.toContain('offline')
  await b.context().setOffline(false)
  await agree(a, b, ['offline', 'online'])
  await body(a).focus()
  await a.keyboard.press('Control+Home')
  await a.keyboard.press('Shift+End')
  await button(a, 'Comments').click()
  await a.getByLabel('Comment', { exact: true }).fill('Check the opening')
  await button(a, 'Add comment').click()
  await expect(a.locator('.thread')).toContainText('Check the opening')
  await put(b, 'Preface ', true)
  await agree(a, b, ['Preface'])
  await a.locator('.excerpt').click()
  await expect.poll(() => a.evaluate(() => window.getSelection()?.toString())).toContain('Intro')
  await button(b, 'Comments').click()
  await b.getByLabel('Reply', { exact: true }).fill('Reviewed')
  await button(b, 'Send reply').click()
  await expect(a.locator('.thread')).toContainText('Reviewed')
  await button(a, 'Resolve').click()
  await expect(button(a, 'Reopen')).toBeVisible()
  await button(a, 'Reopen').click()
  await button(a, 'Version history').click()
  await a.getByLabel('Version name').fill('Approved')
  await button(a, 'Save version').click()
  await expect(a.locator('.event').first()).toContainText('Approved')
  await b.context().setOffline(true)
  await expect(b.locator('footer')).toContainText('Offline')
  await put(b, ' STALE')
  await put(a, ' SUPERSEDED')
  await ready(a)
  await a.locator('.event').first().click()
  await expect(a.getByRole('textbox', { name: 'Version preview' })).toHaveAttribute(
    'aria-readonly',
    'true',
  )
  await expect(a.locator('.preview')).toContainText('Intro')
  await expect(a.locator('.preview')).not.toContainText('SUPERSEDED')
  await button(a, 'Restore version').click()
  await button(a, 'Confirm restore').click()
  await expect.poll(() => content(a)).not.toContain('SUPERSEDED')
  await b.context().setOffline(false)
  await ready(b)
  await agree(a, b, ['Preface', 'online', 'offline'])
  await expect.poll(() => content(b)).not.toContain('STALE')
  expect((await request(a, id)).generation).toBe(2)
  await put(a, ' durable')
  await agree(a, b, ['durable'])
  await ready(a)
  await expect(a.locator('footer')).toContainText('Saved locally')
  await a.reload()
  await ready(a)
  await expect(body(a)).toContainText('durable')
  const url = a.url()
  await a.close()
  await b.close()
  await stop()
  await start()
  const fresh = await browser.newPage({ baseURL: origin })
  await fresh.goto('/login')
  await fresh.getByLabel('Email').fill(email('Anika'))
  await fresh.getByLabel('Password', { exact: true }).fill(password)
  await button(fresh, 'Log in').click()
  await fresh.waitForURL('**/app')
  await fresh.goto(url)
  await ready(fresh)
  await expect(body(fresh)).toContainText('durable')
  await expect(fresh.locator('footer')).toContainText(/^[1-9]\d* words/)
  await expect(fresh.locator('footer')).toContainText(/[1-9]\d* characters/)
  await expect(body(fresh)).not.toContainText('STALE')
  await fresh.close()
})
test('viewer cannot write even through a direct Yjs client, and grants can be revoked', async ({
  browser,
}) => {
  const a = await account(browser, 'Clara'),
    v = await account(browser, 'Devin')
  const id = await create(a)
  await put(a, 'Only initial text')
  await v.goto(a.url())
  await expect(v.getByText('Document unavailable', { exact: true })).toBeVisible()
  await join(a, v, 'Devin', 'VIEWER')
  await expect(body(v)).toHaveAttribute('contenteditable', 'false')
  const d = await request(v, id)
  const { token } = await request(v, id + '/ticket', { generation: d.generation, grant: d.grant })
  class Socket extends WebSocket {
    constructor(url: string) {
      super(url, { origin })
    }
  }
  const socket = new HocuspocusProviderWebsocket({
    url: 'ws://127.0.0.1:1235/collab',
    WebSocketPolyfill: Socket,
  })
  const doc = new Y.Doc()
  const rogue = new HocuspocusProvider({
    websocketProvider: socket,
    name: id + '.1',
    document: doc,
    token,
  })
  rogue.attach()
  try {
    const fragment = doc.getXmlFragment('default')
    await expect.poll(() => fragment.toString()).toContain('Only initial text')
    fragment.delete(0, 1)
    await put(a, ' retained')
    await expect.poll(() => fragment.toString()).not.toContain('Only initial text')
    await expect(body(v)).toContainText('retained')
    await v.reload()
    await ready(v)
    await expect(body(a)).toContainText('Only initial text')
    await expect
      .poll(async () => {
        const serverCopy = await db.documentState.findUniqueOrThrow({ where: { documentId: id } })
        const durable = new Y.Doc()
        Y.applyUpdate(durable, serverCopy.binaryState)
        const xml = durable.getXmlFragment('default').toString()
        durable.destroy()
        return xml
      })
      .toContain('Only initial text retained')
  } finally {
    rogue.destroy()
    socket.destroy()
    doc.destroy()
  }
  await button(a, 'Share').click()
  await a.getByLabel('Role for Devin').selectOption('EDITOR')
  await expect(body(v)).toHaveAttribute('contenteditable', 'true')
  await put(v, ' allowed')
  await agree(a, v, ['allowed'])
  await a.getByLabel('Role for Devin').selectOption('VIEWER')
  await expect(body(v)).toHaveAttribute('contenteditable', 'false')
  await a.getByLabel('Role for Devin').selectOption('EDITOR')
  await expect(body(v)).toHaveAttribute('contenteditable', 'true')
  await v.context().setOffline(true)
  await expect(v.locator('footer')).toContainText('Offline')
  await put(v, ' unauthorized')
  await button(a, 'Remove').click()
  await button(a, 'Remove access').click()
  await expect(button(a, 'Remove')).toHaveCount(0)
  await v.context().setOffline(false)
  await expect(v.getByText('Document unavailable', { exact: true })).toBeVisible()
  await expect(body(a)).not.toContainText('unauthorized')
  await a.close()
  await v.close()
})
test('formatting, exports, responsive layouts, theme and account switching', async ({ browser }) => {
  const a = await account(browser, 'Esha')
  await a.setViewportSize({ width: 390, height: 844 })
  await button(a, 'Dark theme').click()
  await expect(a.locator('html')).toHaveClass('dark')
  await button(a, 'List').click()
  await create(a)
  await put(a, 'Shared paragraph')
  await a.keyboard.press('Control+Home')
  await a.keyboard.press('Shift+End')
  await button(a, 'Bold').click()
  await expect(body(a).locator('strong')).toHaveText('Shared paragraph')
  await a.keyboard.press('Control+z')
  await expect(body(a).locator('strong')).toHaveCount(0)
  await a.keyboard.press('Control+y')
  await expect(body(a).locator('strong')).toHaveText('Shared paragraph')
  for (const fmt of ['HTML', 'TXT', 'MD']) {
    await a.getByLabel('More options').click()
    const event = a.waitForEvent('download')
    await button(a, 'Export ' + fmt).click()
    const download = await event
    const stream = await download.createReadStream()
    let result = ''
    for await (const chunk of stream) result += chunk.toString()
    expect(result).toContain('Shared paragraph')
    if (fmt === 'HTML') expect(result).toContain('<strong>')
  }
  const pdf = await a.pdf()
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
  expect(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const url = a.url()
  await expect(a.locator('footer')).toContainText('Saved locally')
  await a.getByLabel('Back to workspace').click()
  await a.getByRole('button', { name: /^Account for/ }).click()
  await button(a, 'Sign out').click()
  await a.waitForURL('**/login')
  await a.goto('/register')
  await a.getByLabel('Full name').fill('Farah')
  await a.getByLabel('Email').fill(email('Farah'))
  await a.getByLabel('Password', { exact: true }).fill(password)
  await button(a, 'Create account').click()
  await a.waitForURL('**/app')
  await a.goto(url)
  await expect(a.getByText('Document unavailable', { exact: true })).toBeVisible()
  await expect(a.locator('body')).not.toContainText('Shared paragraph')
  await a.close()
})
test('toolbar changes document structure and dashboard actions persist', async ({ browser }) => {
  const p = await account(browser, 'Gita')
  await create(p)
  await put(p, 'Formatted')
  const el = body(p)
  const select = async () => {
    await el.focus()
    await p.keyboard.press('Control+Home')
    await p.keyboard.press('Shift+End')
  }
  await select()
  for (const [name, selector] of [
    ['Italic', 'em'],
    ['Underline', 'u'],
    ['Strike', 's'],
  ] as const) {
    await button(p, name).click()
    await expect(el.locator(selector)).toHaveText('Formatted')
    await button(p, name).click()
  }
  await p.getByLabel('Font size', { exact: true }).selectOption('24px')
  await expect(el.locator('span').first()).toHaveCSS('font-size', '24px')
  for (const [name, value] of [
    ['Text color', '#771133'],
    ['Highlight color', '#ffcc44'],
  ]) {
    await p.getByLabel(name, { exact: true }).fill(value)
  }
  await expect(el.locator('mark')).toHaveCount(1)
  await expect(el.locator('span').first()).toHaveCSS('color', 'rgb(119, 17, 51)')
  await button(p, 'Clear formatting').click()
  await expect(el.locator('mark')).toHaveCount(0)
  await select()
  await button(p, 'Link').click()
  await p.getByLabel('Link address').fill('example.org')
  await button(p, 'Apply link').click()
  await expect(p.getByRole('alert')).toContainText('Enter a valid')
  await expect(el.locator('a')).toHaveCount(0)
  await p.getByLabel('Link address').fill('https://example.org/')
  await button(p, 'Apply link').click()
  await expect(el.locator('a')).toHaveAttribute('href', 'https://example.org/')
  await button(p, 'Clear formatting').click()
  for (const level of ['1', '2', '3', '0']) {
    await p.getByLabel('Paragraph style').selectOption(level)
    await expect(el.locator(level === '0' ? 'p:first-child' : 'h' + level)).toHaveText('Formatted')
  }
  for (const side of ['center', 'right', 'justify', 'left']) {
    await button(p, 'Align ' + side).click()
    await expect(el.locator('p').first()).toHaveCSS('text-align', side)
  }
  for (const [name, selector] of [
    ['Bulleted list', 'ul'],
    ['Numbered list', 'ol'],
    ['Checklist', 'input[type="checkbox"]'],
    ['Quote', 'blockquote'],
    ['Code block', 'pre'],
  ]) {
    await button(p, name).click()
    await expect(el.locator(selector)).toHaveCount(1)
    if (name === 'Checklist') {
      const check = el.locator(selector)
      const box = await check.boundingBox(),
        line = await el.locator('li p').first().boundingBox()
      expect(box!.x + box!.width).toBeLessThan(line!.x)
      expect(Math.abs(box!.y + box!.height / 2 - line!.y - line!.height / 2)).toBeLessThan(5)
      await check.click()
      await expect(check).toBeChecked()
    }
    await button(p, name).click()
  }
  await el.focus()
  await p.keyboard.press('Control+End')
  await button(p, 'Divider').click()
  await expect(el.locator('hr')).toHaveCount(1)
  await button(p, 'Insert table').click()
  await expect(el.locator('tr')).toHaveCount(3)
  await p.getByLabel('Table actions').selectOption('addRowAfter')
  await expect(el.locator('tr')).toHaveCount(4)
  await p.getByLabel('Table actions').selectOption('deleteTable')
  await expect(el.locator('table')).toHaveCount(0)
  await button(p, 'Full screen').click()
  await expect(p.locator('.toolbar')).toBeHidden()
  await button(p, 'Exit full screen').click()
  await p.getByRole('button', { name: /^Collaboration Insights,/ }).click()
  await expect(p.locator('.panel')).toContainText('Encoded state')
  await p.getByLabel('Back to workspace').click()
  await button(p, 'Star').click()
  await button(p, 'Starred').click()
  await expect(p.getByRole('link', { name: 'Travel notes' })).toBeVisible()
  await p.getByLabel('Actions for Travel notes').click()
  await button(p, 'Rename').click()
  await p.getByLabel('Document title').fill('Itinerary')
  await button(p, 'Save').click()
  await p.getByLabel('Actions for Itinerary').click()
  await button(p, 'Move to trash').click()
  await button(p, 'Confirm move').click()
  await expect(p.getByText('No documents yet')).toBeVisible()
  await button(p, 'Trash').click()
  await p.getByLabel('Actions for Itinerary').click()
  await button(p, 'Restore').click()
  await expect(p.getByText('No documents yet')).toBeVisible()
  await button(p, 'All documents').click()
  await expect(p.getByRole('link', { name: 'Itinerary' })).toBeVisible()
  await p.close()
})

test('owner cancels an outstanding link and its recipient cannot redeem it', async ({ browser }) => {
  const a = await account(browser, 'Indigo')
  const b = await account(browser, 'Jules')
  await create(a)
  await button(a, 'Share').click()
  await a.getByLabel('Registered email').fill(email('Jules'))
  await button(a, 'Create invitation').click()
  const url = await a.getByLabel('Invitation link').inputValue()
  await button(a, 'Cancel link').click()
  await expect(button(a, 'Cancel link')).toHaveCount(0)
  await b.goto(url)
  await button(b, 'Accept invitation').click()
  await expect(b.getByText(/Invitation unavailable/)).toBeVisible()
  await a.close()
  await b.close()
})

test('verified offline changes survive closing a tab and converge on an online reopen', async ({
  browser,
}) => {
  const a = await account(browser, 'Kiran')
  const ctx = await browser.newContext({ baseURL: origin })
  const b = await account(browser, 'Lina', await ctx.newPage())
  await create(a)
  await put(a, 'Seed')
  await join(a, b, 'Lina')
  const url = b.url()
  const standby = await ctx.newPage()
  await ctx.setOffline(true)
  await expect(b.locator('footer')).toContainText('Offline')
  await put(b, ' locally-recovered')
  await expect(b.locator('footer')).toContainText('Saved locally')
  await b.close()
  await put(a, ' remote-word')
  await expect(body(a)).not.toContainText('locally-recovered')
  await ctx.setOffline(false)
  await standby.goto(url)
  await ready(standby)
  await agree(a, standby, ['locally-recovered', 'remote-word', 'Seed'])
  await ctx.close()
  await a.close()
})

test('a fresh browser recovers an acknowledged update after forced Node termination', async ({
  browser,
}) => {
  const a = await account(browser, 'Mira')
  const id = await create(a)
  const url = a.url()
  await put(a, 'persist-before-restart')
  await ready(a)
  const exit = once(server, 'exit')
  server.kill('SIGKILL')
  await exit
  await a.close()
  const pending = await db.documentUpdate.count({ where: { documentId: id } })
  console.log('Journal rows on crash recovery', pending)
  await start()
  const fresh = await browser.newPage({ baseURL: origin })
  await fresh.goto('/login')
  await fresh.getByLabel('Email').fill(email('Mira'))
  await fresh.getByLabel('Password', { exact: true }).fill(password)
  await button(fresh, 'Log in').click()
  await fresh.waitForURL('**/app')
  await fresh.goto(url)
  await ready(fresh)
  await expect(body(fresh)).toContainText('persist-before-restart')
  await expect.poll(() => db.documentUpdate.count({ where: { documentId: id } })).toBe(0)
  await fresh.close()
})

test('leaving a room clears presence and reopening does not duplicate the remote writer', async ({
  browser,
}) => {
  const a = await account(browser, 'Nila')
  const b = await account(browser, 'Omar')
  await create(a)
  await join(a, b, 'Omar')
  const url = a.url()
  for (let round = 0; round < 2; round++) {
    await expect(a.locator('footer')).toContainText('2 online')
    await b.getByLabel('Back to workspace').click()
    await expect(a.locator('footer')).toContainText('1 online')
    await b.goto(url)
    await ready(b)
    await put(b, ' round' + round)
    await agree(a, b, ['round' + round])
  }
  await expect(a.locator('.faces .avatar')).toHaveCount(2)
  await expect.poll(() => content(a)).toBe(' round0 round1')
  await a.close()
  await b.close()
})

test('blocked browser persistence is reported while connected editing remains available', async ({
  browser,
}) => {
  const p = await account(browser, 'Pia')
  await p.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new DOMException('Storage disabled', 'SecurityError')
      },
    })
  })
  await p.reload()
  await create(p)
  await expect(p.locator('footer')).toContainText('Cache unavailable')
  await put(p, 'Online edit')
  await ready(p)
  await p.reload()
  await ready(p)
  await expect(body(p)).toContainText('Online edit')
  await p.close()
})

async function fits(p: Page) {
  await expect
    .poll(() =>
      p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [
            ...document.querySelectorAll<HTMLElement>(
              '[role=dialog],.panel,.card,.workspace>header,.workspace>footer,.auth,.nav',
            ),
          ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    )
    .toBe(true)
}
test('keyboard navigation, document search, modal focus and safe cancellation', async ({ browser }) => {
  const p = await account(browser, 'Iris')
  await expect(p.getByText('No documents yet')).toBeVisible()
  await p.keyboard.press('Alt+n')
  await expect(p.getByLabel('Document title')).toBeFocused()
  await p.getByLabel('Document title').fill('   ')
  await button(p, 'Create document').click()
  await expect(p.getByRole('alert')).toContainText('Enter a document title')
  await p.keyboard.press('Escape')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await create(p)
  await p.getByLabel('Back to workspace').click()
  const search = p.getByRole('searchbox')
  await expect(search).toBeVisible()
  await p.keyboard.press('Control+k')
  await expect(search).toBeFocused()
  await search.fill('absent')
  await expect(p.getByText('No matches')).toBeVisible()
  await button(p, 'Clear search').click()
  await expect(p.getByRole('link', { name: 'Travel notes' })).toBeVisible()
  const menu = button(p, 'Actions for Travel notes')
  await menu.focus()
  await p.keyboard.press('ArrowDown')
  await expect(button(p, 'Open document')).toBeFocused()
  await p.keyboard.press('ArrowDown')
  await expect(button(p, 'Rename')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.click()
  await button(p, 'Move to trash').click()
  await expect(button(p, 'Cancel')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await expect(p.getByRole('link', { name: 'Travel notes' })).toBeVisible()
  await button(p, 'Star').click()
  await button(p, 'Open starred document Travel notes').click()
  await ready(p)
  await p.close()
})

test('thread highlights, edits, exports, deletion and collaborator details', async ({ browser }) => {
  const a = await account(browser, 'Rina'),
    b = await account(browser, 'Luke')
  await create(a)
  await put(a, 'Review this paragraph')
  await join(a, b, 'Luke')
  await a.locator('.faces').click()
  const dialog = a.getByRole('dialog')
  await expect(dialog).toContainText('Luke')
  await button(a, 'Close').click()
  await body(a).focus()
  await a.keyboard.press('Control+Home')
  await a.keyboard.press('Shift+End')
  await button(a, 'Comments').click()
  await a.getByLabel('Comment', { exact: true }).fill('One small change')
  await button(a, 'Add comment').click()
  await expect(body(a).locator('.annotated')).toHaveText('Review this paragraph')
  await button(a, 'Message actions for Rina').click()
  await button(a, 'Edit').click()
  await a.getByLabel('Message', { exact: true }).fill('Check the spelling')
  await button(a, 'Save message').click()
  await expect(a.locator('.thread')).toContainText('Check the spelling')
  await button(b, 'Comments').click()
  await expect(b.locator('.thread')).toContainText('Check the spelling')
  await button(a, 'More options').click()
  const download = a.waitForEvent('download')
  await button(a, 'Export HTML').click()
  let html = ''
  for await (const chunk of await (await download).createReadStream()) html += chunk.toString()
  expect(html).toContain('Review this paragraph')
  expect(html).not.toMatch(/annotated|Check the spelling|collaboration-carets/)
  await button(a, 'Resolve').click()
  await expect(body(a).locator('.annotated')).toHaveCount(0)
  await button(a, 'Reopen').click()
  await expect(body(a).locator('.annotated')).toBeVisible()
  await button(a, 'Message actions for Rina').click()
  await button(a, 'Delete').click()
  await button(a, 'Confirm deletion').click()
  await expect(a.locator('.thread')).toHaveCount(0)
  await expect(body(a).locator('.annotated')).toHaveCount(0)
  await button(a, 'Close sidebar').click()
  await expect(button(a, 'Comments')).toBeFocused()
  await Promise.all([a.close(), b.close()])
})

test('compact layout, account validation, mobile drawer, toolbar paging and dark mode', async ({
  browser,
}) => {
  const p = await browser.newPage({
    baseURL: origin,
    viewport: { width: 360, height: 740 },
    reducedMotion: 'reduce',
    hasTouch: true,
  })
  await p.goto('/')
  await p.getByRole('link', { name: 'Get started' }).click()
  await button(p, 'Create account').click()
  await expect(p.getByRole('alert')).toHaveCount(3)
  await button(p, 'Show password').click()
  await expect(p.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  await button(p, 'Hide password').click()
  await fits(p)
  await account(browser, 'Elena', p)
  await button(p, 'Open navigation').click()
  await button(p, 'Starred').click()
  await expect(p.getByRole('heading', { name: 'Starred' })).toBeVisible()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await create(p)
  await fits(p)
  await button(p, 'More formatting tools').click()
  await expect(button(p, 'Previous formatting tools')).toBeEnabled()
  await button(p, 'Previous formatting tools').click()
  await expect(button(p, 'Previous formatting tools')).toBeDisabled()
  await button(p, 'More options').click()
  await button(p, 'Dark theme').click()
  await expect(p.locator('html')).toHaveClass('dark')
  await button(p, 'Share').click()
  await expect(p.getByLabel('Registered email')).toBeFocused()
  await fits(p)
  await button(p, 'Done').click()
  await expect(button(p, 'Share')).toBeFocused()
  await button(p, 'Comments').click()
  await expect(p.locator('.panel')).toBeVisible()
  await expect(body(p)).toBeInViewport()
  await fits(p)
  await button(p, 'Close sidebar').click()
  await p.getByLabel('Back to workspace').click()
  await button(p, 'Open navigation').click()
  await button(p, 'All documents').click()
  await expect(p.locator('.card')).toHaveCount(1)
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 800 })
    await fits(p)
  }
  await p.close()
})
