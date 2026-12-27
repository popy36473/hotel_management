import { CleaningQueue } from './CleaningQueue'
import { useState } from 'react'
import axios from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Empty, Input, Modal, Select, Spin } from 'antd'
import { RefreshCw, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useAuthStore } from '../../stores/authStore'
import { roomService } from '../../services/room/roomService'
import { bookingService } from '../../services/booking/bookingService'
import { hotelDay, hotelZone } from '../../utils/analyticsDates'
import { buildBoard, states, type State } from '../../utils/roomBoard'
import type { Room, RoomStatus } from '../../types/room'
import '../../styles/room-board.css'

async function inventory(signal: AbortSignal) {
  const rooms: Room[] = []
  for (let page = 0; ; page++) {
    const result = await roomService.inventory({
      roomNumber: '', roomType: '', sort: 'id,asc', size: 50, page,
    }, signal)
    rooms.push(...result.content)
    if (result.last || page + 1 >= result.totalPages) return rooms
  }
}

async function loadBoard(signal: AbortSignal) {
  const [rooms, bookings] = await Promise.all([inventory(signal), bookingService.deskStays(signal)])
  return buildBoard(rooms, bookings, hotelDay())
}

export default function RoomBoard({ housekeeping = false }: { housekeeping?: boolean }) {
  const { t, i18n } = useTranslation()
  const title = t(housekeeping ? 'admin.housekeeping' : 'admin.board')
  usePageTitle(title)
  const [filter, setFilter] = useState<State | 'all'>('all')
  const [search, setSearch] = useState('')
  const [floor, setFloor] = useState(0)
  const [selected, select] = useState<number>()
  const generation = useAuthStore(s => s.generation)
  const cache = useQueryClient()
  const query = useQuery({
    queryKey: ['room-board', generation], queryFn: ({ signal }) => loadBoard(signal), refetchInterval: 30000,
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
  })
  const rows = query.data ?? []
  const current = rows.find(r => r.room.id === selected)
  const change = useMutation({
    mutationFn: ({ room, status }: { room: Pick<Room, 'id' | 'updatedAt'>; status: RoomStatus }) =>
      roomService.changeStatus(room.id, status, room.updatedAt),
    gcTime: 0, retry: false, networkMode: 'always',
    onSuccess: () => {
      select(undefined)
    },
    onSettled: async () => {
      if (generation !== useAuthStore.getState().generation) return
      await Promise.all(['room-board', 'admin-rooms', 'admin-room-detail', 'rooms', 'availability', 'admin-analytics']
        .map(key => cache.invalidateQueries({ queryKey: [key] })))
    },
  })
  const floors = [...new Set(rows.map(r => r.room.floor))]
  const failure = axios.isAxiosError(change.error) && change.error.response?.status === 409
    ? t('desk.conflict') : t('desk.failed')
  const matching = rows.filter(({ room }) => (!floor || room.floor === floor) &&
    room.roomNumber.toLowerCase().includes(search.trim().toLowerCase()))
  const visible = matching.filter(r => filter === 'all' || filter === r.state)
  const cleaning = current?.state === 'cleaning'
  const maintenance = current?.state === 'maintenance'

  return <section className="room-board">
    <header>
      <h1>{title}</h1>
      {!!query.dataUpdatedAt && <small>{t('desk.updated')} {new Date(query.dataUpdatedAt)
        .toLocaleTimeString(i18n.language, { timeZone: hotelZone })}</small>}
      <Button icon={<RefreshCw size={16} />} loading={query.isFetching}
        onClick={() => query.refetch()}>{t('desk.refresh')}</Button>
    </header>
    {query.isError ? <Alert type="error" showIcon title={t('desk.error')} /> :
      query.isPending ? <Spin /> : <>
        <div className="board-tools">
          <Input prefix={<Search size={16} />} allowClear value={search} aria-label={t('desk.search')}
            placeholder={t('desk.search')} onChange={e => setSearch(e.target.value)} />
          <Select value={floor} onChange={setFloor} aria-label={t('desk.floor')}
            options={[0, ...floors].map(value => ({ value, label: t('desk.floor') + ' · ' + (value || t('desk.all')) }))} />
        </div>
        {change.isSuccess && <Alert type="success" showIcon title={t('desk.saved') + ' ' + change.data.roomNumber} />}
        {change.isError && !current && <Alert type="error" showIcon title={failure} />}
        {housekeeping ? <CleaningQueue rows={matching} filtered={!!floor || !!search.trim()}
          pending={change.isPending ? change.variables.room.id : undefined}
          complete={room => change.mutate({ room, status: 'ACTIVE' })} /> : <>
        <div className="board-filters">
          {(['all', ...states] as const).map(key => <button key={key} data-state={key}
            aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {key !== 'all' && <i />}{t('desk.' + key)}
            <strong>{key === 'all' ? matching.length : matching.filter(r => r.state === key).length}</strong>
          </button>)}
        </div>
        {!visible.length && <Empty description={t('desk.empty')} />}
        {floors.map(level => {
          const units = visible.filter(r => r.room.floor === level)
          return units.length > 0 && <section className="board-floor" key={level}>
            <h2>{t('desk.floor')} {level}</h2>
            <div>{units.map(({ room, state, stay }) =>
              <button key={room.id} data-state={state} disabled={change.isPending}
                onClick={() => { change.reset(); select(room.id) }}>
                <strong><i />{room.roomNumber}</strong>
                <span>{t('desk.' + state)}</span>
                <small>{room.roomType}</small>
                {stay && (state === 'cleaning' || state === 'maintenance') && <b>{t('desk.arriving')}</b>}
              </button>)}</div>
          </section>
        })}
        </>}
      </>}
    {current && !query.isError && <Modal open footer={null} onCancel={() => select(undefined)}
      title={current.room.roomNumber + ' · ' + current.room.roomType}>
      <p>{t('desk.floor')} {current.room.floor} · {t('desk.' + current.state)}</p>
      {current.stay && <>
        <p>{t(current.stay.state === 'CHECKED_IN' ? 'desk.occupied' : 'desk.arriving')} · {current.stay.arrival} → {current.stay.departure}</p>
        <Link className="admin-btn" to={'/admin/invoices/' + current.stay.id}>{t('desk.invoice')}</Link>
      </>}
      {change.isError && <Alert type="error" title={failure} />}
      {current.state === 'occupied' ? <p>{t('desk.afterCheckout')}</p> :
        <div className="room-actions">
          <Button type="primary" disabled={change.isPending}
            onClick={() => change.mutate({ room: current.room, status: cleaning ? 'ACTIVE' : 'CLEANING' })}>
            {t(cleaning ? 'desk.clean' : maintenance ? 'desk.endMaintenance' : 'desk.dirty')}
          </Button>
          {!maintenance && <Button disabled={change.isPending}
            onClick={() => change.mutate({ room: current.room, status: 'MAINTENANCE' })}>
            {t('desk.startMaintenance')}
          </Button>}
        </div>}
    </Modal>}
  </section>
}
