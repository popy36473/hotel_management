import { InventoryActions, type InventoryAction } from '../InventoryActions'
import { useTranslation } from 'react-i18next'
import type { RoomType } from '../../../types/room'
import type { AdminPage } from '../../../utils/adminPaging'
import { formatVnd } from '../../../utils/format'
import { IdHeader } from '../AdminPagination'

interface Props {
  rows: RoomType[]
  sort: AdminPage['sort']
  update: (changes: Partial<AdminPage>) => void
  onAction: (action: InventoryAction, type: RoomType) => void
}

export function RoomTypeTable({ rows, sort, update, onAction }: Props) {
  const { t, i18n } = useTranslation()
  return (
    <table className="room-types-table admin-table">
      <thead>
        <tr>
          <IdHeader sort={sort} update={update} />
          <th scope="col">{t('roomTypes.name')}</th>
          <th scope="col">{t('roomTypes.capacity')}</th>
          <th scope="col">{t('admin.perNight')}</th>
          <th scope="col">{t('roomTypes.amenities')}</th>
          <th scope="col">{t('roomTypes.description')}</th>
          <th scope="col">{t('admin.actions')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((type) => (
          <tr key={type.id}>
            <td>#{type.id}</td>
            <td>{type.name}</td>
            <td>{t('common.guests', { count: type.capacity })}</td>
            <td>{formatVnd(type.pricePerNight, i18n.language)}<span>{t('room.perNight')}</span></td>
            <td data-label={t('roomTypes.amenities')}><span>{type.amenities || '—'}</span></td>
            <td data-label={t('roomTypes.description')}><span>{type.description || '—'}</span></td>
            <td><InventoryActions item={type} onAction={(action) => onAction(action, type)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
