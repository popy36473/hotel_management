import { Link } from 'react-router-dom'
import { hotel } from '../../constants/hotel'

export function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link className="brand" to="/" onClick={onClick}>
      <svg viewBox="0 0 50 54" fill="currentColor" aria-hidden="true">
        <path d="M3 9h15v1.2c-4.4.3-5 1.2-5 5V41h8c5.4 0 7.5-2.7 9.4-9h1.2L30 43H3v-1.2c4.2-.2 5-1.3 5-5.2V15.2c0-3.8-.6-4.7-5-5Z" />
        <path d="M19 15h13v1c-3 .3-4.4 1.3-4.4 4.8v5.6h11.2v-5.6c0-3.5-1-4.6-4.4-4.8v-1H48v1c-3.7.3-4.4 1.3-4.4 4.8v21c0 3.7.7 4.8 4.4 5.1V48H34.4v-1.1c3.4-.3 4.4-1.4 4.4-5.1V28.3H27.6v6l-3.8 4H23V20.8c0-3.5-.8-4.5-4-4.8Z" />
        <path d="M26 1c0 3.5 2 5.5 5.5 6C28 7.7 26 9.7 26 13c-.6-3.3-2.4-5.3-6-6 3.6-.5 5.4-2.5 6-6Z" />
      </svg>
      <span>{hotel.name}</span>
    </Link>
  )
}
