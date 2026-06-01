/**
 * Example: wiring pose-rep-engine into a react-native-vision-camera frame
 * processor. This file is documentation, not part of the build — it shows the
 * intended integration shape. The engine itself never imports any RN/native
 * APIs, so all of that lives here in app code.
 *
 * Stack assumed:
 *   - react-native-vision-camera (camera + frame processors)
 *   - react-native-fast-tflite (run a BlazePose / MoveNet .tflite model)
 *   - react-native-worklets-core (run JS on the frame-processor thread)
 *
 * The pose model's raw output (a flat array of x/y/score per landmark) is
 * reshaped into the engine's `PoseFrame` and fed to a single shared counter.
 */

// @ts-nocheck — illustrative app code; depends on libraries not installed here.
import { useMemo } from 'react';
import { useFrameProcessor } from 'react-native-vision-camera';
import { useTensorflowModel } from 'react-native-fast-tflite';
import { useRunOnJS } from 'react-native-worklets-core';

import {
  PushupRepCounter,
  POSE_LANDMARK_COUNT,
  type PoseFrame,
  type FrameResult,
} from 'pose-rep-engine';

/** Reshape a flat [x0,y0,score0, x1,y1,score1, ...] tensor into a PoseFrame. */
function toPoseFrame(output: Float32Array, timestamp: number): PoseFrame {
  const landmarks = Array.from({ length: POSE_LANDMARK_COUNT }, (_, i) => ({
    x: output[i * 3 + 0],
    y: output[i * 3 + 1],
    visibility: output[i * 3 + 2],
  }));
  return { landmarks, timestamp };
}

export function usePushupCounter(onFrame: (result: FrameResult) => void) {
  // One counter instance is shared across frames.
  const counter = useMemo(() => new PushupRepCounter(), []);
  const model = useTensorflowModel(require('./assets/blazepose.tflite'));

  // Bridge results from the frame-processor thread back to React state.
  const report = useRunOnJS(onFrame, [onFrame]);

  const frameProcessor = useFrameProcessor(
    (frame) => {
      'worklet';
      if (model.state !== 'loaded') return;

      // resize/normalize `frame` to the model's input here (omitted for brevity)
      const outputs = model.model.runSync([/* preprocessed input tensor */]);
      const poseFrame = toPoseFrame(outputs[0] as Float32Array, frame.timestamp);

      const result = counter.update(poseFrame);
      report(result);
    },
    [model.state, counter],
  );

  return frameProcessor;
}

/*
Usage in a screen:

  const [reps, setReps] = useState(0);
  const frameProcessor = usePushupCounter((r) => {
    if (r.repCompleted?.valid) setReps((n) => n + 1);
  });

  return <Camera frameProcessor={frameProcessor} ... />;
*/
