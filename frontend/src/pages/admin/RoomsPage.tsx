import { useState } from 'react'
import { Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'
import { InventoryHeading, RequestError } from '../../components/admin/AdminFeedback'
import { AdminPagination } from '../../components/admin/AdminPagination'
import { RoomFilter } from '../../components/admin/rooms/RoomFilter'
import { RoomTable } from '../../components/admin/rooms/RoomTable'
import { InventoryDeleteModal } from '../../components/admin/InventoryActions'
import { RoomDetailDrawer, RoomEditor } from '../../components/admin/rooms/RoomDialog'
import { useRoomInventory } from '../../hooks/admin/useRoomInventory'
import { usePageTitle } from '../../hooks/usePageTitle'
import type { Room } from '../../types/room'
import '../../styles/admin-rooms.css'

type Dialog = { kind: 'create' } | { kind: 'edit' | 'detail' | 'delete'; room: Room }

export default function RoomsPage() {
  const { t } = useTranslation()
  usePageTitle(t('inventory.manage'))
  const search = useRoomInventory()
  const { list, filters, update, clear } = search
  const filtered = !!(filters.roomNumber || filters.roomType || filters.status)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [success, setSuccess] = useState('')
  const close = () => setDialog(null)

  function open(next: Dialog) {
    setSuccess('')
    setDialog(next)
  }

  function completed() {
    close()
    if (dialog?.kind === 'create') {
      clear()
      setSuccess('inventory.created')
    } else if (dialog?.kind === 'delete') {
      if (filters.page > 0 && list.data?.content.length === 1) update({ page: filters.page - 1 }, true)
      setSuccess('inventory.deleted')
    } else {
      setSuccess('inventory.updated')
    }
  }

  return (
    <>
      <InventoryHeading section="inventory" filtered={filtered} total={list.data?.totalElements}
        create={() => open({ kind: 'create' })} success={success} dismiss={() => setSuccess('')} />
      <section className="admin-box inventory-panel" aria-label={t('admin.rooms')} aria-busy={list.isFetching}>
        <RoomFilter search={search} />
        {list.error ? <RequestError busy={list.isFetching} error={list.error} retry={list.refetch} />
          : !list.data ? <Skeleton active paragraph={{ rows: 5 }} /> : <>
            {list.data.content.length ? (
              <RoomTable rows={list.data.content} sort={filters.sort} update={update}
                onAction={(kind, room) => open({ kind, room })} />
            ) : <p className="admin-empty" role="status">{t(filtered ? 'inventory.noMatches' : 'inventory.empty')}</p>}
            <AdminPagination data={list.data} update={update} range="inventory.range" />
          </>}
      </section>
      {dialog?.kind === 'detail' && <RoomDetailDrawer id={dialog.room.id} close={close} />}
      {dialog?.kind === 'delete' && <InventoryDeleteModal item={dialog.room} close={close} onDeleted={completed} />}
      {(dialog?.kind === 'edit' || dialog?.kind === 'create') &&
        <RoomEditor id={dialog.kind === 'edit' ? dialog.room.id : undefined} close={close} onSaved={completed} />}
    </>
  )
}
