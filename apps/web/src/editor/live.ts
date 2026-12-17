import { useEffect, useState } from 'react'
import * as Y from 'yjs'
import { openCache, cacheMonitor } from './cache'
import { HocuspocusProvider } from '@hocuspocus/provider'
import { api, client } from '../api'
import { cacheKey, room, type User, type Doc, identity } from '../../../../packages/shared/models'
export type Active = ReturnType<typeof identity>
export type Live = { ydoc: Y.Doc; provider: HocuspocusProvider }
export const metaKey = (id: string) => ['metadata', id]
export const reload = (id: string) => client.invalidateQueries({ queryKey: metaKey(id) })
export function useLive(user: User, d: Doc) {
  const [live, setLive] = useState<Live>()
  const [online, setOnline] = useState(navigator.onLine),
    [status, setStatus] = useState('connecting'),
    [synced, setSynced] = useState(false),
    [local, setLocal] = useState('Opening IndexedDB')
  const [attempts, retry] = useState(0),
    [when, setWhen] = useState<Date>(),
    [peers, setPeers] = useState<Active[]>([]),
    [pending, setPending] = useState(0)
  const key = cacheKey(user.id, d)
  useEffect(() => {
    let stopped = false,
      opened = false,
      retryTimer = 0
    const ydoc = new Y.Doc()
    let provider: HocuspocusProvider | undefined
    const persistence = openCache(key, ydoc)
    let stopMonitor: (() => void) | undefined
    const verified = () => {
      if (!stopped && persistence?.synced && !stopMonitor)
        stopMonitor = cacheMonitor(persistence, ydoc, setLocal)
    }
    const start = () => {
      if (stopped || provider) return
      const show = () => {
        if (!stopped && provider) setLive((prev) => prev ?? { ydoc, provider: provider! })
      }
      if (persistence?.synced) verified()
      else setLocal('Cache unavailable')
      provider = new HocuspocusProvider({
        url: (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/collab',
        name: room(d),
        document: ydoc,
        token: async () => {
          const data = await api<{ token: string }>('/documents/' + d.id + '/ticket', 'POST', {
            generation: d.generation,
            grant: d.grant,
          })
          return data.token
        },
        onStatus: ({ status }) => {
          setStatus(status)
          if (status === 'connecting' && opened) retry((n) => n + 1)
        },
        onOpen: () => {
          opened = true
        },
        onAuthenticated: () => {
          clearTimeout(retryTimer)
          setStatus('connected')
        },
        onSynced: ({ state }) => {
          setSynced(state)
          if (state) {
            setWhen(new Date())
            show()
          }
        },
        onUnsyncedChanges: ({ number }) => {
          setPending(number)
          if (!number) setWhen(new Date())
        },
        onDisconnect: () => {
          if (stopped) return
          setSynced(false)
          setPeers([])
          if (!stopped && navigator.onLine) reload(d.id)
        },
        onAuthenticationFailed: () => {
          if (stopped) return
          setStatus('reauthorizing')
          setSynced(false)
          reload(d.id)
          clearTimeout(retryTimer)
          retryTimer = window.setTimeout(() => {
            if (!stopped && navigator.onLine) provider?.authenticate()
          }, 3000)
        },
        onAwarenessChange: ({ states }) => {
          const all = new Map<string, Active>()
          for (const s of states) if (s.user?.id) all.set(s.user.id, s.user)
          queueMicrotask(() => {
            if (!stopped)
              setPeers((previous) => {
                const next = [...all.values()]
                return next.length === previous.length &&
                  next.every(
                    (peer, i) =>
                      peer.id === previous[i].id &&
                      peer.name === previous[i].name &&
                      peer.color === previous[i].color,
                  )
                  ? previous
                  : next
              })
          })
        },
      })
      if (ydoc.getXmlFragment('default').length) show()
    }
    const timeout = window.setTimeout(start, 3000)
    if (persistence)
      persistence.whenSynced.then(() => {
        verified()
        start()
      })
    else start()
    const offline = () => {
      clearTimeout(retryTimer)
      setStatus('disconnected')
      setOnline(false)
      provider?.disconnect()
      setSynced(false)
      setPeers([])
    }
    const online = () => {
      setOnline(true)
      reload(d.id)
      if (provider?.configuration.websocketProvider.status === 'connected') provider.disconnect()
      provider?.connect().catch(() => setStatus('disconnected'))
    }
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      stopped = true
      clearTimeout(timeout)
      stopMonitor?.()
      clearTimeout(retryTimer)
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
      provider?.destroy()
      ydoc.destroy()
    }
  }, [key])
  const connected = online && status === 'connected'
  const sync = !online
    ? 'Offline'
    : !connected
      ? 'Connecting'
      : synced && pending === 0
        ? 'Synchronized'
        : 'Syncing'
  return { live, online, status, sync, local, attempts, when, peers: connected ? peers : [], pending }
}
export type Stats = ReturnType<typeof useLive>
