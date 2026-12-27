import { useState } from 'react'
import { backupPhoto, photoUrl, type Photo as PhotoName } from '../../utils/photos'

interface PhotoProps {
  photo: PhotoName
  alt: string
  sizes?: string
  priority?: boolean
  className?: string
}

export function Photo({ photo, alt, sizes = '100vw', priority, className }: PhotoProps) {
  const [failed, setFailed] = useState<PhotoName | null>(null)
  const primary = photoUrl(photo, priority ? 2400 : 1280)
  const backup = failed === photo || (!navigator.onLine && !primary.startsWith('/'))
  const url = backup ? `/images/backup/${backupPhoto(photo)}.webp` : primary
  const srcSet = url.startsWith('/') ? undefined : [640, 960, 1280, 1600, 2000, 2400]
    .map((width) => `${photoUrl(photo, width)} ${width}w`)
    .join(', ')

  return (
    <img
      className={className}
      src={url}
      srcSet={srcSet}
      sizes={sizes}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      alt={alt}
      onError={backup ? undefined : () => setFailed(photo)}
    />
  )
}
