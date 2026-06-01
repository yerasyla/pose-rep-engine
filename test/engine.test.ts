import { describe, it, expect } from 'vitest';

import {
  angleAt,
  angleToHorizontal,
  distance,
  midpoint,
  clamp01,
} from '../src/geometry';
import {
  Landmark,
  PoseFrame,
  PoseLandmark,
  POSE_LANDMARK_COUNT,
} from '../src/landmarks';
import {
  bodyLineStraightness,
  elbowAngles,
  torsoAngleToHorizontal,
} from '../src/metrics';
import { validatePushupPosture } from '../src/validation';
import { PushupRepCounter } from '../src/repCounter';

// ---------------------------------------------------------------------------
// Synthetic frame factory
// ---------------------------------------------------------------------------

interface FrameOptions {
  elbowAngle: number;
  timestamp: number;
  torsoHorizontal?: boolean;
  straight?: boolean;
  visible?: boolean;
}

/**
 * Build a synthetic pose frame whose computed elbow angle, torso angle and
 * body-line straightness match the requested options exactly. Left/right
 * landmarks are placed identically so means and midpoints are well defined.
 */
function makeFrame(opts: FrameOptions): PoseFrame {
  const {
    elbowAngle,
    timestamp,
    torsoHorizontal = true,
    straight = true,
    visible = true,
  } = opts;
  const vis = visible ? 1 : 0.1;

  const landmarks: Landmark[] = Array.from(
    { length: POSE_LANDMARK_COUNT },
    () => ({ x: 0.5, y: 0.5, visibility: vis }),
  );

  const elbow = { x: 0.5, y: 0.5 };
  const r = 0.1;
  const aRad = (90 * Math.PI) / 180;
  const bRad = ((90 - elbowAngle) * Math.PI) / 180;
  const shoulder = {
    x: elbow.x + r * Math.cos(aRad),
    y: elbow.y + r * Math.sin(aRad),
  };
  const wrist = {
    x: elbow.x + r * Math.cos(bRad),
    y: elbow.y + r * Math.sin(bRad),
  };

  const hip = torsoHorizontal
    ? { x: shoulder.x + 0.3, y: shoulder.y }
    : { x: shoulder.x, y: shoulder.y + 0.3 };

  const dx = hip.x - shoulder.x;
  const dy = hip.y - shoulder.y;
  const ankle = straight
    ? { x: hip.x + dx, y: hip.y + dy } // collinear -> ~180 deg
    : { x: hip.x - dy, y: hip.y + dx }; // perpendicular bend -> ~90 deg

  const set = (i: PoseLandmark, p: { x: number; y: number }) => {
    landmarks[i] = { ...p, visibility: vis };
  };
  set(PoseLandmark.LeftShoulder, shoulder);
  set(PoseLandmark.RightShoulder, shoulder);
  set(PoseLandmark.LeftElbow, elbow);
  set(PoseLandmark.RightElbow, elbow);
  set(PoseLandmark.LeftWrist, wrist);
  set(PoseLandmark.RightWrist, wrist);
  set(PoseLandmark.LeftHip, hip);
  set(PoseLandmark.RightHip, hip);
  set(PoseLandmark.LeftAnkle, ankle);
  set(PoseLandmark.RightAnkle, ankle);

  return { landmarks, timestamp };
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

describe('geometry', () => {
  it('measures a right angle', () => {
    expect(angleAt({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(
      90,
      5,
    );
  });

  it('measures a straight angle', () => {
    expect(
      angleAt({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
    ).toBeCloseTo(180, 5);
  });

  it('returns NaN for a degenerate angle', () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeNaN();
  });

  it('measures angle to horizontal', () => {
    expect(angleToHorizontal({ x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(0, 5);
    expect(angleToHorizontal({ x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90, 5);
    expect(angleToHorizontal({ x: 0, y: 0 }, { x: 1, y: 1 })).toBeCloseTo(45, 5);
  });

  it('computes distance, midpoint and clamp01', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(midpoint({ x: 0, y: 0 }, { x: 2, y: 4 })).toEqual({ x: 1, y: 2 });
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(0.5)).toBe(0.5);
    expect(clamp01(2)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

describe('metrics', () => {
  it('recovers the requested elbow angle', () => {
    expect(elbowAngles(makeFrame({ elbowAngle: 90, timestamp: 0 })).mean).toBeCloseTo(90, 4);
    expect(elbowAngles(makeFrame({ elbowAngle: 165, timestamp: 0 })).mean).toBeCloseTo(165, 4);
  });

  it('detects torso orientation', () => {
    expect(
      torsoAngleToHorizontal(makeFrame({ elbowAngle: 160, timestamp: 0, torsoHorizontal: true })),
    ).toBeCloseTo(0, 4);
    expect(
      torsoAngleToHorizontal(makeFrame({ elbowAngle: 160, timestamp: 0, torsoHorizontal: false })),
    ).toBeCloseTo(90, 4);
  });

  it('detects a straight body line', () => {
    expect(
      bodyLineStraightness(makeFrame({ elbowAngle: 160, timestamp: 0, straight: true })),
    ).toBeCloseTo(180, 4);
    expect(
      bodyLineStraightness(makeFrame({ elbowAngle: 160, timestamp: 0, straight: false })),
    ).toBeLessThan(150);
  });
});

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

describe('validation', () => {
  it('accepts a clean pushup posture', () => {
    const result = validatePushupPosture(makeFrame({ elbowAngle: 160, timestamp: 0 }));
    expect(result.valid).toBe(true);
    expect(result.reasons).toEqual([]);
  });

  it('rejects an upright (non-horizontal) torso', () => {
    const result = validatePushupPosture(
      makeFrame({ elbowAngle: 160, timestamp: 0, torsoHorizontal: false }),
    );
    expect(result.valid).toBe(false);
    expect(result.reasons).toContain('torso_not_horizontal');
  });

  it('rejects a sagging/piking body line', () => {
    const result = validatePushupPosture(
      makeFrame({ elbowAngle: 160, timestamp: 0, straight: false }),
    );
    expect(result.valid).toBe(false);
    expect(result.reasons).toContain('body_not_straight');
  });

  it('rejects low-confidence frames', () => {
    const result = validatePushupPosture(
      makeFrame({ elbowAngle: 160, timestamp: 0, visible: false }),
    );
    expect(result.valid).toBe(false);
    expect(result.reasons).toContain('low_confidence');
  });
});

// ---------------------------------------------------------------------------
// Rep counter
// ---------------------------------------------------------------------------

describe('PushupRepCounter', () => {
  it('throws if hysteresis thresholds are inverted', () => {
    expect(() => new PushupRepCounter({ downAngle: 160, upAngle: 90 })).toThrow();
  });

  it('counts one clean rep', () => {
    const c = new PushupRepCounter();
    c.update(makeFrame({ elbowAngle: 170, timestamp: 0 }));
    c.update(makeFrame({ elbowAngle: 80, timestamp: 400 }));
    const last = c.update(makeFrame({ elbowAngle: 170, timestamp: 1100 }));

    expect(last.repCompleted).not.toBeNull();
    expect(last.repCompleted!.valid).toBe(true);
    expect(c.getValidReps()).toBe(1);
    expect(c.getTotalReps()).toBe(1);
  });

  it('counts two consecutive reps', () => {
    const c = new PushupRepCounter();
    const seq = [
      { elbowAngle: 80, timestamp: 0 },
      { elbowAngle: 170, timestamp: 800 },
      { elbowAngle: 80, timestamp: 1600 },
      { elbowAngle: 170, timestamp: 2400 },
    ];
    for (const f of seq) c.update(makeFrame(f));
    expect(c.getValidReps()).toBe(2);
  });

  it('does not count oscillation that never reaches the bottom threshold', () => {
    const c = new PushupRepCounter();
    for (const t of [0, 200, 400, 600, 800]) {
      c.update(makeFrame({ elbowAngle: t % 400 === 0 ? 170 : 110, timestamp: t }));
    }
    expect(c.getTotalReps()).toBe(0);
  });

  it('does not complete a rep on a partial rebound (hysteresis holds)', () => {
    const c = new PushupRepCounter();
    c.update(makeFrame({ elbowAngle: 80, timestamp: 0 })); // down
    c.update(makeFrame({ elbowAngle: 120, timestamp: 300 })); // partial up, still down
    c.update(makeFrame({ elbowAngle: 80, timestamp: 600 })); // back down, no count
    expect(c.getTotalReps()).toBe(0);
    const last = c.update(makeFrame({ elbowAngle: 170, timestamp: 1200 })); // now complete
    expect(last.repCompleted).not.toBeNull();
    expect(c.getTotalReps()).toBe(1);
  });

  it('flags a too-fast rep as invalid', () => {
    const c = new PushupRepCounter();
    c.update(makeFrame({ elbowAngle: 80, timestamp: 0 }));
    const last = c.update(makeFrame({ elbowAngle: 170, timestamp: 300 })); // 300ms < 600ms

    expect(last.repCompleted!.valid).toBe(false);
    expect(last.repCompleted!.reasons).toContain('too_fast');
    expect(c.getTotalReps()).toBe(1);
    expect(c.getValidReps()).toBe(0);
  });

  it('flags a rep with bad posture as invalid', () => {
    const c = new PushupRepCounter();
    // Descend while upright (invalid posture), then return to top with good posture.
    c.update(makeFrame({ elbowAngle: 80, timestamp: 0, torsoHorizontal: false }));
    const last = c.update(makeFrame({ elbowAngle: 170, timestamp: 1000 }));

    expect(last.repCompleted!.valid).toBe(false);
    expect(last.repCompleted!.reasons).toContain('posture_violation');
    expect(c.getValidReps()).toBe(0);
  });

  it('records rep depth and scores deeper reps higher', () => {
    const shallow = new PushupRepCounter();
    shallow.update(makeFrame({ elbowAngle: 88, timestamp: 0 }));
    const shallowRep = shallow.update(makeFrame({ elbowAngle: 170, timestamp: 1000 })).repCompleted!;

    const deep = new PushupRepCounter();
    deep.update(makeFrame({ elbowAngle: 55, timestamp: 0 }));
    const deepRep = deep.update(makeFrame({ elbowAngle: 170, timestamp: 1000 })).repCompleted!;

    expect(shallowRep.bottomElbowAngle).toBeCloseTo(88, 3);
    expect(deepRep.bottomElbowAngle).toBeCloseTo(55, 3);
    expect(deepRep.formScore).toBeGreaterThanOrEqual(shallowRep.formScore);
    for (const s of [shallowRep.formScore, deepRep.formScore]) {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
    }
  });

  it('resets cleanly', () => {
    const c = new PushupRepCounter();
    c.update(makeFrame({ elbowAngle: 80, timestamp: 0 }));
    c.update(makeFrame({ elbowAngle: 170, timestamp: 1000 }));
    expect(c.getTotalReps()).toBe(1);
    c.reset();
    expect(c.getTotalReps()).toBe(0);
    expect(c.getValidReps()).toBe(0);
    expect(c.getPhase()).toBe('up');
  });
});
