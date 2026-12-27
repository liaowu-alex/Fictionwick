export const imageTypes = 'image/jpeg,image/png,image/webp'
export type Picture = { photo: string }
export type PhotoTarget = 'avatar' | 'cover'

// Only accept our own raster representation when restoring browser storage.
export function isPicture(value: unknown): value is Picture {
  return !!value && typeof value === 'object' && 'photo' in value &&
    typeof value.photo === 'string' && value.photo.length < 1_800_000 &&
    /^data:image\/jpeg;base64,\/9j\/[a-z0-9+/]+=*$/i.test(value.photo)
}

export async function localPicture(file: File, target: PhotoTarget): Promise<Picture> {
  if (!imageTypes.split(',').includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error('file')
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const magic = String.fromCharCode(...header)
  const valid = file.type === 'image/jpeg' ? magic.startsWith('\xff\xd8\xff')
    : file.type === 'image/png' ? magic.startsWith('\x89PNG\r\n\x1a\n')
    : magic.startsWith('RIFF') && magic.endsWith('WEBP')
  if (!valid) throw new Error('file')

  // Crop and re-encode locally, dropping metadata and never storing the original.
  const bitmap = await createImageBitmap(file)
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 24_000_000) throw new Error('size')
    const canvas = document.createElement('canvas')
    canvas.width = target === 'avatar' ? 256 : 1440
    canvas.height = target === 'avatar' ? 256 : 420
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height)
    const w = bitmap.width * scale
    const h = bitmap.height * scale
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
    const picture = { photo: canvas.toDataURL('image/jpeg', .88) }
    if (!isPicture(picture)) throw new Error('image')
    return picture
  } finally {
    bitmap.close()
  }
}
