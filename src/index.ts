/**
 * pose-rep-engine — a framework-agnostic engine for counting bodyweight-exercise
 * reps from pose landmarks, with built-in form validation and cheat resistance.
 *
 * The engine takes pose landmarks as input and is independent of how you obtain
 * them (react-native-vision-camera + a TFLite pose model, MediaPipe Tasks,
 * Apple Vision, or recorded data). See the README for wiring examples.
 */

export {
  PoseLandmark,
  POSE_LANDMARK_COUNT,
  type Landmark,
  type PoseFrame,
} from './landmarks.js';

export {
  type Point,
  distance,
  midpoint,
  angleAt,
  angleToHorizontal,
  clamp01,
} from './geometry.js';

export {
  elbowAngles,
  torsoAngleToHorizontal,
  bodyLineStraightness,
  meanVisibility,
  PUSHUP_KEYPOINTS,
} from './metrics.js';

export {
  type ValidationConfig,
  type ValidationResult,
  DEFAULT_PUSHUP_VALIDATION,
  validatePushupPosture,
} from './validation.js';

export {
  PushupRepCounter,
  DEFAULT_PUSHUP_CONFIG,
  type RepCounterConfig,
  type RepPhase,
  type RepEvent,
  type FrameResult,
} from './repCounter.js';
