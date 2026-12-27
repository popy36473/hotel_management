import { Input } from 'antd'
import { ChevronDown, RotateCcw, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { useRoomInventory } from '../../../hooks/admin/useRoomInventory'
import { useRoomTypes } from '../../../hooks/useRooms'
import { roomStatusSchema } from '../../../types/room'
import { RefreshButton, RequestError } from '../AdminFeedback'

export function RoomFilter({ search }: { search: ReturnType<typeof useRoomInventory> }) {
  const { t } = useTranslation()
  const { list, input, setInput, filters, update, clear } = search
  const types = useRoomTypes()
  const roomNumber = input.trim()
  return (
    <>
      <div className="user-filter inventory-filter">
        <Input prefix={<Search size={17} />} value={input} onChange={(e) => setInput(e.target.value)}
          autoComplete="off" allowClear maxLength={20} aria-label={t('inventory.search')} placeholder={t('inventory.search')} />
        <div className="role-filter">
          <select aria-label={t('inventory.type')} disabled={types.isPending} value={filters.roomType}
            onChange={(e) => update({ roomType: e.target.value, roomNumber })}>
            <option value="">{t(types.isPending ? 'common.loading' : 'inventory.allTypes')}</option>
            {filters.roomType && !types.data?.some((type) => type.name === filters.roomType) &&
              <option value={filters.roomType}>{filters.roomType}</option>}
            {types.data?.map(({ id, name }) => <option key={id} value={name}>{name}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </div>
        <div className="role-filter">
          <select aria-label={t('inventory.status')} value={filters.status ?? ''}
            onChange={(e) => update({ status: roomStatusSchema.safeParse(e.target.value).data, roomNumber })}>
            <option value="">{t('inventory.allStates')}</option>
            {roomStatusSchema.options.map((status) => <option key={status} value={status}>{t('inventory.' + status)}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </div>
        <button type="button" className="clear-filters" onClick={clear}><RotateCcw size={15} />{t('admin.clear')}</button>
        <RefreshButton busy={list.isFetching || types.isFetching} refresh={() => {
          void list.refetch()
          void types.refetch()
        }} />
      </div>
      {types.error && <RequestError error={types.error} busy={types.isFetching} retry={types.refetch} />}
    </>
  )
}
