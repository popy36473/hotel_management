import { Pagination } from 'antd'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { PageResponse } from '../../types/api'
import { sizes, type AdminPage } from '../../utils/adminPaging'

type Update = (changes: Partial<AdminPage>) => void

export function IdHeader({ sort, update }: { sort: AdminPage['sort']; update: Update }) {
  const { t } = useTranslation()
  const asc = sort === 'id,asc'
  const SortIcon = asc ? ArrowUp : ArrowDown
  return (
    <th scope="col" aria-sort={asc ? 'ascending' : 'descending'}>
      <button type="button" onClick={() => update({ sort: asc ? 'id,desc' : 'id,asc' })}
        aria-label={t(asc ? 'admin.sortDesc' : 'admin.sortAsc')}>
        {t('admin.id')}<SortIcon size={15} />
      </button>
    </th>
  )
}

interface Props {
  data: PageResponse<unknown>
  update: Update
  range: string
}

export function AdminPagination({ data, update, range }: Props) {
  const { t } = useTranslation()
  const { content, page, totalElements, size } = data
  const start = page * size
  return (
    <div className="user-pages">
      <span>{t(range, { first: content.length ? start + 1 : 0, last: start + content.length, total: totalElements })}</span>
      <label>
        <select aria-label={t('admin.pageSize')} value={size} onChange={(e) => update({ size: Number(e.target.value) })}>
          {sizes.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        {t('admin.pageSize')}
      </label>
      <Pagination current={page + 1} pageSize={size} total={totalElements} showSizeChanger={false}
        hideOnSinglePage showLessItems onChange={(next) => update({ page: next - 1 })} />
    </div>
  )
}
