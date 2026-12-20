import { describe, expect, it } from 'vitest';
import { sailArea, sailPath, SCENE, scenePose, springStep } from '../../src/renderer/scene/pose';

describe('scene pose', () => {
  it('no wind: slack sail, hanging pennant, no streaks, boat at the dock', () => {
    const p = scenePose(null, 0, false);
    expect(p).toMatchObject({ belly: 0, heelDeg: 0, streaks: 0, streakSpeed: 0, boatX: SCENE.dockX, bellDeg: 0 });
    expect(p.pennantDeg).toBe(SCENE.pennantRestDeg);
  });
  it('full wind fills the sail, heels the boat and flies the pennant', () => {
    const p = scenePose(8, 1.2, false);
    expect(p.belly).toBe(1);
    expect(p.heelDeg).toBe(SCENE.heelMaxDeg);
    expect(p.pennantDeg).toBe(SCENE.pennantMaxDeg);
    expect(p.streaks).toBe(SCENE.streaksMax);
  });
  it('the lit lamp freezes the streaks but leaves the sail to the wind', () => {
    const p = scenePose(8, 0.6, true);
    expect(p.streakSpeed).toBe(0);
    expect(p.belly).toBeCloseTo(0.5, 6);
  });
  it('the boat leaves after Sail fills, on scene time only', () => {
    expect(scenePose(5.9, 1.2, false).boatX).toBe(SCENE.dockX);
    expect(scenePose(20, 0, false).boatX).toBeCloseTo(SCENE.endX, 6);
    expect(scenePose(13, 0, false).boatX).toBe(scenePose(13, 1.2, false).boatX);
  });
  it('the bell swings from 12.0 s and dies away', () => {
    expect(scenePose(11.9, 0, false).bellDeg).toBe(0);
    expect(Math.abs(scenePose(12.15, 0, false).bellDeg)).toBeGreaterThan(5);
    expect(Math.abs(scenePose(17, 0, false).bellDeg)).toBeLessThan(0.5);
  });
  it('the water settles over 17–20 s', () => {
    expect(scenePose(16, 0, false).chop).toBe(1);
    expect(scenePose(20, 0, false).chop).toBe(0);
  });
  it('a full sail has more than twice the area of a slack one', () => {
    expect(sailArea(1)).toBeGreaterThan(2 * sailArea(0));
    expect(sailArea(0.5)).toBeGreaterThan(sailArea(0.25));
    expect(sailPath(0)).not.toBe(sailPath(1));
  });
  it('the spring reaches its target without running away', () => {
    let x = 0, v = 0;
    for (let i = 0; i < 60; i++) [x, v] = springStep(x, v, 1, 1 / 30);
    expect(x).toBeGreaterThan(0.95);
    expect(x).toBeLessThan(1.1);
  });
});
