import { Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import type { Account, Role } from '../../../types/auth'

export function RoleTag({ role }: { role: Role }) {
  const { t } = useTranslation()
  return <Tag variant="filled" className={`role-tag role-${role}`}>{t('auth.' + role)}</Tag>
}

export function UserAvatar({ account }: { account: Account }) {
  return <span className="user-avatar" aria-hidden="true">{account.email[0].toUpperCase()}</span>
}
