import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react'
import type { GalleryItem } from '../../utils/photos'
import { Dialog } from './Dialog'
import { Photo } from './Photo'

interface GalleryProps {
  items: GalleryItem[]
  room?: boolean
}

export function Gallery({ items, room = false }: GalleryProps) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<number | null>(null)
  const active = selected === null ? null : items[selected]
  function step(direction: number) {
    setSelected((index) => ((index ?? 0) + direction + items.length) % items.length)
  }
  return (
    <>
      <div className={room ? 'photo-mosaic room-mosaic' : 'photo-mosaic hotel-mosaic'}>
        {items.map(({ photo, alt }, index) => (
          <button
            type="button" key={photo} className="photo-link"
            aria-label={t('gallery.zoom', { image: alt })} aria-haspopup="dialog"
            onClick={() => setSelected(index)}
          >
            <Photo photo={photo} alt={alt} priority={room && index === 0}
              sizes={index === 0 ? '(max-width: 760px) 100vw, 55vw' : '(max-width: 760px) 50vw, 30vw'} />
            <Maximize2 size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
      {active && selected !== null && (
        <Dialog className="lightbox" title={t('gallery.title')} onClose={() => setSelected(null)} onStep={step}>
          <figure>
            <Photo key={active.photo} photo={active.photo} alt={active.alt} priority />
            <figcaption>
              <span>{active.alt}</span>
              <span>{selected + 1} / {items.length}</span>
            </figcaption>
          </figure>
          <button type="button" className="circle-control previous" aria-label={t('gallery.prev')} onClick={() => step(-1)}>
            <ChevronLeft size={23} />
          </button>
          <button type="button" className="circle-control next" aria-label={t('gallery.next')} onClick={() => step(1)}>
            <ChevronRight size={23} />
          </button>
        </Dialog>
      )}
    </>
  )
}
