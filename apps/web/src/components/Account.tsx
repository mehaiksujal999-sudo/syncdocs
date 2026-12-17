import { LogOut } from 'lucide-react'
import type { User } from '../../../../packages/shared/models'
import { api, client, resetAccount, changed, report } from '../api'
import { Avatar, Modal } from '../ui'
export function Account({ user, close }: { user: User; close: () => void }) {
  return (
    <Modal title="Your profile" close={close}>
      <div className="row">
        <Avatar name={user.name} />
        <span className="truncate">{user.email}</span>
      </div>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            const u = await api<User>(
              '/auth/profile',
              'PATCH',
              Object.fromEntries(new FormData(e.currentTarget)),
            )
            client.setQueryData(['me'], u)
            changed()
            report('Name updated.')
          } catch (err) {
            report(err)
          }
        }}
      >
        <label>
          Display name
          <input data-focus name="name" minLength={2} maxLength={60} required defaultValue={user.name} />
        </label>
        <button className="secondary">Save name</button>
      </form>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await api('/auth/change-password', 'POST', Object.fromEntries(new FormData(e.currentTarget)))
            resetAccount()
          } catch (err) {
            report(err)
          }
        }}
      >
        <label>
          Current password
          <input type="password" autoComplete="current-password" name="currentPassword" required />
        </label>
        <label>
          New password
          <input type="password" autoComplete="new-password" minLength={10} name="password" required />
        </label>
        <button className="primary">Change password and sign out</button>
      </form>
      <button
        className="row danger"
        onClick={() => api('/auth/logout', 'POST').then(resetAccount).catch(report)}
      >
        <LogOut /> Sign out
      </button>
    </Modal>
  )
}
