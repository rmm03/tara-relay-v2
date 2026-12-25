import { AppError } from '@/application/errors'

const MAX_SIDE = 1600
const MAX_INPUT_BYTES = 30_000_000

/**
 * Redraws a picked image as a smaller JPEG. Only pixels survive, so the
 * location, time and camera details that phones store in photos are dropped.
 */
export async function preparePhoto(file: Blob): Promise<Blob> {
  if (file.size > MAX_INPUT_BYTES) throw new AppError('INVALID_PHOTO')
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    throw new AppError('INVALID_PHOTO')
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(image.width * scale)), height: Math.max(1, Math.round(image.height * scale)) })
  const context = canvas.getContext('2d')
  if (!context) throw new AppError('UNKNOWN')
  // JPEG has no transparency; without this, clear areas turn black.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const result = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!result) throw new AppError('INVALID_PHOTO')
  return result
}
