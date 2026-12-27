import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowRight, CalendarX2 } from 'lucide-react'
import { SearchBar } from '../../components/forms/SearchBar'
import { RoomCard } from '../../components/rooms/RoomCard'
import { Pagination } from '../../components/rooms/Pagination'
import { EmptyState, Loading, QueryError } from '../../components/common/QueryState'
import { Photo } from '../../components/common/Photo'
import { hotel } from '../../constants/hotel'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useRooms } from '../../hooks/useRooms'
import { sortOptions, type RoomSearch } from '../../types/room'
import { readSearch, searchError, searchParams } from '../../utils/roomSearch'
import { MAX_CAPACITY } from '../../utils/dates'

const sortLabels = ['filters.default', 'filters.ascending', 'filters.descending'] as const

function focusResults() {
  document.getElementById('results-title')?.focus({ preventScroll: true })
  document.getElementById('results')?.scrollIntoView()
}

export default function RoomsPage() {
  const { t } = useTranslation()
  const { state } = useLocation()
  const [params, setParams] = useSearchParams()
  const search = readSearch(params)
  const invalid = searchError(search)
  const dated = Boolean(search.arrival || search.departure)
  const { data, error, isFetching, refetch } = useRooms(search)
  const { arrival, departure, capacity } = search
  const usableGuests = Number.isInteger(capacity) && capacity > 0 && capacity <= MAX_CAPACITY ? capacity : 1
  const query = params.toString()
  usePageTitle(t('nav.rooms'))

  useEffect(() => {
    if (state?.focusResults) focusResults()
  }, [state])

  function update(changes: Partial<RoomSearch>) {
    const next = searchParams({ ...search, page: 0, ...changes })
    if (next.toString() === query) {
      if (!invalid) void refetch()
    } else {
      setParams(next)
    }
  }

  const noDates = (
    <button type="button" className="text-action" onClick={() => update({ arrival: '', departure: '' })}>
      <CalendarX2 size={16} />{t('search.withoutDates')}
    </button>
  )

  return (
    <>
      <div className="rooms-banner">
        <Photo photo="deluxe" alt={t('photos.deluxe')} priority />
        <div>
          <p className="hero-kicker">{hotel.name}</p>
          <h1>{t('nav.rooms')}</h1>
        </div>
      </div>
      <div className="container-page rooms-content">
        <SearchBar key={query} initial={{ arrival, departure, capacity: usableGuests }}
          filters={search} onSearch={(criteria) => {
            update(criteria)
            focusResults()
          }} />
        <section aria-labelledby="results-title" id="results">
          <div className="results-header">
            <div aria-live="polite">
              <h2 id="results-title" tabIndex={-1}>{t(dated ? 'rooms.byDate' : 'rooms.catalogue')}</h2>
              {data && !invalid && !error && !isFetching && <p>{t('rooms.count', { count: data.totalElements })}</p>}
            </div>
            <label className="sort-field">
              <span>{t('filters.sort')}</span>
              <select value={search.sort} onChange={(e) => update({ sort: sortOptions[e.currentTarget.selectedIndex] })}>
                {sortOptions.map((sort, index) => <option key={sort} value={sort}>{t(sortLabels[index])}</option>)}
              </select>
            </label>
          </div>
          {invalid ? (
            <EmptyState message={t(invalid)}>
              <Link className="text-action" to="/rooms">{t('filters.reset')}</Link>
            </EmptyState>
          ) : isFetching ? <Loading /> : error ? (
            <QueryError error={error} retry={refetch} availability={dated}>
              {dated && noDates}
            </QueryError>
          ) : data && data.totalPages > 0 && data.page >= data.totalPages ? (
            <EmptyState message={t('rooms.missingPage')}>
              <button className="text-action" type="button" onClick={() => update({ page: 0 })}>
                {t('pagination.first')}<ArrowRight size={16} />
              </button>
            </EmptyState>
          ) : data?.content.length ? (
            <>
              <div className="room-grid">
                {data.content.map((room) => (
                  <RoomCard item={room} key={room.id} to={`/rooms/${room.id}${query ? `?${query}` : ''}`} />
                ))}
              </div>
              <Pagination page={data.page} pages={data.totalPages} onPage={(page) => {
                update({ page })
                focusResults()
              }} />
              {dated && <div className="mt-8 flex justify-center">{noDates}</div>}
            </>
          ) : (
            <EmptyState message={t(dated ? 'rooms.emptyDated' : 'rooms.empty')}>
              <div className="flex flex-wrap justify-center gap-4">
                {dated && noDates}
                <Link className="text-action" to="/rooms">{t('filters.reset')}<ArrowRight size={16} /></Link>
              </div>
            </EmptyState>
          )}
        </section>
      </div>
    </>
  )
}
