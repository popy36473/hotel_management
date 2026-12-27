import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRoomType, useRoomTypes } from '../../hooks/useRooms'
import type { RoomType } from '../../types/room'
import { roomPhoto } from '../../utils/photos'
import { roomsUrl } from '../../utils/roomSearch'
import { Dialog } from '../common/Dialog'
import { Photo } from '../common/Photo'
import { EmptyState, Loading, QueryError } from '../common/QueryState'
import { RoomCard } from '../rooms/RoomCard'
import { Amenities, Capacity, Price } from '../rooms/RoomInfo'

function TypeDetails({ type, close }: { type: RoomType; close: () => void }) {
  const { t } = useTranslation()
  const { data, error, refetch, isFetching } = useRoomType(type.id)
  return (
    <Dialog title={type.name} onClose={close} className="type-dialog">
      {isFetching && !data ? <Loading count={1} /> : error ? <QueryError error={error} retry={refetch} /> : data && (
        <>
          <Photo photo={roomPhoto(data.name)} alt={t('photos.roomType', { type: data.name })} sizes="640px" priority />
          <div className="type-detail">
            <h2 className="section-title">{data.name}</h2>
            <Capacity count={data.capacity} />
            <p className="body-copy">{data.description || t('room.noDescription')}</p>
            <Amenities value={data.amenities} />
            <div className="card-bottom">
              <Price amount={data.pricePerNight} />
              <Link className="button button-dark" to={roomsUrl({ roomType: data.name })}>
                {t('common.viewRooms')}<ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </>
      )}
    </Dialog>
  )
}

export function RoomTypes() {
  const { t } = useTranslation()
  const types = useRoomTypes()
  const [selected, setSelected] = useState<RoomType | null>(null)
  const rail = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: true, right: false })

  useEffect(() => {
    const list = rail.current
    if (!list) return
    const update = () => {
      setEdges({ left: list.scrollLeft < 2, right: list.scrollLeft + list.clientWidth >= list.scrollWidth - 2 })
    }
    const resize = new ResizeObserver(update)
    resize.observe(list)
    list.addEventListener('scroll', update, { passive: true })
    return () => {
      resize.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [types.data, types.error])

  function move(direction: number) {
    const list = rail.current
    if (!list?.firstElementChild) return
    const gap = parseFloat(getComputedStyle(list).columnGap)
    list.scrollBy({ left: (list.firstElementChild.getBoundingClientRect().width + gap) * direction })
  }

  return (
    <section id="room-types" className="types-section section-space" aria-labelledby="types-title">
      <div className="container-page">
        <div className="section-header">
          <div>
            <p className="eyebrow">{t('types.eyebrow')}</p>
            <h2 className="section-title" id="types-title">{t('types.title')}</h2>
          </div>
          {Boolean(types.data?.length) && !types.error && !(edges.left && edges.right) && (
            <div className="flex gap-3">
              <button type="button" className="circle-control" aria-label={t('types.prev')} disabled={edges.left} onClick={() => move(-1)}>
                <ChevronLeft size={20} />
              </button>
              <button type="button" className="circle-control" aria-label={t('types.next')} disabled={edges.right} onClick={() => move(1)}>
                <ChevronRight size={20} />
              </button>
            </div>
          )}
        </div>
        {types.isFetching && !types.data ? <Loading />
          : types.error ? <QueryError error={types.error} retry={types.refetch} />
          : !types.data?.length ? <EmptyState message={t('types.empty')} />
          : (
            <div className="type-rail" ref={rail}>
              {types.data.map((item) => <RoomCard key={item.id} item={item} viewType={setSelected} />)}
            </div>
          )}
        <div className="mt-10 flex justify-center">
          <Link className="text-action underline-action" to="/rooms">
            {t('types.all')}<ArrowRight size={18} />
          </Link>
        </div>
      </div>
      {selected && <TypeDetails type={selected} close={() => setSelected(null)} />}
    </section>
  )
}
