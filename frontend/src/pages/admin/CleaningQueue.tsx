import { Button, Empty, Popconfirm } from 'antd'
import { Check, Clock3 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { buildBoard } from '../../utils/roomBoard'
import type { Room } from '../../types/room'

interface Props {
  rows: ReturnType<typeof buildBoard>
  filtered: boolean
  pending?: number
  complete: (room: Pick<Room, 'id' | 'updatedAt'>) => void
}

export function CleaningQueue({ rows, filtered, pending, complete }: Props) {
  const { t } = useTranslation()
  const jobs = rows.filter(r => r.state === 'cleaning')
  const priority = jobs.filter(r => r.stay)
  const regular = jobs.filter(r => !r.stay)

  return <div className="cleaning-queue">
    {!jobs.length && <Empty description={t(filtered ? 'desk.empty' : 'desk.finished')} />}
    {[priority, regular].map((group, index) => group.length > 0 &&
      <section key={index} className={index === 0 ? 'urgent' : ''}>
        <h2>{index === 0 && <Clock3 size={18} />}
          {t(index === 0 ? 'desk.priority' : 'desk.regular')} ({group.length})
        </h2>
        <ul>{group.map(({ room, stay }) => <li key={room.id}>
          <div>
            <strong>{t('desk.room')} {room.roomNumber}</strong>
            <p>{t('desk.floor')} {room.floor} · {room.roomType}</p>
          </div>
          {stay && <span>{t('desk.arriving')}</span>}
          <Popconfirm key={room.updatedAt} placement="topRight" title={t('desk.clean') + ' · ' + room.roomNumber + '?'}
            okText={t('desk.confirm')} cancelText={t('desk.cancel')}
            disabled={pending !== undefined} onConfirm={() => complete(room)}>
            <Button icon={<Check size={16} />} loading={pending === room.id}
              disabled={pending !== undefined}>{t('desk.clean')}</Button>
          </Popconfirm>
        </li>)}</ul>
      </section>)}
  </div>
}
