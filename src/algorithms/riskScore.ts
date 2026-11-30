import type { RiskLevel, ZoneHazard } from '@/types';
import { scoreToRiskLevel } from '@/config/riskLevels';

/**
 * Computes composite hazard risk score (0-100) from individual zone hazards.
 * Uses 70% peak hazard weight + 30% mean of secondary hazards (multi-hazard compounding).
 */
export function computeCompositeRiskScore(hazards: ZoneHazard[]): {
  score: number;
  level: RiskLevel;
} {
  if (!hazards.length) return { score: 0, level: 'low' };
  const sorted = [...hazards].sort((a, b) => b.score - a.score);
  const maxScore = sorted[0].score;
  const restMean =
    sorted.length > 1
      ? sorted.slice(1).reduce((acc, h) => acc + h.score, 0) / (sorted.length - 1)
      : maxScore;
  const score = Math.min(100, Math.round(maxScore * 0.72 + restMean * 0.28));
  return { score, level: scoreToRiskLevel(score) };
}
