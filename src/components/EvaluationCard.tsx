import { useMemo } from 'react';
import { runEvaluation } from '@/lib/evaluation';

export function EvaluationCard() {
  const r = useMemo(runEvaluation, []);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return <section className="eval-card" aria-label="Agent evaluation against seeded ground truth">
    <div className="eyebrow">EVALUATION · SEEDED GROUND TRUTH</div>
    <div className="eval-grid">
      <div><strong>{r.rankingAgreement.toFixed(2)}</strong><span>Ranking agreement (Spearman, {r.zonesN} zones)</span></div>
      <div><strong>{pct(r.top3)}</strong><span>Top-3 zones matched</span></div>
      <div><strong>{pct(r.damageAccuracy)}</strong><span>Damage accuracy ({r.damageN} buildings, baseline)</span></div>
    </div>
    <small>Measured by <code>runEvaluation()</code> against a seeded expert ranking and damage labels.</small>
  </section>;
}
