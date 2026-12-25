import type { Page } from '@playwright/test'

/** A real JPEG with an Exif block holding a fake position, as phones write them. */
export async function photoWithLocation(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 2400, height: 1200 })
    const context = canvas.getContext('2d')!
    context.fillStyle = '#c2410c'
    context.fillRect(0, 0, 2400, 1200)
    return canvas.toDataURL('image/jpeg').split(',')[1]!
  })
  const jpeg = Buffer.from(base64, 'base64')
  const exif = Buffer.from('Exif\0\0GPSLatitude 16.4023 GPSLongitude 120.5960')
  const header = Buffer.from([0xff, 0xe1, 0, exif.length + 2])
  return { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([jpeg.subarray(0, 2), header, exif, jpeg.subarray(2)]) }
}
