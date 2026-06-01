import { PoseFrame } from './landmarks.js';
import { clamp01 } from './geometry.js';
import { elbowAngles } from './metrics.js';
import {
  DEFAULT_PUSHUP_VALIDATION,
  validatePushupPosture,
  ValidationConfig,
  ValidationResult,
} from './validation.js';

export interface RepCounterConfig {
  /** Elbow angle at/below which the rep is considered "down" (bottom). */
  downAngle: number;
  /** Elbow angle at/above which the rep is considered "up" (top). Must exceed `downAngle`. */
  upAngle: number;
  /**
   * Minimum duration of a single rep (top → bottom → top), in milliseconds.
   * Reps completed faster than this are recorded but flagged invalid — this is
   * what stops someone from shaking the camera or pumping tiny fast motions.
   */
  minRepDurationMs: number;
  /** Posture thresholds applied on every frame. */
  validation: ValidationConfig;
  /** If true, a rep is only counted toward the valid total when posture held throughout. */
  requireValidPosture: boolean;
}

export const DEFAULT_PUSHUP_CONFIG: RepCounterConfig = {
  downAngle: 90,
  upAngle: 160,
  minRepDurationMs: 600,
  validation: DEFAULT_PUSHUP_VALIDATION,
  requireValidPosture: true,
};

export type RepPhase = 'up' | 'down';

export interface RepEvent {
  /** 1-based index across *all* completed reps (valid or not). */
  index: number;
  /** Frame timestamp at which the rep completed. */
  timestamp: number;
  /** Rep duration (top → bottom → top) in milliseconds. */
  durationMs: number;
  /** Deepest (smallest) elbow angle reached during the rep — i.e. depth. */
  bottomElbowAngle: number;
  /** Whether the rep passed all timing and posture gates. */
  valid: boolean;
  /** Why the rep was rejected (empty when valid). */
  reasons: string[];
  /** Overall form quality for the rep, [0, 1]. */
  formScore: number;
}

export interface FrameResult {
  /** Current phase after processing this frame. */
  phase: RepPhase;
  /** Mean elbow angle for this frame (NaN if arms not visible). */
  elbowAngle: number;
  /** Posture validation for this frame. */
  posture: ValidationResult;
  /** The rep that completed on this frame, or null. */
  repCompleted: RepEvent | null;
  /** Running count of valid reps. */
  totalValidReps: number;
  /** Running count of all completed reps (valid or not). */
  totalReps: number;
}

/**
 * Stateful pushup rep counter.
 *
 * Feed it one {@link PoseFrame} per processed video frame via {@link update}.
 * It uses two-threshold hysteresis on elbow angle so jitter around a single
 * threshold can never double-count, and credits a rep only when posture and
 * timing gates pass.
 *
 * The class holds no reference to any camera, model, or platform API, which is
 * what makes it fully unit-testable and reusable on React Native, web, or Node.
 */
export class PushupRepCounter {
  private readonly config: RepCounterConfig;

  private phase: RepPhase = 'up';
  private totalReps = 0;
  private validReps = 0;

  // Per-rep accumulators, reset when a descent begins.
  private repStartTs: number | null = null;
  private minElbowThisRep = Infinity;
  private postureViolatedThisRep = false;

  constructor(config: Partial<RepCounterConfig> = {}) {
    const merged: RepCounterConfig = {
      ...DEFAULT_PUSHUP_CONFIG,
      ...config,
      validation: { ...DEFAULT_PUSHUP_VALIDATION, ...(config.validation ?? {}) },
    };
    if (merged.upAngle <= merged.downAngle) {
      throw new Error(
        `upAngle (${merged.upAngle}) must be greater than downAngle (${merged.downAngle}) for hysteresis to work`,
      );
    }
    this.config = merged;
  }

  /** Process a single frame and return the result for it. */
  update(frame: PoseFrame): FrameResult {
    const elbowAngle = elbowAngles(frame).mean;
    const posture = validatePushupPosture(frame, this.config.validation);

    let repCompleted: RepEvent | null = null;

    // Only drive the state machine when we have a usable elbow reading.
    if (Number.isFinite(elbowAngle)) {
      if (this.phase === 'up' && elbowAngle <= this.config.downAngle) {
        // Top -> bottom: a new rep begins.
        this.phase = 'down';
        this.repStartTs = frame.timestamp;
        this.minElbowThisRep = elbowAngle;
        this.postureViolatedThisRep = !posture.valid;
      } else if (this.phase === 'down') {
        // Track the deepest point and any posture lapse during the descent/hold.
        this.minElbowThisRep = Math.min(this.minElbowThisRep, elbowAngle);
        if (!posture.valid) this.postureViolatedThisRep = true;

        if (elbowAngle >= this.config.upAngle) {
          // Bottom -> top: the rep completes here.
          repCompleted = this.completeRep(frame.timestamp);
          this.phase = 'up';
        }
      }
    }

    return {
      phase: this.phase,
      elbowAngle,
      posture,
      repCompleted,
      totalValidReps: this.validReps,
      totalReps: this.totalReps,
    };
  }

  private completeRep(timestamp: number): RepEvent {
    const durationMs =
      this.repStartTs === null ? Infinity : timestamp - this.repStartTs;

    const reasons: string[] = [];
    const tooFast = durationMs < this.config.minRepDurationMs;
    if (tooFast) reasons.push('too_fast');
    if (this.config.requireValidPosture && this.postureViolatedThisRep) {
      reasons.push('posture_violation');
    }

    const valid = reasons.length === 0;
    const formScore = this.computeFormScore();

    this.totalReps += 1;
    if (valid) this.validReps += 1;

    const event: RepEvent = {
      index: this.totalReps,
      timestamp,
      durationMs,
      bottomElbowAngle: this.minElbowThisRep,
      valid,
      reasons,
      formScore,
    };

    // Reset per-rep accumulators.
    this.repStartTs = null;
    this.minElbowThisRep = Infinity;
    this.postureViolatedThisRep = false;
    return event;
  }

  /**
   * Form quality in [0, 1], combining depth and whether posture was clean.
   * Deeper reps (smaller bottom elbow angle relative to `downAngle`) score
   * higher; a posture violation halves the score.
   */
  private computeFormScore(): number {
    // Depth: reaching `downAngle` scores ~0.6, reaching a deep 60° or below scores 1.
    const deepTarget = 60;
    const depthRange = Math.max(1, this.config.downAngle - deepTarget);
    const depthScore = clamp01(
      0.6 + (0.4 * (this.config.downAngle - this.minElbowThisRep)) / depthRange,
    );
    const postureMultiplier = this.postureViolatedThisRep ? 0.5 : 1;
    return clamp01(depthScore * postureMultiplier);
  }

  /** Current phase. */
  getPhase(): RepPhase {
    return this.phase;
  }

  /** Number of reps that passed all gates. */
  getValidReps(): number {
    return this.validReps;
  }

  /** Number of completed reps, including invalid ones. */
  getTotalReps(): number {
    return this.totalReps;
  }

  /** Reset all state back to the starting position. */
  reset(): void {
    this.phase = 'up';
    this.totalReps = 0;
    this.validReps = 0;
    this.repStartTs = null;
    this.minElbowThisRep = Infinity;
    this.postureViolatedThisRep = false;
  }
}
