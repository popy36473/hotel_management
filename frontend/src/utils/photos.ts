import photos from '../assets/photos.json'

export type Photo = keyof typeof photos
export type GalleryItem = { photo: Photo; alt: string }

const byType = new Map<string, Photo>([
  ['STANDARD', 'standard'],
  ['SUPERIOR', 'superior'],
  ['DELUXE', 'deluxe'],
  ['FAMILY', 'family'],
  ['SUITE', 'suite'],
])

export function roomPhoto(type: string): Photo {
  return byType.get(type.trim().toUpperCase()) ?? 'room'
}

declare const __LOCAL_PHOTOS__: string[]

export function photoUrl(name: Photo, width: number) {
  if (typeof __LOCAL_PHOTOS__ !== 'undefined' && __LOCAL_PHOTOS__.includes(`${name}.webp`)) {
    return `/images/${name}.webp`
  }
  return `https://images.unsplash.com/photo-${photos[name]}?auto=format&fit=max&w=${width}&q=82`
}

export function backupPhoto(name: Photo) {
  return name === 'deluxe' ? 'room' : name
}
