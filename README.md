# Hand Control — Virtual Mouse via Computer Vision

Control your mouse cursor with your hand or with your head and eyes, captured through your webcam.

---

## Technologies

![Python](https://img.shields.io/badge/Python-1F2194?style=for-the-badge&logo=python&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-0097A7?style=for-the-badge&logo=google&logoColor=white)
![PyAutoGUI](https://img.shields.io/badge/PyAutoGUI-FFD43B?style=for-the-badge&logo=python&logoColor=black)

---

## Web demo

Face and hand modes running entirely in the browser (MediaPipe Tasks for JavaScript), driving a virtual cursor inside a test area. Video never leaves the device.

```bash
cd web
npm install
npm run dev
```

To deploy on Vercel, set the project root directory to `web`; `web/vercel.json` adds the security headers.

---

## Face mode (default)

```bash
python main.py            # face mode
python main.py --mode hand
```

| Action | Result |
|---|---|
| Move your nose | Move cursor (nose tip, MediaPipe FaceLandmarker) |
| Wink left eye (0.4s+) | Left click |
| Hold left wink (1.1s+) | Click and hold (drag); open the eye to release |
| Wink right eye (0.4s+) | Right click |
| Blink both eyes | Ignored (natural blink) |
| Raise eyebrows (hold 0.5s) | Copy (Ctrl+C) |
| `C` key | Recenter: current nose position becomes screen center |
| `P` key | Pause / resume |
| `K` key | Calibrate eyes: keep them open until the beep, then closed until the double beep |

Eye state comes from MediaPipe's blink blendshape scores, with hysteresis so the click threshold doesn't flicker. The cursor freezes while a wink forms, so clicking doesn't nudge the target. Movement uses a One Euro filter (steady at rest, low lag when moving). If left and right winks come out swapped on your camera, set `SWAP_EYES = True` in `src/hand_control/config.py`; sensitivity and timings are there too.

---

## Hand mode


Turns your webcam into a virtual mouse controller. Hand detection runs on Google's [MediaPipe Hands](https://github.com/google-ai-edge/mediapipe) solution, which returns 21 hand landmarks per frame.

**Gesture reference:**

| Gesture | Action |
|---|---|
| Move index finger | Move cursor |
| Quick thumb curl into the palm | Left click |
| Hold thumb curled (0.35s+) | Click and hold (drag) |
| Closed fist (all 5 fingers curled), held ~0.4s | Copy (Ctrl+C) |
| Open palm (all 5 fingers extended), held ~0.4s | Paste (Ctrl+V) |

The index finger never takes part in the click gesture — it only drives the cursor. Curling the thumb toward the palm doesn't move the index fingertip, so clicking never nudges the cursor off target. Copy/paste require the whole hand to commit to a fist or an open palm, which keeps them clearly distinct from pointing (index finger only) and clicking (thumb only) — there's no natural real-world gesture for copy/paste (per HCI gesture-elicitation research), so this leans on the closest physical metaphor available: grab to take a copy, open the hand to release it. Both fire once per sustained pose and re-arm only once the hand returns to a neutral shape, so holding the pose doesn't repeat-fire. All gesture states are derived purely from landmark geometry (fingertip-to-wrist vs. knuckle-to-wrist distance), no external classifier involved.

Cursor movement is smoothed with an exponential moving average to reduce jitter. The app displays handedness, detection confidence, and the current action state on screen to help with calibration (`src/hand_control/config.py`).

---

## Project structure

- `main.py` — thin entrypoint that runs the capture loop
- `src/hand_control/` — camera setup, hand detection (MediaPipe), gesture classification, action mapping, cursor smoothing, and config constants

---

## Installation

```bash
pip install -r requirements.txt
python main.py
```

A webcam window will open. Place your hand in front of the camera to start controlling the mouse.

---

## License

This project is licensed under the MIT License.

---

## Contact

[![LinkedIn](https://img.shields.io/badge/LinkedIn-78d?style=for-the-badge&logo=linkedin&logoColor=0A0AAF)](https://www.linkedin.com/in/diogo-oike-kanefuku-23639b223/) 
[![E-mail](https://img.shields.io/badge/-Email-e9a?style=for-the-badge&logo=gmail&logoColor=E94D5F)](mailto:diogooikejapan@gmail.com)
