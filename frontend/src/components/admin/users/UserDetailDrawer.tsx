import { Drawer, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'
import { useUserDetail } from '../../../hooks/admin/useUsers'
import { RequestError } from '../AdminFeedback'
import { RoleTag, UserAvatar } from './UserIdentity'
import { GuestProfileNotice } from './GuestProfileNotice'

interface Props {
  id: number
  customersOnly: boolean
  close: () => void
}

export function UserDetailDrawer({ id, customersOnly, close }: Props) {
  const { t } = useTranslation()
  const { data, error, refetch, isFetching } = useUserDetail(id, customersOnly ? 'CUSTOMER' : undefined)
  return (
    <Drawer open title={t(customersOnly ? 'guests.detail' : 'admin.detail')} onClose={close} size={410}>
      {error ? <RequestError account busy={isFetching} error={error} retry={refetch} /> : !data ? <Skeleton active /> :
        <div className="user-detail">
          <UserAvatar account={data} />
          <dl>
            <dt>{t('auth.id')}</dt><dd>#{data.id}</dd>
            <dt>{t('auth.email')}</dt><dd>{data.email}</dd>
            <dt>{t('auth.role')}</dt><dd><RoleTag role={data.role} /></dd>
          </dl>
          {customersOnly && <GuestProfileNotice />}
        </div>}
    </Drawer>
  )
}
