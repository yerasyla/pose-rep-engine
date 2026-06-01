# pose-rep-engine

A small, dependency-free engine for counting bodyweight-exercise reps from pose
landmarks — with built-in **form validation** and **cheat resistance**.

It takes pose landmarks as input and knows nothing about cameras, models, or
platforms, so the same logic runs in a React Native app (via
`react-native-vision-camera` + a TFLite pose model), in the browser (MediaPipe
Tasks), or in Node against recorded data. That separation is also what makes it
fully unit-tested.

> **Scope.** This package is the **counting + validation core**. It does *not*
> run pose detection itself — you feed it landmarks from whatever pose model you
> already use. See [Integration](#integration) for the React Native wiring.

The first release ships a complete **pushup** implementation. The architecture
(generic hysteresis state machine + per-frame validation gates) is built to
extend to other movements — see [Roadmap](#roadmap).

## Install

```sh
npm install pose-rep-engine
```

Zero runtime dependencies. Ships ESM + TypeScript declarations.

## Quick start

```ts
import { PushupRepCounter, type PoseFrame } from 'pose-rep-engine';

const counter = new PushupRepCounter();

// For each video frame, build a PoseFrame from your pose model's output
// (33 BlazePose landmarks) and call update():
function onPose(frame: PoseFrame) {
  const result = counter.update(frame);

  if (result.repCompleted?.valid) {
    console.log('rep!', counter.getValidReps(), 'form:', result.repCompleted.formScore);
  }
}
```

Each `update()` returns the current `phase` (`'up'` / `'down'`), the frame's
elbow angle, a posture `ValidationResult`, and — on the frame where a rep
finishes — a `RepEvent`.

## How cheat resistance works

A rep is only credited to the **valid** total when it survives several
independent checks, each targeting a common way to fake reps:

| Signal | Check | Defeats |
| --- | --- | --- |
| Elbow angle | Two-threshold hysteresis (`downAngle` / `upAngle`) | Jitter double-counting; partial reps |
| Torso angle | Stays roughly horizontal | Doing the elbow motion standing up |
| Body line | Shoulder–hip–ankle stays straight | Sagging / piking for a shorter range |
| Rep timing | Slower than `minRepDurationMs` | Pumping tiny fast motions / shaking the camera |
| Confidence | Mean landmark visibility above a threshold | Crediting reps the model can't actually see |

Hysteresis is the key to robustness: because "down" and "up" use *different*
thresholds, noise around a single value can never flip the counter back and
forth. A rep that fails a check is still reported (with `valid: false` and
`reasons`) so your UI can give feedback instead of silently ignoring effort.

## Configuration

```ts
const counter = new PushupRepCounter({
  downAngle: 90,          // elbow angle counted as "bottom"
  upAngle: 160,           // elbow angle counted as "top" (must be > downAngle)
  minRepDurationMs: 600,  // reps faster than this are flagged invalid
  requireValidPosture: true,
  validation: {
    minConfidence: 0.5,
    maxTorsoAngle: 35,        // degrees from horizontal
    minBodyStraightness: 150, // degrees at the hips (180 = perfectly straight)
  },
});
```

All thresholds are tunable. The defaults are a reasonable starting point; the
right values depend on your model, camera angle, and how strict you want to be.

## Integration

The engine never imports native APIs — that glue lives in your app. A worked
React Native example (vision-camera frame processor + `react-native-fast-tflite`
+ worklets) is in [`example/pushupFrameProcessor.example.ts`](./example/pushupFrameProcessor.example.ts).
The shape is: run your pose model on each frame, reshape its output into a
`PoseFrame` (33 landmarks + a timestamp), and call `counter.update(frame)`.

The same `PoseFrame` shape works with MediaPipe Tasks in the browser. Apple
Vision exposes a smaller joint set — map its joints onto the
[`PoseLandmark`](./src/landmarks.ts) indices you need (shoulders, elbows,
wrists, hips, ankles for pushups).

## API

- `PushupRepCounter` — stateful counter; `update(frame)`, `reset()`, `getPhase()`, `getValidReps()`, `getTotalReps()`.
- `validatePushupPosture(frame, config?)` — per-frame posture gate.
- `elbowAngles`, `torsoAngleToHorizontal`, `bodyLineStraightness`, `meanVisibility` — the underlying metrics, usable on their own.
- `angleAt`, `angleToHorizontal`, `distance`, `midpoint`, `clamp01` — pure geometry helpers.
- `PoseLandmark`, `Landmark`, `PoseFrame` — the data model.

Everything is exported from the package root and fully typed.

## Development

```sh
npm install
npm test        # vitest
npm run build   # emit dist/ (ESM + .d.ts)
```

## Roadmap

- Squat and pull-up presets on the shared state machine
- A generic `RepCounter` you configure with any joint angle + validation set
- Optional landmark smoothing (one-euro filter) for noisier models
- Browser MediaPipe example alongside the React Native one

Contributions and issues welcome.

## License

MIT
