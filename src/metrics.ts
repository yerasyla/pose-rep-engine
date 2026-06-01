import { Landmark, PoseFrame, PoseLandmark } from './landmarks.js';
import { angleAt, angleToHorizontal, midpoint } from './geometry.js';

function at(frame: PoseFrame, index: PoseLandmark): Landmark {
  return frame.landmarks[index];
}

/** Average of the defined (non-NaN) values, or NaN if none are defined. */
function meanDefined(values: number[]): number {
  const defined = values.filter((v) => Number.isFinite(v));
  if (defined.length === 0) return NaN;
  return defined.reduce((sum, v) => sum + v, 0) / defined.length;
}

/**
 * Elbow flexion angle for each arm and their mean, in degrees.
 * ~180° = fully extended (top of a pushup), ~90° or less = bottom.
 */
export function elbowAngles(frame: PoseFrame): {
  left: number;
  right: number;
  mean: number;
} {
  const left = angleAt(
    at(frame, PoseLandmark.LeftShoulder),
    at(frame, PoseLandmark.LeftElbow),
    at(frame, PoseLandmark.LeftWrist),
  );
  const right = angleAt(
    at(frame, PoseLandmark.RightShoulder),
    at(frame, PoseLandmark.RightElbow),
    at(frame, PoseLandmark.RightWrist),
  );
  return { left, right, mean: meanDefined([left, right]) };
}

/**
 * Angle of the torso (shoulder-midpoint → hip-midpoint) relative to horizontal,
 * in degrees [0, 90]. In a proper pushup the torso stays roughly horizontal, so
 * a small value is expected; a large value usually means the person is upright
 * (e.g. doing the motion standing up to cheat).
 */
export function torsoAngleToHorizontal(frame: PoseFrame): number {
  const shoulder = midpoint(
    at(frame, PoseLandmark.LeftShoulder),
    at(frame, PoseLandmark.RightShoulder),
  );
  const hip = midpoint(
    at(frame, PoseLandmark.LeftHip),
    at(frame, PoseLandmark.RightHip),
  );
  return angleToHorizontal(shoulder, hip);
}

/**
 * Body-line straightness: the angle at the hips formed by
 * shoulder-midpoint → hip-midpoint → ankle-midpoint, in degrees.
 * ~180° = a straight plank line; smaller values mean the hips are sagging or
 * piking (a common way to fake reps with a shorter range of motion).
 */
export function bodyLineStraightness(frame: PoseFrame): number {
  const shoulder = midpoint(
    at(frame, PoseLandmark.LeftShoulder),
    at(frame, PoseLandmark.RightShoulder),
  );
  const hip = midpoint(
    at(frame, PoseLandmark.LeftHip),
    at(frame, PoseLandmark.RightHip),
  );
  const ankle = midpoint(
    at(frame, PoseLandmark.LeftAnkle),
    at(frame, PoseLandmark.RightAnkle),
  );
  return angleAt(shoulder, hip, ankle);
}

/** Landmarks that must be confidently visible to trust a pushup reading. */
export const PUSHUP_KEYPOINTS: PoseLandmark[] = [
  PoseLandmark.LeftShoulder,
  PoseLandmark.RightShoulder,
  PoseLandmark.LeftElbow,
  PoseLandmark.RightElbow,
  PoseLandmark.LeftWrist,
  PoseLandmark.RightWrist,
  PoseLandmark.LeftHip,
  PoseLandmark.RightHip,
  PoseLandmark.LeftAnkle,
  PoseLandmark.RightAnkle,
];

/**
 * Mean `visibility` across the given landmarks. Landmarks without a visibility
 * score are treated as fully visible (1), matching pipelines that omit it.
 */
export function meanVisibility(
  frame: PoseFrame,
  indices: PoseLandmark[] = PUSHUP_KEYPOINTS,
): number {
  const scores = indices.map((i) => at(frame, i)?.visibility ?? 1);
  return meanDefined(scores);
}
