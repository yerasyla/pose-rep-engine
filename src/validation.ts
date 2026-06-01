import { PoseFrame } from './landmarks.js';
import {
  bodyLineStraightness,
  meanVisibility,
  torsoAngleToHorizontal,
} from './metrics.js';

/** Thresholds controlling what counts as a valid pushup posture. */
export interface ValidationConfig {
  /** Minimum mean landmark visibility required to trust the reading, [0, 1]. */
  minConfidence: number;
  /** Maximum torso angle from horizontal, in degrees (rejects upright "cheat" motion). */
  maxTorsoAngle: number;
  /** Minimum body-line angle at the hips, in degrees (rejects sagging/piking). */
  minBodyStraightness: number;
}

export const DEFAULT_PUSHUP_VALIDATION: ValidationConfig = {
  minConfidence: 0.5,
  maxTorsoAngle: 35,
  minBodyStraightness: 150,
};

export interface ValidationResult {
  /** True if every gate passed. */
  valid: boolean;
  /** Human-readable reasons for each failed gate (empty when valid). */
  reasons: string[];
  /** Mean landmark visibility for this frame, [0, 1]. */
  confidence: number;
}

/**
 * Validate that a frame shows a plausible pushup posture.
 *
 * This is the core of the engine's cheat resistance: a rep is only credited if
 * the body stays in a real pushup position throughout. Each gate targets a
 * specific way of faking reps:
 *
 *  - **confidence** — reject frames where the model can't actually see the body.
 *  - **torso horizontal** — reject doing the elbow motion while standing.
 *  - **body straightness** — reject sagging hips / partial range of motion.
 *
 * Rep *timing* is enforced separately in the rep counter (see `minRepDurationMs`).
 */
export function validatePushupPosture(
  frame: PoseFrame,
  config: ValidationConfig = DEFAULT_PUSHUP_VALIDATION,
): ValidationResult {
  const reasons: string[] = [];

  const confidence = meanVisibility(frame);
  if (!(confidence >= config.minConfidence)) {
    reasons.push('low_confidence');
  }

  const torso = torsoAngleToHorizontal(frame);
  if (!(torso <= config.maxTorsoAngle)) {
    reasons.push('torso_not_horizontal');
  }

  const straightness = bodyLineStraightness(frame);
  if (!(straightness >= config.minBodyStraightness)) {
    reasons.push('body_not_straight');
  }

  return { valid: reasons.length === 0, reasons, confidence };
}
