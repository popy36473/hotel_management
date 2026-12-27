import { Drawer, Modal, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'
import { useInventoryMutation } from '../../../hooks/admin/useRoomInventory'
import { useRoomTypeDetail } from '../../../hooks/admin/useRoomTypes'
import { roomTypeService } from '../../../services/roomType/roomTypeService'
import { formatVnd } from '../../../utils/format'
import type { RoomTypeInput } from '../../../utils/roomTypeForm'
import { RequestError } from '../AdminFeedback'
import { RoomTypeForm } from './RoomTypeForm'

interface Props {
  kind: 'create' | 'edit' | 'detail'
  id?: number
  close: () => void
  onSaved: () => void
}

export function RoomTypeDialog({ kind, id, close, onSaved }: Props) {
  const { t, i18n } = useTranslation()
  const { data, error, isFetching, refetch } = useRoomTypeDetail(id)
  const save = useInventoryMutation((input: RoomTypeInput) =>
    id === undefined ? roomTypeService.create(input) : roomTypeService.update(id, input), 'roomTypes')
  const pending = error ? <RequestError error={error} busy={isFetching} retry={refetch} /> : <Skeleton active />

  if (kind === 'detail') {
    return (
      <Drawer open title={t('roomTypes.detail')} onClose={close} size={440}>
        {!data ? pending : (
          <dl className="user-detail room-type-detail">
            <dt>{t('admin.id')}</dt><dd>#{data.id}</dd>
            <dt>{t('roomTypes.name')}</dt><dd>{data.name}</dd>
            <dt>{t('roomTypes.capacity')}</dt><dd>{t('common.guests', { count: data.capacity })}</dd>
            <dt>{t('admin.perNight')}</dt><dd>{formatVnd(data.pricePerNight, i18n.language)}</dd>
            <dt>{t('roomTypes.amenities')}</dt><dd>{data.amenities || '—'}</dd>
            <dt>{t('roomTypes.description')}</dt><dd>{data.description || '—'}</dd>
          </dl>
        )}
      </Drawer>
    )
  }

  return (
    <Modal title={t(kind === 'create' ? 'roomTypes.create' : 'roomTypes.edit')} open centered width={560}
      footer={null} closable={!save.isPending} keyboard={!save.isPending} mask={{ closable: false }}
      onCancel={close} className="admin-modal">
      {kind === 'edit' && !data ? pending : (
        <RoomTypeForm type={data} close={close} save={async (input) => {
          await save.mutateAsync(input)
          onSaved()
        }} />
      )}
    </Modal>
  )
}
