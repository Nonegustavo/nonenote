/** The size a picture is kept at: its longest side at most `max`, never enlarged. */
export function fitSize(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** The file's extension for a picture's type. */
export function extensionOf(mime: string): string {
  const type = mime.split(';')[0].trim()
  const known: Record<string, string> = { 'image/webp': 'webp', 'image/png': 'png', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }
  return known[type] ?? (type.startsWith('audio/') ? 'webm' : 'jpg')
}

export interface Picture {
  blob: Blob
  width: number
  height: number
  mime: string
}

/**
 * A photo or picture made small enough to keep and send (longest side 1600 px, WebP, or JPEG where the
 * browser can't write WebP), turned upright as the camera meant it.
 */
export async function shrinkPicture(file: Blob, max = 1600, quality = 0.82): Promise<Picture> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const size = fitSize(bitmap.width, bitmap.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Este aparelho não conseguiu abrir a imagem.')
  context.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  let blob = await encode('image/webp')
  if (!blob || blob.type !== 'image/webp') blob = await encode('image/jpeg')
  if (!blob) throw new Error('Este aparelho não conseguiu guardar a imagem.')
  return { blob, ...size, mime: blob.type || 'image/jpeg' }
}
