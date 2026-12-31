# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Windows project (webcam opened with `cv2.CAP_DSHOW`, `winsound` used for feedback). Use the project venv:

```bash
python -m venv .venv && .venv/Scripts/python -m pip install -r requirements.txt   # setup (works on Python 3.14)
.venv/Scripts/python main.py                  # face mode (default)
.venv/Scripts/python main.py --mode hand      # hand mode
.venv/Scripts/python main.py --no-voice       # without speech-to-text
```

The desktop app has no test suite and no linter; the web demo has tests (see below). `models/` (MediaPipe `.task` files) is git-ignored and downloaded on first run from `storage.googleapis.com`.

Running `main.py` opens the webcam and takes over the real mouse (`pyautogui`). Do not launch it, or open the camera in any scratch script, unless the user asks. Validate logic by driving the controllers with fake readings and patched `pyautogui` / `winsound` instead. Keep `pyautogui.PAUSE = 0`: the default 0.1 s sleep after every call caps the loop below 10 FPS and makes the cursor lag.
Som de teste som entendi ele não tem real time 
## Architecture

`main.py` is a thin loop shared by both modes: read frame, mirror it (`cv2.flip`), `reader.read(frame)`, `controller.update(reading, ...)`, draw HUD. `build_mode()` returns the `(reader, controller, update, annotate)` tuple per mode. Controllers expose `.status` (shown on the HUD) and `.shutdown()` (releases any held mouse button).

Code lives in `src/hand_control/` (added to `sys.path` by `main.py`, not installed as a package). Each mode is a reader plus a controller:

- **Reader** wraps a MediaPipe Tasks landmarker (`hand_reader.py`, `face_reader.py`) and returns a small dataclass or `None`. Models are fetched through `model_files.ensure_model`. Constants (paths, URLs, thresholds, timings) all live in `config.py`.
- **Controller** (`actions.py` for hands, `face_actions.py` for face) holds state across frames and turns readings into `pyautogui` calls. Gestures are time-based state machines (hold N seconds, fire once, re-arm only after the gesture releases). Hand mode derives finger states from landmark geometry in `gesture_classifier.py`.

Face mode details that span files:
- The frame is mirrored before the face model sees it, so `FaceReader` swaps blendshapes: the model's `eyeBlinkRight` is the user's left eye. `config.SWAP_EYES` flips this back if clicks come out inverted.
- Cursor = nose tip (landmark 1, `landmarks.NOSE_TIP`) mapped through a small window around a recenterable neutral point, then smoothed with `OneEuroFilter` (`smoothing.py`). Hand mode uses `ExponentialSmoother` instead.
- Eye state uses blendshape scores with hysteresis relative to a per-eye open-eye baseline learned at runtime (`_Eye`, `EYE_CLOSED_RATIO` / `EYE_OPEN_RATIO`), because narrower eyes score well above 0 when open. The neutral point is set automatically from the first steady nose position (`FACE_CENTER_*`) and again after `FACE_CENTER_LOST_SECONDS` without a face; the cursor does not move until then. A wink fires on release after `WINK_MIN_SECONDS_LEFT` / `_RIGHT` (0.25 s / 0.35 s, tuned by the user; spontaneous blinks last ~50-145 ms), held past `WINK_DRAG_SECONDS` it becomes a drag. A drag (both modes) ends only after its own gesture stays released for `DRAG_RELEASE_SECONDS`, so single-frame glitches do not drop it. When both eyes cross the threshold (the other eye often squints along), it is still a wink if one eye's relative closure (`_Eye.level`) exceeds the other's by `WINK_ASYMMETRY`; otherwise it is a natural blink and cancels a pending wink. Right eye closed + jaw open held `VOICE_TOGGLE_HOLD_SECONDS` toggles dictation (callback passed into `FaceController`) and cancels that wink's right click. The cursor freezes while a wink or expression forms so clicks do not move the target.
- Eye calibration (`calibration.py`, key `K`): samples each eye open then closed (beeps mark the change) and replaces the assumed closed score (`EYE_DEFAULT_SHUT`), so thresholds span the user's real range. Saved to `models/eyes.json`; the web demo keeps it in `localStorage`.
- Hand mode (`actions.py` / `hand.ts`): the thumb is "open" or "closed" by its distance to the index base over palm size, with hysteresis (`THUMB_*`). A click is armed only after an open thumb with the index up for `THUMB_ARM_SECONDS`; fist, open palm or a lost hand disarm it. Fist copies after `COPY_HOLD_SECONDS`, palm pastes after `PASTE_HOLD_SECONDS`. Only the `HAND_AREA_*` part of the frame maps to the screen. A pinch shorter than `PINCH_MIN_SECONDS` is ignored, and a fist formed within `FIST_CANCEL_SECONDS` of a drag cancels the drag. In face mode, both eyes reading closed for `EYE_STUCK_SECONDS` re-learns the open baseline, so a bad reading cannot freeze the cursor.
- Keys in the camera window: `C` recenters, `P` pauses, `V` toggles dictation (only while that window has focus), `ESC` exits.

Voice (both modes, `voice.py`): `VoiceListener` reads the mic with `sounddevice` on a background thread; `SpeechSegmenter` (energy VAD with adaptive noise floor) cuts phrases at a pause, and each phrase is transcribed with faster-whisper (`WHISPER_MODEL`, CPU int8, downloaded from Hugging Face into `models/whisper` on first run; ~1.5 s per phrase with `small`). It is not word-by-word streaming. While dictation is off only phrases up to `VOICE_COMMAND_MAX_SECONDS` are transcribed, to hear the start command without burning CPU. `DictationController` gets final phrases: spoken commands (sets in `config.VOICE_*_COMMANDS`, whole phrase must match, punctuation and case ignored since Whisper adds them) start/stop dictation, press Enter or erase the last phrase; otherwise text is typed only while dictating. Typing goes through `text_input.type_text` (Win32 `SendInput` with `KEYEVENTF_UNICODE`) because `pyautogui.write` drops accented characters. Do not open the microphone in scratch scripts either: test with a wav synthesized by Windows SAPI (`Microsoft Maria Desktop`, pt-BR) fed to `SpeechSegmenter` / `VoiceListener.transcribe`.

## Web demo (`web/`)

Vite + TypeScript port of both modes, without voice. `npm test` runs the Vitest suite in `web/test/`; `npm run build` type-checks (tests included) and builds. The logic mirrors the Python controllers and `web/src/config.ts` mirrors `config.py`: change both together. One gesture differs on purpose: right eye closed + jaw open pastes on the web (`FACE_PASTE_HOLD_SECONDS`, `JAW_*`; re-arms only when the eye opens or the mouth closes, and that wink never right-clicks), while on desktop it toggles dictation. A cancelled or failed calibration restores the previous eye baselines. Web only: the English/Portuguese interface, air drawing, the cursor sensitivity setting (`SENSITIVITY`; it shrinks or grows the face window and the hand area around their centers), that paste, the controllers' `gesture` / `progress` fields (UI feedback), dwell click (`DWELL_*`), the 3D room (`room.ts`, hand-rolled perspective on 2D canvas) and these:

- Performance: detection runs once per camera frame (`frames.ts`; a live stream's `currentTime` advances on its own, so never use it to spot new frames), the models run on the GPU delegate with CPU fallback (`delegate.ts`), and the 3D room redraws only when something changed, its idle sway capped near 60 fps. `test/performance.test.ts` guards this.
- `i18n.ts`: every UI string in `pt` and `en` (`en` is typed by `pt`, so a missing key breaks the build; `vite.config.ts` checks the `data-i18n` keys in `index.html`). Code writes text with `localized(element, () => t(key))` so a language switch redraws it; never set translated text with `textContent`, and never compare on it (controllers' `status` is a key). `index.html` keeps the Portuguese text and stays hidden (`data-pending`) until the language is applied.
- `draw.ts`: air drawing (scene `draw` of the playground). Points are relative to the stage center and shrink uniformly on resize; `playground.lift()` (tracking lost, recenter) keeps the pen from joining distant points. Stroke segments are painted incrementally, full redraw only on undo, clear and resize.
- `main.ts`: camera lifecycle. `start()` runs only from `off`; `generation` discards anything that arrives after a `stop()`, and a late camera stream must have its tracks stopped.
- `load.ts`: downloads engine and model with progress and a stall timeout; `vision.ts` receives the model bytes. Sizes there are only for the progress bar, update them with the package.
- `problems.ts`: one message per failure, plus in-app browser (LinkedIn) detection.
- `playground.ts` (test area, scenes and events), `tutorial.ts` + `demos.ts` (one gesture per step, advances only on success), `challenge.ts` (30 s run and result card, never includes the camera image), `overlay.ts` (landmarks in presentation mode).
- Eye calibration, dwell option and tutorial completion are saved through `storage.ts`, never `localStorage` directly: blocked or full storage must not break the app. `@mediapipe/tasks-vision` is pinned to 0.10.35 because 1.x sends usage metrics to Google. New external origins must be added to the CSP in `web/vercel.json`.

## Conventions

- Desktop UI strings, status labels and all comments are in Portuguese; keep that. Web UI strings are in Portuguese and English (`web/src/i18n.ts`).
- Blendshape reliability: the Blendshape V2 model card publishes no per-blendshape accuracy. Stick to the core ones already used (`eyeBlink*`, `jawOpen`, `brow*`). Avoid `tongueOut`, `cheekPuff`, `jawLeft/Right/Forward`, `mouthDimple*`, which are reported to stay near zero.
