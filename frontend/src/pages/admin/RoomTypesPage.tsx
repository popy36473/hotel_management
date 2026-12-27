import { useState } from 'react'
import { Input, Skeleton } from 'antd'
import { RotateCcw, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { InventoryHeading, RefreshButton, RequestError } from '../../components/admin/AdminFeedback'
import { AdminPagination } from '../../components/admin/AdminPagination'
import { RoomTypeTable } from '../../components/admin/roomTypes/RoomTypeTable'
import { RoomTypeDialog } from '../../components/admin/roomTypes/RoomTypeDialog'
import { InventoryDeleteModal } from '../../components/admin/InventoryActions'
import { useRoomTypeList } from '../../hooks/admin/useRoomTypes'
import { usePageTitle } from '../../hooks/usePageTitle'
import type { RoomType } from '../../types/room'
import '../../styles/admin-room-types.css'

type Dialog = { kind: 'create' } | { kind: 'detail' | 'edit' | 'delete'; type: RoomType }

export default function RoomTypesPage() {
  const { t } = useTranslation()
  usePageTitle(t('roomTypes.manage'))
  const { list, filters, update, clear, input, setInput } = useRoomTypeList()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [success, setSuccess] = useState('')
  const close = () => setDialog(null)
  const invalidName = filters.name.length > 100

  function open(next: Dialog) {
    setSuccess('')
    setDialog(next)
  }

  function completed() {
    close()
    if (dialog?.kind === 'create') {
      clear()
      setSuccess('roomTypes.created')
    } else if (dialog?.kind === 'delete') {
      if (filters.page > 0 && list.data?.content.length === 1) update({ page: filters.page - 1 }, true)
      setSuccess('roomTypes.deleted')
    } else {
      setSuccess('roomTypes.updated')
    }
  }

  return (
    <>
      <InventoryHeading section="roomTypes" filtered={!!filters.name} total={list.data?.totalElements}
        create={() => open({ kind: 'create' })} success={success} dismiss={() => setSuccess('')} />
      <section className="admin-box room-types-panel" aria-label={t('admin.categories')} aria-busy={list.isFetching}>
        <div className="user-filter">
          <Input prefix={<Search size={17} />} value={input} onChange={(e) => setInput(e.target.value)}
            autoComplete="off" allowClear maxLength={100} aria-label={t('roomTypes.search')} placeholder={t('roomTypes.search')} />
          <button type="button" className="clear-filters" onClick={clear}><RotateCcw size={15} />{t('admin.clear')}</button>
          {!invalidName && <RefreshButton busy={list.isFetching} refresh={() => void list.refetch()} />}
        </div>
        {invalidName ? <p role="alert" className="admin-empty">{t('roomTypes.nameLength')}</p>
          : list.error ? <RequestError busy={list.isFetching} error={list.error} retry={list.refetch} />
          : !list.data ? <Skeleton active paragraph={{ rows: 5 }} /> : <>
            {list.data.content.length ? (
              <RoomTypeTable rows={list.data.content} sort={filters.sort} update={update}
                onAction={(kind, type) => open({ kind, type })} />
            ) : <p className="admin-empty" role="status">{t(filters.name ? 'roomTypes.noMatches' : 'roomTypes.empty')}</p>}
            <AdminPagination data={list.data} update={update} range="roomTypes.range" />
          </>}
      </section>
      {dialog && (dialog.kind === 'delete'
        ? <InventoryDeleteModal item={dialog.type} close={close} onDeleted={completed} />
        : <RoomTypeDialog kind={dialog.kind} id={dialog.kind === 'create' ? undefined : dialog.type.id}
            close={close} onSaved={completed} />)}
    </>
  )
}
