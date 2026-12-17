import { Hocuspocus } from '@hocuspocus/server'
import { WebSocketServer } from 'ws'
import { createServer } from 'node:http'
import { checkpoint, compact, journal, loadState } from './persistence.ts'
export { checkpoint } from './persistence.ts'
import { z } from 'zod'
import { access, assertAllowed } from '../../../packages/database/src/index.ts'
import { room, identity, uuid } from '../../../packages/shared/models.ts'
import { activeSession, verify } from '../../api/src/session.ts'
import { env } from '../../api/src/config.ts'

const claims = z.object({ sid: uuid, doc: uuid, generation: z.number().int(), grant: uuid })
type Peer = z.infer<typeof claims> & {
  uid: string
  user: ReturnType<typeof identity>
  expires: number
  closed?: boolean
  client?: number
  checked?: number
}
const cursorPosition = z.object({
  type: z
    .object({ client: z.number().int().nonnegative(), clock: z.number().int().nonnegative() })
    .nullish(),
  item: z
    .object({ client: z.number().int().nonnegative(), clock: z.number().int().nonnegative() })
    .nullish(),
  tname: z.string().max(100).nullish(),
  assoc: z.number().int().optional(),
})
const cursor = z.object({ anchor: cursorPosition, head: cursorPosition })
export function restrictPresence(
  states: Map<number, Record<string, unknown>>,
  removals: Set<number>,
  peer: Pick<Peer, 'client' | 'user'> | undefined,
  active: Map<number, unknown>,
) {
  for (const client of removals) if (client !== peer?.client) removals.delete(client)
  if (!peer) {
    states.clear()
    return
  }
  for (const [client, state] of states) {
    if (peer.client === undefined && !active.has(client)) peer.client = client
    if (peer.client !== client) {
      states.delete(client)
      continue
    }
    const parsed = cursor.safeParse(state?.cursor)
    states.set(client, { user: peer.user, cursor: parsed.success ? parsed.data : null })
  }
}
function key(name: string) {
  const [id, g] = name.split('.')
  return { id, generation: Number(g) }
}
const blocked = new Set<string>()
export function disconnect(match: (p: Peer) => boolean) {
  for (const doc of hub.documents.values())
    for (const connection of [...doc.connections.keys()]) {
      const peer = connection.context as Peer
      if (match(peer)) {
        peer.closed = true
        connection.readOnly = true
        connection.close({ code: 4403, reason: 'Access changed' })
        connection.webSocket.close(4001, 'Reauthorize')
      }
    }
}
export async function barrier<T>(id: string, fn: () => Promise<T>) {
  assertAllowed(!blocked.has(id), 409, 'Another change is in progress.')
  blocked.add(id)
  try {
    disconnect((p) => p.doc === id)
    return await fn()
  } finally {
    blocked.delete(id)
  }
}
async function authorize(t: z.infer<typeof claims>, documentName: string) {
  const session = await activeSession(t.sid)
  const doc = await access(t.doc, session.user.id)
  assertAllowed(
    !blocked.has(t.doc) &&
      room(doc) === documentName &&
      doc.generation === t.generation &&
      doc.grant === t.grant,
  )
  return { doc, session }
}
export const hub = new Hocuspocus<Peer>({
  debounce: 450,
  maxDebounce: 2000,
  timeout: 35000,
  authenticationTimeout: 10000,
  maxPendingDocuments: 2,
  maxUnauthenticatedQueueSize: 2097152,
  maxUnauthenticatedQueueMessages: 40,
  async onAuthenticate({ token, documentName, connectionConfig }) {
    const t = claims.parse(verify(token, 'collab'))
    const { doc, session } = await authorize(t, documentName)
    connectionConfig.readOnly = doc.role === 'VIEWER'
    return {
      ...t,
      user: identity(session.user),
      uid: session.user.id,
      expires: session.expiresAt.getTime(),
    }
  },
  async connected({ connection, context, documentName }) {
    try {
      await authorize(context, documentName)
    } catch {
      context.closed = true
      connection.readOnly = true
      connection.webSocket.close(4001, 'Reauthorize')
    }
  },
  async beforeHandleMessage({ connection, context, documentName }) {
    if (context.closed || blocked.has(context.doc) || context.expires <= Date.now()) {
      connection.readOnly = true
      connection.webSocket.close(4001, 'Reauthorize')
      throw new Error('Access expired')
    }
    // The shared runtime evicts changed grants immediately. Revalidate reads on
    // admission and periodically, without a full metadata query per cursor move.
    if (!context.checked || Date.now() - context.checked >= 5000) {
      try {
        const { doc } = await authorize(context, documentName)
        assertAllowed(!context.closed)
        connection.readOnly = doc.role === 'VIEWER'
        context.checked = Date.now()
      } catch {
        connection.readOnly = true
        connection.webSocket.close(4001, 'Reauthorize')
        throw new Error('Reauthorization required')
      }
    }
  },
  async beforeSync({ type, payload, connection, document, context }) {
    if (connection.readOnly || type === 0) return
    assertAllowed(type === 1 || type === 2)
    try {
      await journal(context, document, payload)
    } catch {
      connection.readOnly = true
      connection.webSocket.close(4002, 'Retry sync')
      throw new Error('Write unavailable')
    }
  },
  async beforeHandleAwareness({ states, context, awareness, removedClients }) {
    restrictPresence(states, removedClients, context, awareness.states)
  },
  async onLoadDocument({ documentName }) {
    const target = key(documentName)
    const bytes = await loadState(target)
    assertAllowed(!blocked.has(target.id))
    return bytes
  },
  async onStoreDocument({ documentName }) {
    await compact(key(documentName))
  },
})
export function listen() {
  const http = createServer((req, res) => {
    res.statusCode = req.url === '/health' ? 200 : 404
    res.end()
  })
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
    perMessageDeflate: false,
  })
  let maintenance: Promise<void> | undefined
  let draining = false
  const timer = setInterval(() => {
    disconnect((p) => p.expires <= Date.now())
    maintenance ??= checkpoint()
      .catch(() => console.error('Checkpoint failed'))
      .finally(() => {
        maintenance = undefined
      })
    hub.retryFailedStores()
  }, 30000)
  http.on('upgrade', (req, socket, head) => {
    if (
      req.headers.origin !== env.APP_ORIGIN ||
      req.url?.split('?')[0] !== '/collab' ||
      wss.clients.size >= 300
    ) {
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const client = hub.handleConnection(ws, new Request(env.APP_ORIGIN + '/collab'))
      let count = 0,
        start = Date.now()
      ws.on('pong', () => client.touch())
      ws.on('message', (data, binary) => {
        if (draining || ws.readyState !== ws.OPEN) return
        if (Date.now() - start >= 1000) {
          count = 0
          start = Date.now()
        }
        if (!binary || !Buffer.isBuffer(data) || ++count > 160) {
          ws.close(1008, 'Message limit')
          return
        }
        client.handleMessage(new Uint8Array(data))
      })
      ws.on('error', () => ws.terminate())
      ws.on('close', (code, reason) => client.handleClose({ code, reason: reason.toString() }))
    })
  })
  http.listen(env.WS_PORT)
  return async () => {
    draining = true
    clearInterval(timer)
    http.close()
    const rooms = [...hub.documents.entries()]
    await Promise.all(
      rooms.flatMap(([, d]) => [...d.connections.keys()].map((c) => c.waitForPendingMessages())),
    )
    disconnect(() => true)
    for (const ws of wss.clients) ws.close(1001, 'Shutdown')
    hub.flushPendingStores()
    await maintenance
    for (const [name, d] of rooms) await d.saveMutex.runExclusive(() => compact(key(name)))
    wss.close()
  }
}
