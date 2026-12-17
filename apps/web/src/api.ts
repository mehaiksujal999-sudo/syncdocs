import { QueryClient, useQuery } from '@tanstack/react-query'
import type { User } from '../../../packages/shared/models'
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, networkMode: 'always', refetchOnWindowFocus: true } },
})
export function explain(error: unknown) {
  if (error instanceof TypeError && /fetch|network|load failed/i.test(error.message))
    return 'Can’t reach SyncDocs. Check your connection and try again.'
  return error instanceof Error ? error.message : String(error)
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
let refresh: Promise<User> | undefined
async function renew() {
  // Across tabs, recheck the access cookie under a Web Lock. An earlier tab
  // may already have consumed the old refresh cookie and set a new pair.
  const rotate = async () => {
    const me = await fetch('/api/v1/auth/me', { cache: 'no-store' })
    if (me.ok) return (await me.json()).data as User
    if (me.status !== 401) throw new ApiError(me.status, 'Session check unavailable.')
    return api<User>('/auth/refresh', 'POST', undefined, false)
  }
  return navigator.locks ? navigator.locks.request('syncdocs-session', rotate) : rotate()
}
export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* Browser storage is optional for preferences. */
  }
}
export function preference(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export async function api<T = unknown>(
  path: string,
  method = 'GET',
  body?: unknown,
  retry = true,
): Promise<T> {
  const expected = client.getQueryData<User | null>(['me'])?.id
  const res = await fetch('/api/v1' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-SyncDocs': '1',
      ...(expected ? { 'X-SyncDocs-User': expected } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (
    res.status === 401 &&
    retry &&
    !['/auth/register', '/auth/login', '/auth/refresh'].includes(path)
  ) {
    try {
      refresh ??= renew().finally(() => {
        refresh = undefined
      })
      const current = await refresh
      if (expected && current.id !== expected) {
        location.reload()
        throw new ApiError(409, 'Account changed.')
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) client.setQueryData(['me'], null)
      throw e
    }
    return api<T>(path, method, body, false)
  }
  if (res.headers.get('X-Account-Changed') === '1') location.reload()
  const result = await res.json().catch(() => null)
  if (!res.ok || !result)
    throw new ApiError(res.status, result?.error?.message || 'The service is unavailable.')
  return result.data
}
export function useMe() {
  return useQuery<User | null>({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api<User>('/auth/me')
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null
        throw err
      }
    },
    staleTime: 60000,
  })
}
export function changed() {
  return client.invalidateQueries({ queryKey: ['documents'] })
}
export function resetAccount() {
  client.clear()
  remember('account-change', crypto.randomUUID())
  location.replace('/login')
}
export const report = (error: unknown) =>
  window.dispatchEvent(
    new CustomEvent('notice', { detail: { text: explain(error), error: error instanceof Error } }),
  )
export const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
    report('Link copied.')
  } catch {
    window.prompt('Copy this link', text)
  }
}
export const date = (v: string) =>
  new Date(v).toLocaleString('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
