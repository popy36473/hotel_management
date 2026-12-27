import { useEffect } from 'react'
import { hotel } from '../constants/hotel'

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | ${hotel.name}`
  }, [title])
}
