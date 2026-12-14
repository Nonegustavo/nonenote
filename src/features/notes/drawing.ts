import type { Stroke } from '../../db/types'

/** A drawing's own page, in its units: the screen scales it to fit. */
export const PAGE = { width: 1000, height: 1400 } as const

/** The pen's colors; the first is the ink of the page (it follows light or dark). */
export const PEN_COLORS = ['ink', '#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed'] as const
export const PEN_WIDTHS = [3, 6, 12, 24] as const

/** The color to paint a stroke with: 'ink' is the page's text color. */
export const strokeColor = (color: string): string => (color === 'ink' ? 'var(--ink)' : color)

/** An SVG path through the points, smoothed by curving from one midpoint to the next. */
export function strokePath(points: number[]): string {
  const n = points.length / 2
  if (n === 0) return ''
  const x = (i: number) => points[i * 2]
  const y = (i: number) => points[i * 2 + 1]
  // A tap is a dot: a line of no length, drawn round by the stroke's cap.
  if (n === 1) return `M${x(0)} ${y(0)}l0 0`
  if (n === 2) return `M${x(0)} ${y(0)}L${x(1)} ${y(1)}`
  let d = `M${x(0)} ${y(0)}`
  for (let i = 1; i < n - 1; i++) {
    const mx = Math.round((x(i) + x(i + 1)) / 2)
    const my = Math.round((y(i) + y(i + 1)) / 2)
    d += `Q${x(i)} ${y(i)} ${mx} ${my}`
  }
  return `${d}L${x(n - 1)} ${y(n - 1)}`
}

/** Adds a point to a stroke unless it is too close to the last one (keeps drawings small). */
export function addPoint(points: number[], x: number, y: number, minGap = 2): number[] {
  const px = Math.round(x)
  const py = Math.round(y)
  const n = points.length
  if (n >= 2 && Math.hypot(points[n - 2] - px, points[n - 1] - py) < minGap) return points
  return [...points, px, py]
}

/** Whether the eraser at (x, y), of this radius, touches the stroke. */
export function touches(stroke: Stroke, x: number, y: number, radius: number): boolean {
  const reach = radius + stroke.width / 2
  const p = stroke.points
  if (p.length === 2) return Math.hypot(p[0] - x, p[1] - y) <= reach
  for (let i = 0; i + 3 < p.length; i += 2) {
    if (distanceToSegment(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= reach) return true
  }
  return false
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}
