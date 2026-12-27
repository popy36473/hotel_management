import { useState } from 'react'
import { Drawer, Modal, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'
import { useInventoryDetail, useInventoryMutation } from '../../../hooks/admin/useRoomInventory'
import { useRoomTypes } from '../../../hooks/useRooms'
import { roomService } from '../../../services/room/roomService'
import type { Room } from '../../../types/room'
import { roomChanged, type RoomFormValues, type RoomInput } from '../../../utils/adminRoom'
import { formatVnd } from '../../../utils/format'
import { RequestError } from '../AdminFeedback'
import { RoomForm } from './RoomForm'
import { StatusTag } from './RoomTable'

export function RoomDetailDrawer({ id, close }: { id: number; close: () => void }) {
  const { t, i18n } = useTranslation()
  const { data, error, isFetching, refetch } = useInventoryDetail(id)
  return (
    <Drawer open title={t('inventory.detail')} onClose={close} size={440}>
      {error ? <RequestError error={error} busy={isFetching} retry={refetch} /> : !data ? <Skeleton active /> : (
        <dl className="user-detail inventory-detail">
          <dt>{t('admin.id')}</dt><dd>#{data.id}</dd>
          <dt>{t('inventory.roomNumber')}</dt><dd>{data.roomNumber}</dd>
          <dt>{t('inventory.floor')}</dt><dd>{data.floor}</dd>
          <dt>{t('inventory.type')}</dt><dd>{data.roomType}</dd>
          <dt>{t('inventory.status')}</dt><dd><StatusTag status={data.status} /></dd>
          <dt>{t('roomTypes.capacity')}</dt><dd>{t('common.guests', { count: data.capacity })}</dd>
          <dt>{t('admin.perNight')}</dt><dd>{formatVnd(data.pricePerNight, i18n.language)}</dd>
          <dt>{t('roomTypes.amenities')}</dt><dd>{data.amenities || '—'}</dd>
          <dt>{t('roomTypes.description')}</dt><dd>{data.description || '—'}</dd>
        </dl>
      )}
    </Drawer>
  )
}

interface EditorProps { id?: number; close: () => void; onSaved: () => void }

export function RoomEditor({ id, close, onSaved }: EditorProps) {
  const { t } = useTranslation()
  const detail = useInventoryDetail(id)
  const types = useRoomTypes()
  const write = useInventoryMutation((input: RoomInput) =>
    id === undefined ? roomService.create(input) : roomService.update(id, input))
  const change = useInventoryMutation(({ room, status }: { room: Room; status: Room['status'] }) =>
    roomService.changeStatus(room.id, status, room.updatedAt))
  const [saved, setSaved] = useState<Room>()
  const busy = write.isPending || change.isPending
  const failed = detail.error ? detail : types.error ? types : null

  async function save({ status, ...input }: RoomFormValues) {
    // A failed PATCH must never cause a second POST or PUT on resubmission.
    let current = saved ?? detail.data
    if (!saved && (!current || roomChanged(current, input, types.data ?? []))) {
      current = await write.mutateAsync(input)
      if (current.status !== status) setSaved(current)
    }
    if (current && current.status !== status) {
      await change.mutateAsync({ room: current, status })
    }
    onSaved()
  }

  return (
    <Modal title={t(id === undefined ? 'inventory.create' : 'inventory.edit')} open centered width={560}
      footer={null} closable={!busy} keyboard={!busy} mask={{ closable: false }} onCancel={close} className="admin-modal">
      {failed ? <RequestError error={failed.error} busy={failed.isFetching} retry={failed.refetch} />
        : !types.data || (id !== undefined && !detail.data) ? <Skeleton active />
        : !types.data.length ? <p className="admin-empty" role="status">{t('inventory.noTypes')}</p>
        : <RoomForm room={detail.data} types={types.data} saved={saved} close={close} save={save} />}
    </Modal>
  )
}
