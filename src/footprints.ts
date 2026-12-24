import type { Pt } from "./layout";

export interface Print {
  x: number;
  y: number;
  /** Heading in degrees. */
  angle: number;
  /** 1 for the right foot, -1 for the left. */
  side: 1 | -1;
}

const STRIDE = 17; // distance between one print and the next
const STANCE = 4.4; // how far each foot sits off the line of travel

/** How much bigger than the drawn shapes the prints appear on the map. */
export const PRINT_SCALE = 1.45;

/**
 * Footprints along a route, alternating feet, each turned to face the way it
 * walks. `lane` shifts the whole walk sideways, so repeated trips down the
 * same corridor show as separate trails rather than one smudge.
 */
export function walk(points: Pt[], startSide: 1 | -1 = 1, lane = 0): Print[] {
  const prints: Print[] = [];
  let side = startSide;
  let carry = STRIDE / 2; // where along the next segment the next print falls
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length === 0) continue;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
    let d = carry;
    while (d <= length) {
      prints.push({
        x: x1 + ux * d - uy * (STANCE * side + lane),
        y: y1 + uy * d + ux * (STANCE * side + lane),
        angle,
        side,
      });
      side = side === 1 ? -1 : 1;
      d += STRIDE;
    }
    carry = d - length;
  }
  return prints;
}

/** One shoe print pointing along +x: the sole, then the heel. Mirrored for the left foot. */
export const SOLE = "M-1.5 -2.3 C1.5 -3.2 4.6 -2.6 5.6 -0.7 C6.2 0.6 5.3 2 3.3 2.2 C1 2.5 -0.5 2.1 -1.5 1.7 Z";
export const HEEL = "M-6.6 -1.8 C-5 -2.3 -3.6 -1.7 -3.6 0 C-3.6 1.6 -4.9 2.2 -6.6 1.7 C-7.4 1.1 -7.4 -1.3 -6.6 -1.8 Z";
