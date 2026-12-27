import { Tooltip } from 'antd'
import { Eye, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { PageResponse } from '../../../types/api'
import type { Account } from '../../../types/auth'
import { useAuthStore } from '../../../stores/authStore'
import { canDelete, type UserSearch } from '../../../utils/userSearch'
import { AdminPagination, IdHeader } from '../AdminPagination'
import { RoleTag, UserAvatar } from './UserIdentity'

interface Props {
  data: PageResponse<Account>
  filters: UserSearch
  empty: string
  update: (changes: Partial<UserSearch>) => void
  detail: (account: Account) => void
  remove: (account: Account) => void
}

export function UserTable({ data, filters, empty, update, detail, remove }: Props) {
  const { t } = useTranslation()
  const actor = useAuthStore((s) => s.user)
  const { content } = data
  return (
    <>
      <table className="users-table admin-table">
        <thead>
          <tr>
            <IdHeader sort={filters.sort} update={update} />
            <th scope="col">{t('admin.avatar')}</th>
            <th scope="col">{t('auth.email')}</th>
            <th scope="col">{t('auth.role')}</th>
            <th scope="col">{t('admin.actions')}</th>
          </tr>
        </thead>
        <tbody>
          {content.map((user) => (
            <tr key={user.id}>
              <td>#{user.id}</td>
              <td><UserAvatar account={user} /></td>
              <td>{user.email}</td>
              <td><RoleTag role={user.role} /></td>
              <td>
                <Tooltip title={t('common.details')}>
                  <button type="button" className="user-action" aria-label={t('common.viewDetail', { name: user.email })}
                    onClick={() => detail(user)}><Eye size={18} /></button>
                </Tooltip>
                {canDelete(actor, user) && (
                  <Tooltip title={t('admin.delete')}>
                    <button type="button" className="user-action remove" aria-label={t('admin.delete') + ' ' + user.email}
                      onClick={() => remove(user)}><Trash2 size={17} /></button>
                  </Tooltip>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!content.length && <p className="admin-empty" role="status">{t(empty)}</p>}
      <AdminPagination data={data} update={update} range="admin.range" />
    </>
  )
}
