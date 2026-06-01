/** Framework-agnostic 2D geometry helpers. All angles are in degrees. */

export interface Point {
  x: number;
  y: number;
}

/** Euclidean distance between two points. */
export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Midpoint of two points. */
export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Interior angle at vertex `b` formed by the points a–b–c, in degrees [0, 180].
 *
 * Returns `NaN` if either arm has zero length (degenerate input).
 */
export function angleAt(a: Point, b: Point, c: Point): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;

  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return NaN;

  let cos = (v1x * v2x + v1y * v2y) / (m1 * m2);
  // Guard against floating-point drift outside acos's domain.
  cos = Math.min(1, Math.max(-1, cos));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Acute angle of segment a→b relative to the horizontal axis, in degrees
 * [0, 90]. 0° means perfectly horizontal, 90° means vertical. Direction-agnostic.
 */
export function angleToHorizontal(a: Point, b: Point): number {
  const angle = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
  return angle > 90 ? 180 - angle : angle;
}

/** Clamp a number to the [0, 1] range. */
export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
