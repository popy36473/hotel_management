import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowUpRight, BedDouble, DoorOpen, Hourglass, CalendarCheck2, Wrench, Sparkles } from 'lucide-react'
import type { Analytics } from '../../../hooks/admin/useAnalytics'
import { countText } from '../../../utils/analytics'

export function LiveInventory({ report }: { report: Analytics }) {
  const { t } = useTranslation()
  const { inventory, bookings, rooms } = report
  const stock = inventory.error ? undefined : inventory.data
  const live = rooms.error ? undefined : rooms.data
  const counts = [
    ['inUse', BedDouble, bookings.error ? undefined : bookings.data?.inUse, bookings.isPending],
    ['free', DoorOpen, live?.free, rooms.isPending],
    ['held', Hourglass, live?.held, rooms.isPending],
    ['reserved', CalendarCheck2, live?.reserved, rooms.isPending],
    ['maintenance', Wrench, stock?.maintenance, inventory.isPending],
    ['cleaning', Sparkles, stock?.cleaning, inventory.isPending],
  ] as const
  return <section className="admin-box ins-stock">
    <div className="ins-heading">
      <div><h2>{t('insights.inventory')}</h2>
        <p>{stock && t('insights.totalRooms', { count: stock.total, inactive: stock.inactive })}</p></div>
      <Link className="ins-go" to="/admin/rooms" aria-label={t('admin.rooms')}><ArrowUpRight size={18} /></Link>
    </div>
    <dl>{counts.map(([name, Icon, value, pending]) =>
      <div key={name}>
        <dt><Icon size={16} />{t('insights.' + name)}</dt>
        <dd>{pending ? <div className="stat-loading" /> : value == null ? '—' : countText(value)}</dd>
      </div>)}</dl>
  </section>
}
