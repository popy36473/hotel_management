// Optional offline assets for a classroom demo. Keep existing files untouched.
import { access, writeFile, readFile } from 'node:fs/promises'

const photos = JSON.parse(await readFile(new URL('../src/assets/photos.json', import.meta.url), 'utf8'))
const pending = Object.entries(photos)

async function download([name, id]) {
  const target = new URL(`../public/images/${name}.webp`, import.meta.url)
  if (await access(target).then(() => true, () => false)) return
  const width = ['resort', 'pool', 'exterior'].includes(name) ? 2400 : 1600
  const response = await fetch(`https://images.unsplash.com/photo-${id}?fit=max&w=${width}&q=83&fm=webp`, {
    signal: AbortSignal.timeout(25000),
  })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/webp')) {
    throw new Error(`HTTP ${response.status}`)
  }
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.toString('ascii', 8, 12) !== 'WEBP') throw new Error('Invalid WebP')
  await writeFile(target, bytes, { flag: 'wx' })
  console.log(`${name}.webp (${Math.round(bytes.length / 1024)} KB)`)
}

async function worker() {
  while (pending.length) {
    const item = pending.shift()
    try {
      await download(item)
    } catch (error) {
      process.exitCode = 1
      console.warn(item[0], error.cause?.code ?? error.message)
    }
  }
}

await Promise.all([worker(), worker(), worker()])
