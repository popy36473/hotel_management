import { useRef } from 'react'
import { Modal, Tooltip } from 'antd'
import { Eye, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useInventoryMutation } from '../../hooks/admin/useRoomInventory'
import { roomService } from '../../services/room/roomService'
import { roomTypeService } from '../../services/roomType/roomTypeService'
import type { Room, RoomType } from '../../types/room'
import { authErrors } from '../../utils/authForm'

const actions = [['detail', Eye], ['edit', Pencil], ['delete', Trash2]] as const
export type InventoryAction = typeof actions[number][0]

interface ActionProps {
  item: Room | RoomType
  onAction: (action: InventoryAction) => void
}

export function InventoryActions({ item, onAction }: ActionProps) {
  const { t } = useTranslation()
  const section = 'roomNumber' in item ? 'inventory' : 'roomTypes'
  const name = 'roomNumber' in item ? item.roomNumber : item.name
  return actions.map(([kind, Icon]) => {
    const label = t(kind === 'detail' ? 'common.details' : section + '.' + kind)
    return (
      <Tooltip key={kind} title={label}>
        <button type="button" className={kind === 'delete' ? 'user-action remove' : 'user-action'}
          aria-label={label + ' ' + name} onClick={() => onAction(kind)}>
          <Icon size={17} />
        </button>
      </Tooltip>
    )
  })
}

interface DeleteProps { item: Room | RoomType; close: () => void; onDeleted: () => void }

export function InventoryDeleteModal({ item, close, onDeleted }: DeleteProps) {
  const { t } = useTranslation()
  const lock = useRef(false)
  const room = 'roomNumber' in item
  const section = room ? 'inventory' : 'roomTypes'
  const { mutate, isPending, error } = useInventoryMutation(
    room ? roomService.remove : roomTypeService.remove, section,
  )
  function confirm() {
    if (lock.current) return
    lock.current = true
    mutate(item.id, { onSuccess: onDeleted, onSettled: () => { lock.current = false } })
  }
  return (
    <Modal title={t(section + '.confirmTitle')} open centered onCancel={close} mask={{ closable: false }}
      closable={!isPending} keyboard={!isPending} className="admin-modal" footer={null}>
      <p>{room ? t('inventory.confirmText', { number: item.roomNumber, id: item.id })
        : t('roomTypes.confirmText', { name: item.name, id: item.id })}</p>
      <p>{t(section + '.deleteNote')}</p>
      {error && <p role="alert" className="field-error">{t(authErrors(error, 'admin').root || 'auth.invalid')}</p>}
      <div className="admin-modal-actions">
        <button type="button" className="admin-btn" onClick={close} disabled={isPending}>{t('admin.cancel')}</button>
        <button type="button" className="admin-btn danger" onClick={confirm} disabled={isPending}>
          {t(isPending ? 'auth.processing' : 'admin.confirm')}
        </button>
      </div>
    </Modal>
  )
}
