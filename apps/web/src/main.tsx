import { preference } from './api'
import '@fontsource-variable/inter/index.css'
import './style.css'
import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { client, useMe } from './api'
import { Loading, Notices, Problem } from './ui'
import { Landing, Auth, Invite } from './pages'
import type { User } from '../../../packages/shared/models'
const Dashboard = lazy(() => import('./dashboard'))
const Workspace = lazy(() => import('./editor/Workspace'))
if (preference('theme') === 'dark') document.documentElement.classList.add('dark')
window.addEventListener('storage', (e) => {
  if (e.key === 'account-change') location.reload()
})
function Private({ page: Page }: { page: React.ComponentType<{ user: User }> }) {
  const me = useMe(),
    loc = useLocation()
  if (me.isPending) return <Loading />
  if (me.isError && !me.data)
    return (
      <div className="center">
        <Problem>Reconnect to verify your session.</Problem>
        <button className="secondary" onClick={() => me.refetch()}>
          Retry
        </button>
      </div>
    )
  if (!me.data) return <Navigate replace to="/login" state={{ from: loc.pathname + loc.hash }} />
  return <Page key={me.data.id} user={me.data} />
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <Notices />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Auth key="login" />} />
          <Route path="/register" element={<Auth key="register" signup />} />
          <Route path="/app" element={<Private page={Dashboard} />} />
          <Route path="/doc/:id" element={<Private page={Workspace} />} />
          <Route path="/invite" element={<Private page={Invite} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </QueryClientProvider>,
)
