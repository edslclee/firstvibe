/**
 * Coordinate normalization utilities for template field positioning
 * Converts between absolute pixel coordinates and normalized (0-1) coordinates
 */

export interface AbsoluteCoordinates {
  x: number
  y: number
  width: number
  height: number
}

export interface NormalizedCoordinates {
  x: number // 0-1
  y: number // 0-1
  width: number // 0-1
  height: number // 0-1
}

export interface PageDimensions {
  width: number
  height: number
}

/**
 * Normalizes absolute pixel coordinates to 0-1 range
 */
export function normalizeCoordinates(
  absolute: AbsoluteCoordinates,
  pageDimensions: PageDimensions
): NormalizedCoordinates {
  return {
    x: absolute.x / pageDimensions.width,
    y: absolute.y / pageDimensions.height,
    width: absolute.width / pageDimensions.width,
    height: absolute.height / pageDimensions.height,
  }
}

/**
 * Converts normalized coordinates (0-1) to absolute pixel coordinates
 */
export function denormalizeCoordinates(
  normalized: NormalizedCoordinates,
  pageDimensions: PageDimensions
): AbsoluteCoordinates {
  return {
    x: Math.round(normalized.x * pageDimensions.width),
    y: Math.round(normalized.y * pageDimensions.height),
    width: Math.round(normalized.width * pageDimensions.width),
    height: Math.round(normalized.height * pageDimensions.height),
  }
}

/**
 * Validates that normalized coordinates are within valid range
 */
export function validateNormalizedCoordinates(coords: NormalizedCoordinates): boolean {
  const { x, y, width, height } = coords

  return (
    x >= 0 && x <= 1 &&
    y >= 0 && y <= 1 &&
    width > 0 && width <= 1 &&
    height > 0 && height <= 1 &&
    x + width <= 1 &&
    y + height <= 1
  )
}

/**
 * Calculates the scale factor between two page dimensions
 */
export function calculateScaleFactor(
  sourceDimensions: PageDimensions,
  targetDimensions: PageDimensions
): { scaleX: number; scaleY: number } {
  return {
    scaleX: targetDimensions.width / sourceDimensions.width,
    scaleY: targetDimensions.height / sourceDimensions.height,
  }
}

/**
 * Applies scale and offset to normalized coordinates
 * Used when template alignment needs adjustment
 */
export function adjustNormalizedCoordinates(
  coords: NormalizedCoordinates,
  scale: { x: number; y: number },
  offset: { x: number; y: number }
): NormalizedCoordinates {
  return {
    x: coords.x * scale.x + offset.x,
    y: coords.y * scale.y + offset.y,
    width: coords.width * scale.x,
    height: coords.height * scale.y,
  }
}

/**
 * Checks if two normalized coordinate regions overlap
 */
export function checkOverlap(
  coords1: NormalizedCoordinates,
  coords2: NormalizedCoordinates
): boolean {
  const left1 = coords1.x
  const right1 = coords1.x + coords1.width
  const top1 = coords1.y
  const bottom1 = coords1.y + coords1.height

  const left2 = coords2.x
  const right2 = coords2.x + coords2.width
  const top2 = coords2.y
  const bottom2 = coords2.y + coords2.height

  return !(right1 <= left2 || right2 <= left1 || bottom1 <= top2 || bottom2 <= top1)
}

/**
 * Calculates the intersection area between two normalized coordinate regions
 */
export function calculateIntersection(
  coords1: NormalizedCoordinates,
  coords2: NormalizedCoordinates
): number {
  const left = Math.max(coords1.x, coords2.x)
  const right = Math.min(coords1.x + coords1.width, coords2.x + coords2.width)
  const top = Math.max(coords1.y, coords2.y)
  const bottom = Math.min(coords1.y + coords1.height, coords2.y + coords2.height)

  if (left < right && top < bottom) {
    return (right - left) * (bottom - top)
  }

  return 0
}