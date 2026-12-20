// Applies a ScenePose to the cut-paper harbour. Only transforms, opacity and the sail's `d` change.
import { ART, LAYERS } from './sceneArt';
import { sailPath, springStep, type ScenePose } from './pose';

const q = <T extends Element>(root: ParentNode, part: string) => root.querySelector(`[data-part="${part}"]`) as T;
const n = (v: number) => v.toFixed(2);

export class SceneView {
  private readonly boat: SVGGElement;
  private readonly sail: SVGPathElement;
  private readonly crease: SVGPathElement;
  private readonly pennant: SVGPathElement;
  private readonly bell: SVGGElement;
  private readonly streakGroup: SVGGElement;
  private readonly front: SVGSVGElement;
  private readonly streaks: { el: SVGLineElement; x: number; off: number }[];
  private belly = 0;
  private bellyV = 0;
  private clock = 0;
  private lastSail = '';
  private lastBoat = '';

  constructor(root: HTMLElement) {
    // Constant markup from sceneArt.ts; no data is ever written into it.
    root.insertAdjacentHTML('afterbegin', LAYERS.back + LAYERS.buoy + LAYERS.mid + LAYERS.boat + LAYERS.front + LAYERS.streaks);
    this.boat = q(root, 'boat');
    this.sail = q(root, 'sail');
    this.crease = q(root, 'crease');
    this.pennant = q(root, 'pennant');
    this.bell = q(root, 'bell');
    this.streakGroup = q(root, 'streaks');
    this.front = root.querySelector('.scene-front') as SVGSVGElement;
    this.streaks = [...this.streakGroup.querySelectorAll('line')].map((el) => ({ el: el as SVGLineElement, x: Number(el.getAttribute('x1')), off: 0 }));
  }

  /** dtS 0 (a still frame) snaps the sail to the wind instead of springing. */
  update(pose: ScenePose, dtS: number, reduced: boolean, lit: boolean): void {
    this.clock += dtS;
    // Quiet breathing sits low on the wind scale, so the drawing answers on a square root: the sail reads on video.
    const target = Math.sqrt(pose.belly);
    if (dtS <= 0) { this.belly = target; this.bellyV = 0; } else [this.belly, this.bellyV] = springStep(this.belly, this.bellyV, target, dtS);
    const b = Math.min(1.05, Math.max(0, this.belly));
    const d = sailPath(b);
    if (d !== this.lastSail) { this.sail.setAttribute('d', d); this.lastSail = d; }
    this.crease.setAttribute('opacity', n(1 - Math.min(1, b)));

    const moving = !reduced && dtS > 0;
    const bob = moving ? Math.sin(this.clock * 1.7) * 2.2 * (0.4 + 0.6 * pose.chop) : 0;
    const roll = moving ? Math.sin(this.clock * 1.3 + 0.6) * 1.2 : 0;
    const t = `translate(${n(pose.boatX * ART.W)} ${n(ART.boatY + bob)}) rotate(${n(pose.heelDeg + roll)})`;
    if (t !== this.lastBoat) { this.boat.setAttribute('transform', t); this.lastBoat = t; }

    const flutter = moving ? Math.sin(this.clock * 9) * 4 * pose.belly : 0;
    this.pennant.setAttribute('transform', `rotate(${n(pose.pennantDeg + flutter)})`);
    this.bell.setAttribute('transform', `rotate(${n(reduced ? 0 : pose.bellDeg)} 0 -58)`);
    this.front.style.transform = moving ? `translateY(${n(Math.sin(this.clock * 1.1) * 2.5 * pose.chop)}px)` : '';

    this.streakGroup.classList.toggle('is-frozen', lit);
    const speed = moving ? pose.streakSpeed * ART.W * 0.35 : 0;
    this.streaks.forEach((s, i) => {
      const on = i < pose.streaks;
      s.el.style.opacity = on ? n(0.45 + 0.5 * Math.sqrt(pose.belly)) : '0';
      if (!on) return;
      s.off = (s.off + speed * dtS * (0.7 + (i % 5) * 0.12)) % 1300;
      const x = ((s.x + s.off) % 1300) - 60;
      s.el.setAttribute('transform', `translate(${n(x - s.x)} 0)`);
    });
  }
}
