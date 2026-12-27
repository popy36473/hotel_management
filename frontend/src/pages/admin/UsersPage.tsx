import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Skeleton } from 'antd'
import { CheckCircle2, Plus, X } from 'lucide-react'
import { useUserCount, useUsers } from '../../hooks/admin/useUsers'
import { useUserSearch } from '../../hooks/admin/useUserSearch'
import { usePageTitle } from '../../hooks/usePageTitle'
import type { Account } from '../../types/auth'
import { RequestError } from '../../components/admin/AdminFeedback'
import { UserFilter } from '../../components/admin/users/UserFilter'
import { UserTable } from '../../components/admin/users/UserTable'
import { UserDetailDrawer } from '../../components/admin/users/UserDetailDrawer'
import { CreateAccountModal } from '../../components/admin/users/CreateAccountModal'
import { DeleteUserModal } from '../../components/admin/users/DeleteUserModal'
import { GuestProfileNotice } from '../../components/admin/users/GuestProfileNotice'

type Dialog = { kind: 'detail' | 'delete'; user: Account } | { kind: 'create' }

export default function UsersPage({ customersOnly = false }: { customersOnly?: boolean }) {
  const { t } = useTranslation()
  const section = customersOnly ? 'guests' : 'admin'
  const title = t(section + '.manage')
  usePageTitle(title)
  const search = useUserSearch(customersOnly ? 'CUSTOMER' : undefined)
  const { filters, update } = search
  const users = useUsers(filters)
  const filtered = Boolean(filters.email || (!customersOnly && filters.role))
  const count = useUserCount(search.fixedRole, filtered)
  const total = filtered ? count.data : users.data?.totalElements
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [success, setSuccess] = useState('')
  const close = () => setDialog(null)
  const pages = users.data?.totalPages

  useEffect(() => {
    if (!users.isFetching && !users.error && pages !== undefined && filters.page > Math.max(0, pages - 1)) {
      update({ page: Math.max(0, pages - 1) }, true)
    }
  }, [filters.page, pages, update, users.isFetching, users.error])

  function completed(action: 'created' | 'deleted') {
    close()
    setSuccess(action === 'created' ? section + '.created' : 'admin.deleted')
    if (action === 'created' && customersOnly) search.clear()
    if (action === 'deleted' && filters.page > 0 && users.data?.content.length === 1) {
      update({ page: filters.page - 1 }, true)
    }
  }
  return (
    <>
      <div className="admin-heading users-heading">
        <div>
          <h1>{title}</h1>
          {filtered && count.error ? <RequestError busy={count.isFetching} error={count.error} retry={count.refetch} />
            : total !== undefined && <p>{t(section + '.total', { total })}</p>}
        </div>
        <button type="button" className="admin-btn primary" onClick={() => { setSuccess(''); setDialog({ kind: 'create' }) }}>
          <Plus size={17} />{t(section + '.create')}
        </button>
      </div>
      {success && <div role="status" className="admin-success">
        <CheckCircle2 size={18} />{t(success)}
        <button aria-label={t('common.close')} onClick={() => setSuccess('')}><X size={16} /></button>
      </div>}
      {customersOnly && <GuestProfileNotice />}
      <section className="admin-box users-panel" aria-label={t(customersOnly ? 'admin.guests' : 'admin.accounts')}
        aria-busy={users.isFetching}>
        <UserFilter search={search} busy={users.isFetching || count.isFetching} refresh={() => {
          void users.refetch()
          if (filtered) void count.refetch()
        }} />
        {users.error ? <RequestError busy={users.isFetching} error={users.error} retry={users.refetch} />
          : !users.data ? <Skeleton active paragraph={{ rows: 5 }} /> :
            <UserTable data={users.data} filters={filters} update={update}
              empty={customersOnly ? (filtered ? 'guests.noMatches' : 'guests.empty') : 'admin.empty'}
              detail={(user) => setDialog({ kind: 'detail', user })}
              remove={(user) => { setSuccess(''); setDialog({ kind: 'delete', user }) }} />}
      </section>
      {dialog?.kind === 'detail' && <UserDetailDrawer id={dialog.user.id} customersOnly={customersOnly} close={close} />}
      {dialog?.kind === 'create' && <CreateAccountModal role={customersOnly ? 'CUSTOMER' : 'RECEPTIONIST'}
        close={close} onCreated={() => completed('created')} />}
      {dialog?.kind === 'delete' && <DeleteUserModal user={dialog.user} close={close} onDeleted={() => completed('deleted')} />}
    </>
  )
}
