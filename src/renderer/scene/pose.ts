// What the scene looks like for a scene time and a wind. Pure; the view only applies it.
import { TAKE } from '../take/take';

export const SCENE = {
  windFull: 1.2, departS: 6, dockX: 0.2, endX: 0.74, heelMaxDeg: 6, pennantRestDeg: 80, pennantMaxDeg: 5,
  streaksMax: 9, streakSpeedMax: 0.5, bellS: 12, bellPeriodS: 0.7, bellDecayS: 1.2, bellMaxDeg: 16, settleFromS: 17, settleToS: 20,
} as const;

export interface ScenePose { belly: number; heelDeg: number; pennantDeg: number; streaks: number; streakSpeed: number; boatX: number; bellDeg: number; chop: number }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

export function scenePose(sceneS: number | null, wind: number, lit: boolean): ScenePose {
  const w = clamp01(wind / SCENE.windFull);
  const s = sceneS ?? 0;
  const t = s - SCENE.bellS;
  return {
    belly: w,
    heelDeg: SCENE.heelMaxDeg * w,
    pennantDeg: SCENE.pennantRestDeg + (SCENE.pennantMaxDeg - SCENE.pennantRestDeg) * w,
    streaks: Math.round(SCENE.streaksMax * w),
    streakSpeed: lit ? 0 : SCENE.streakSpeedMax * w,
    boatX: sceneS === null ? SCENE.dockX : SCENE.dockX + (SCENE.endX - SCENE.dockX) * smooth((s - SCENE.departS) / (TAKE.durationS - SCENE.departS)),
    bellDeg: sceneS !== null && t >= 0 ? SCENE.bellMaxDeg * Math.sin((2 * Math.PI * t) / SCENE.bellPeriodS) * Math.exp(-t / SCENE.bellDecayS) : 0,
    chop: 1 - smooth((s - SCENE.settleFromS) / (SCENE.settleToS - SCENE.settleFromS)),
  };
}

export const SPRING = { stiffness: 180, damping: 22 } as const;

export function springStep(x: number, v: number, target: number, dtS: number): [number, number] {
  const h = Math.min(Math.max(dtS, 0), 1 / 30);
  const v2 = v + (SPRING.stiffness * (target - x) - SPRING.damping * v) * h;
  return [x + v2 * h, v2];
}

/** Sail in boat space: mast foot at (0,0), mast up the negative y axis. */
export const SAIL = { mastH: 120, foot: 70 } as const;

function sailGeometry(belly: number) {
  const b = clamp01(belly);
  return { clew: [SAIL.foot * (0.35 + 0.65 * b), 0] as const, ctrl: [SAIL.foot * (0.15 + 1.05 * b), -SAIL.mastH * 0.45] as const };
}

export function sailPath(belly: number): string {
  const { clew, ctrl } = sailGeometry(belly);
  return `M0,0 L0,${-SAIL.mastH} Q${ctrl[0].toFixed(2)},${ctrl[1].toFixed(2)} ${clew[0].toFixed(2)},${clew[1]} Z`;
}

export function sailArea(belly: number): number {
  const { clew, ctrl } = sailGeometry(belly);
  const pts: [number, number][] = [[0, 0], [0, -SAIL.mastH]];
  for (let i = 1; i <= 32; i++) {
    const t = i / 32, u = 1 - t;
    pts.push([2 * u * t * ctrl[0] + t * t * clew[0], u * u * -SAIL.mastH + 2 * u * t * ctrl[1] + t * t * clew[1]]);
  }
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}
