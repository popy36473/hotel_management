import { InventoryActions, type InventoryAction } from '../InventoryActions'
import { useTranslation } from 'react-i18next'
import type { Room, RoomStatus } from '../../../types/room'
import type { AdminPage } from '../../../utils/adminPaging'
import { formatVnd } from '../../../utils/format'
import { IdHeader } from '../AdminPagination'

export function StatusTag({ status }: { status: RoomStatus }) {
  const { t } = useTranslation()
  return <span className={'inventory-status status-' + status}>{t('inventory.' + status)}</span>
}

interface Props {
  rows: Room[]
  sort: AdminPage['sort']
  update: (changes: Partial<AdminPage>) => void
  onAction: (action: InventoryAction, room: Room) => void
}

export function RoomTable({ rows, sort, update, onAction }: Props) {
  const { t, i18n } = useTranslation()
  return (
    <table className="inventory-table admin-table">
      <thead>
        <tr>
          <IdHeader sort={sort} update={update} />
          <th scope="col">{t('inventory.roomNumber')}</th>
          <th scope="col">{t('inventory.floor')}</th>
          <th scope="col">{t('inventory.type')}</th>
          <th scope="col">{t('roomTypes.capacity')}</th>
          <th scope="col">{t('admin.perNight')}</th>
          <th scope="col">{t('inventory.status')}</th>
          <th scope="col">{t('admin.actions')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((room) => (
          <tr key={room.id}>
            <td>#{room.id}</td>
            <td><span>{t('inventory.roomNumber')} </span>{room.roomNumber}</td>
            <td><span>{t('inventory.floor')} </span>{room.floor}</td>
            <td>{room.roomType}</td>
            <td>{t('common.guests', { count: room.capacity })}</td>
            <td>{formatVnd(room.pricePerNight, i18n.language)}<span> {t('room.perNight')}</span></td>
            <td><StatusTag status={room.status} /></td>
            <td><InventoryActions item={room} onAction={(action) => onAction(action, room)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
