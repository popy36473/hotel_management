import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface PaginationProps {
  page: number
  pages: number
  onPage: (page: number) => void
}

export function Pagination({ page, pages, onPage }: PaginationProps) {
  const { t } = useTranslation()
  if (pages <= 1) return null
  const start = Math.max(0, Math.min(page - 2, pages - 5))
  const visible = Array.from({ length: Math.min(pages, 5) }, (_, index) => start + index)

  return (
    <nav className="pagination" aria-label={t('pagination.title')}>
      <button type="button" disabled={!page} aria-label={t('pagination.prev')} onClick={() => onPage(page - 1)}>
        <ChevronLeft size={18} />
      </button>
      {visible.map((index) => (
        <button type="button" key={index} aria-current={index === page ? 'page' : undefined}
          aria-label={t('pagination.page', { number: index + 1 })} onClick={() => onPage(index)}>
          {index + 1}
        </button>
      ))}
      <button type="button" disabled={page >= pages - 1} aria-label={t('pagination.next')} onClick={() => onPage(page + 1)}>
        <ChevronRight size={18} />
      </button>
    </nav>
  )
}
