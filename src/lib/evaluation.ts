import { detections, zones } from '@/data/seed';
import { scoreZones } from '@/lib/algorithms';

export function spearman(a: string[], b: string[]): number {
  const n = a.length; if (n < 2) return 1;
  const rb = new Map(b.map((id, i) => [id, i]));
  const d2 = a.reduce((s, id, i) => s + (i - (rb.get(id) ?? i)) ** 2, 0);
  return 1 - (6 * d2) / (n * (n * n - 1));
}
export const topKAgreement = (a: string[], b: string[], k = 3) => a.slice(0, k).filter((id) => b.slice(0, k).includes(id)).length / k;
export function accuracy<T>(pred: Record<string, T>, truth: Record<string, T>): number {
  const ids = Object.keys(truth); return ids.length ? ids.filter((id) => pred[id] === truth[id]).length / ids.length : 0;
}
type Damage = 'none' | 'minor' | 'major' | 'destroyed';
/** Rule-based baseline: larger footprint implies heavier damage. Live agent labels can be scored with accuracy(). */
export const baselineDamage = (w: number, h: number): Damage => { const a = w * h; return a < 1400 ? 'none' : a < 2200 ? 'minor' : a < 3200 ? 'major' : 'destroyed'; };

export function runEvaluation() {
  const predicted = scoreZones(zones, detections).sort((a, b) => b.score - a.score).map((s) => s.zone.id);
  // Seeded expert ranking: the seeded priority order with two commander adjustments.
  const truth = [...zones].sort((a, b) => a.rank - b.rank).map((z) => z.id);
  [[3, 4], [8, 9]].forEach(([i, j]) => { if (truth[j]) [truth[i], truth[j]] = [truth[j], truth[i]]; });
  const set = detections.filter((d) => d.class === 'building' && d.damage).slice(0, 20);
  const dTruth: Record<string, Damage> = {}, dPred: Record<string, Damage> = {};
  set.forEach((d) => { dTruth[d.id] = d.damage as Damage; dPred[d.id] = baselineDamage(d.bbox.w, d.bbox.h); });
  return { rankingAgreement: spearman(predicted, truth), top3: topKAgreement(predicted, truth), damageAccuracy: accuracy(dPred, dTruth), damageN: set.length, zonesN: truth.length };
}
