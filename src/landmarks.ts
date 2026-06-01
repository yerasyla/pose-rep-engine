/**
 * BlazePose / MediaPipe Pose 33-landmark model indices.
 *
 * This is the landmark layout returned by MediaPipe Pose and BlazePose models
 * (the ones you typically run through `react-native-fast-tflite` or the
 * MediaPipe Tasks pose landmarker). Apple Vision returns a different, smaller
 * set — see `docs/landmark-mapping` in the README for how to adapt it.
 */
export enum PoseLandmark {
  Nose = 0,
  LeftEyeInner = 1,
  LeftEye = 2,
  LeftEyeOuter = 3,
  RightEyeInner = 4,
  RightEye = 5,
  RightEyeOuter = 6,
  LeftEar = 7,
  RightEar = 8,
  MouthLeft = 9,
  MouthRight = 10,
  LeftShoulder = 11,
  RightShoulder = 12,
  LeftElbow = 13,
  RightElbow = 14,
  LeftWrist = 15,
  RightWrist = 16,
  LeftPinky = 17,
  RightPinky = 18,
  LeftIndex = 19,
  RightIndex = 20,
  LeftThumb = 21,
  RightThumb = 22,
  LeftHip = 23,
  RightHip = 24,
  LeftKnee = 25,
  RightKnee = 26,
  LeftAnkle = 27,
  RightAnkle = 28,
  LeftHeel = 29,
  RightHeel = 30,
  LeftFootIndex = 31,
  RightFootIndex = 32,
}

/** Total number of landmarks in the BlazePose model. */
export const POSE_LANDMARK_COUNT = 33;

/**
 * A single detected landmark.
 *
 * `x` / `y` may be normalized to [0, 1] or in pixels — the engine only ever
 * uses ratios and angles, so it is agnostic to the unit as long as it is
 * consistent within a frame. `y` is assumed to grow downward (image
 * convention), which is what every camera/pose pipeline produces.
 */
export interface Landmark {
  x: number;
  y: number;
  /** Optional depth estimate (model-relative). Not used by the core engine. */
  z?: number;
  /** Model confidence that this landmark is visible, in [0, 1]. */
  visibility?: number;
}

/** A pose detection for a single video frame. */
export interface PoseFrame {
  /** Exactly {@link POSE_LANDMARK_COUNT} landmarks, indexed by {@link PoseLandmark}. */
  landmarks: Landmark[];
  /** Monotonic frame timestamp in milliseconds (used for rep-timing checks). */
  timestamp: number;
}
