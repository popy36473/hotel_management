export const sizes = [5, 10, 20, 50] as const

export interface AdminPage {
  size: number
  page: number
  sort: 'id,asc' | 'id,desc'
}

export function readPage(params: URLSearchParams): AdminPage {
  const size = sizes.find((n) => String(n) === params.get('size')) ?? 10
  const page = Number(params.get('page'))
  return {
    size,
    page: Number.isInteger(page) && page > 0 && page * size <= 2_147_483_647 ? page : 0,
    sort: params.get('sort') === 'id,asc' ? 'id,asc' : 'id,desc',
  }
}

export function pageParams({ page, size, sort }: AdminPage) {
  return new URLSearchParams({ page: String(page), size: String(size), sort })
}
