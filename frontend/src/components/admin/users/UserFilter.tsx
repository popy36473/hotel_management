import { Input } from 'antd'
import { ChevronDown, RotateCcw, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { useUserSearch } from '../../../hooks/admin/useUserSearch'
import { roles } from '../../../utils/userSearch'
import { RefreshButton } from '../AdminFeedback'

interface Props {
  search: ReturnType<typeof useUserSearch>
  busy: boolean
  refresh: () => void
}

export function UserFilter({ search, busy, refresh }: Props) {
  const { t } = useTranslation()
  const { email, setEmail, filters, update, clear } = search
  return (
    <div className="user-filter">
      <Input prefix={<Search size={17} />} value={email} onChange={(e) => setEmail(e.target.value)}
        autoComplete="off" allowClear maxLength={255} aria-label={t('admin.search')} placeholder={t('admin.search')} />
      {!search.fixedRole && <div className="role-filter">
        <select aria-label={t('auth.role')} value={filters.role ?? ''} onChange={(event) => {
          const role = roles.find((value) => value === event.currentTarget.value)
          update({ role, email: email.trim() })
        }}>
          <option value="">{t('admin.allRoles')}</option>
          {roles.map((role) => <option key={role} value={role}>{t('auth.' + role)}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>}
      <button type="button" className="clear-filters" onClick={clear}><RotateCcw size={15} />{t('admin.clear')}</button>
      <RefreshButton busy={busy} refresh={refresh} />
    </div>
  )
}
