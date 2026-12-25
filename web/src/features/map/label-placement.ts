export type LabelSide = 'left' | 'right' | 'above' | 'below'
export interface Size { width: number; height: number }
interface Box { left: number; top: number; right: number; bottom: number }
interface Car { id: string; name: string; isMine: boolean; x: number; y: number }

const CAR_HALF = 28
const LABEL_HEIGHT = 48
/** The floating trip panel, and the wider controls, appear above this width. */
export const isWide = (size: Size) => size.width > 800

/** Slightly generous, since the real width depends on the font. Long names are cut at 96px. */
const labelWidth = (name: string) => Math.min(118, Math.max(84, 22 + name.length * 9))

function labelBox({ x, y, name }: Car, side: LabelSide): Box {
  const width = labelWidth(name)
  const left = side === 'left' ? x - CAR_HALF - 6 - width : side === 'right' ? x + CAR_HALF + 2 : x - width / 2
  const top = side === 'above' ? y - CAR_HALF - LABEL_HEIGHT : side === 'below' ? y + CAR_HALF : y - LABEL_HEIGHT / 2
  return { left, top, right: left + width, bottom: top + LABEL_HEIGHT }
}

/** Where MapView floats its own controls over the map. */
function controls({ width, height }: Size): Box[] {
  if (width > 800) {
    return [
      { left: 0, top: 0, right: 400, bottom: height },
      { left: width - 120, top: 0, right: width, bottom: 75 },
      { left: width - 260, top: height - 75, right: width, bottom: height },
      { left: width - 75, top: height - 180, right: width, bottom: height },
    ]
  }
  return [
    { left: 0, top: 0, right: 100, bottom: 38 },
    { left: width - 105, top: 0, right: width, bottom: 60 },
    { left: 0, top: height - 88, right: 66, bottom: height },
    { left: width - 66, top: height - 88, right: width, bottom: height },
    // The trip sheet's rounded top overlaps the map.
    { left: 0, top: height - 22, right: width, bottom: height },
  ]
}

const hits = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * Picks a side for each label so it stays on screen and off other cars, labels and controls.
 * With no free side it takes the least crowded; tapping a car or the convoy list still works.
 */
export function placeLabels(cars: Car[], size: Size): Record<string, LabelSide> {
  const taken = [...controls(size)]
  const sides: Record<string, LabelSide> = {}
  for (const car of [...cars].sort((a, b) => Number(b.isMine) - Number(a.isMine))) {
    const order: LabelSide[] = car.isMine ? ['left', 'right', 'above', 'below'] : ['right', 'left', 'above', 'below']
    const others = cars.filter((c) => c.id !== car.id).map(({ x, y }) => ({ left: x - CAR_HALF, top: y - CAR_HALF, right: x + CAR_HALF, bottom: y + CAR_HALF }))
    let best = { side: order[0]!, problems: Infinity }
    for (const side of order) {
      const box = labelBox(car, side)
      const outside = box.left < 0 || box.top < 0 || box.right > size.width || box.bottom > size.height
      const problems = [...taken, ...others].filter((b) => hits(box, b)).length + (outside ? 2 : 0)
      if (problems < best.problems) best = { side, problems }
    }
    sides[car.id] = best.side
    taken.push(labelBox(car, best.side))
  }
  return sides
}
