# Hand Control — Virtual Mouse via Computer Vision

Control your mouse cursor with your hand or with your head and eyes, captured through your webcam.

**Try it in the browser: [hand-control-mu.vercel.app](https://hand-control-mu.vercel.app/)** (no install, the video never leaves your device).

---

## Technologies

![Python](https://img.shields.io/badge/Python-1F2194?style=for-the-badge&logo=python&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-0097A7?style=for-the-badge&logo=google&logoColor=white)
![PyAutoGUI](https://img.shields.io/badge/PyAutoGUI-FFD43B?style=for-the-badge&logo=python&logoColor=black)

---

## Web demo

Face and hand modes running entirely in the browser (MediaPipe Tasks for JavaScript), driving a virtual cursor inside a test area. Video never leaves the device.

- English and Portuguese, following the browser language, with a PT/EN switch; add `?lang=en` or `?lang=pt` to a link to choose it
- Guided tutorial, one gesture at a time, including eye calibration
- Air drawing ("Desenhar" / "Draw"): the drag gesture traces a line, with four colors, undo, clear and save as PNG (drawing and project signature only, never the camera image)
- Cursor sensitivity per mode, under "Ajustes" / "Settings"
- Face mode pastes with the right eye closed and the mouth open (held 0.6s). The desktop app uses that gesture for voice typing instead
- Eye calibration stays one click away (also the `K` key); a cancelled or failed run keeps the previous values
- Dwell click for people who cannot wink one eye
- 30 second challenge with a result card to download or share
- Presentation mode: full screen camera with the tracked points, for screen recording; while drawing, the drawing and the camera side by side

```bash
cd web
npm install
npm run dev
npm test          # automated tests
```

To deploy on Vercel, set the project root directory to `web`; `web/vercel.json` adds the security headers.

---

## Desktop version

**The desktop app takes over your real mouse.** Its interface and voice commands are in Portuguese. Press `ESC` in the camera window to quit (click the window first if it lost focus).

### Requirements

- Windows 10 or 11 (uses DirectShow, `winsound` and `SendInput`)
- Python 3.14 (the version it is tested with)
- A webcam; a microphone only for voice typing
- Internet on the first run, to download the detection models (about 4 to 8 MB) and, with voice on, the speech model (about 500 MB)

### Installation

```bash
git clone https://github.com/Dnaka27/Computer_vision-Hand_control.git
cd Computer_vision-Hand_control
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python main.py              # face mode (default)
.venv\Scripts\python main.py --mode hand  # hand mode
.venv\Scripts\python main.py --no-voice   # without voice typing
```

---

## Face mode (default)

| Action | Result |
|---|---|
| Move your nose | Move cursor (nose tip, MediaPipe FaceLandmarker) |
| Close left eye for 0.25s or more, then open | Left click |
| Keep left eye closed (1.1s+) | Click and hold (drag); open the eye to release |
| Close right eye for 0.35s or more, then open | Right click |
| Blink both eyes | Ignored (natural blink) |
| Raise eyebrows (hold 0.5s) | Copy (Ctrl+C) |
| Right eye closed + mouth open (1s) | Start or stop voice typing |
| `C` key | Recenter: current nose position becomes screen center |
| `P` key | Pause / resume |
| `K` key | Calibrate eyes: keep them open until the beep, then closed until the double beep |
| `V` key | Start or stop voice typing |

The screen center is set automatically from the first steady position of your face, and again after it leaves the frame for 2 seconds.

Voice typing runs locally (faster-whisper). Say "iniciar ditado" or "parar ditado" to toggle it, "enviar" to press Enter and "apagar" to erase the last phrase.

Eye state comes from MediaPipe's blink blendshape scores, with hysteresis so the click threshold doesn't flicker. The cursor freezes while a wink forms, so clicking doesn't nudge the target. Movement uses a One Euro filter (steady at rest, low lag when moving). If left and right winks come out swapped on your camera, set `SWAP_EYES = True` in `src/hand_control/config.py`; sensitivity and timings are there too.

---

## Hand mode


Turns your webcam into a virtual mouse controller. Hand detection runs on Google's [MediaPipe Hands](https://github.com/google-ai-edge/mediapipe) solution, which returns 21 hand landmarks per frame.

**Gesture reference:**

| Gesture | Action |
|---|---|
| Move index finger | Move cursor |
| Thumb open (L shape), then curl it and open again | Left click |
| Keep the thumb curled (0.35s+) | Click and hold (drag) |
| Closed fist, held 0.6s | Copy (Ctrl+C) |
| Open palm with all fingers, held 1s | Paste (Ctrl+V) |

A click only counts after the app has seen your thumb open with the index finger up, so pointing with a relaxed, folded thumb just moves the cursor. The same applies right after a fist or an open palm. Only the central part of the camera frame is mapped to the screen, so you can reach the edges without your hand leaving the picture.

The cursor freezes while the thumb is curled, so clicking never nudges it off target. Copy and paste need the whole hand and fire once per sustained pose. All gesture states come from landmark geometry, with no external classifier. Movement is smoothed with an exponential moving average; timings and thresholds are in `src/hand_control/config.py`.

---

## Project structure

- `main.py`: entrypoint that runs the capture loop
- `src/hand_control/`: camera, detection (MediaPipe), gesture logic, actions, voice and configuration
- `web/`: browser demo (Vite and TypeScript)

---

## License

This project is licensed under the MIT License.

---

## Contact

[![LinkedIn](https://img.shields.io/badge/LinkedIn-78d?style=for-the-badge&logo=linkedin&logoColor=0A0AAF)](https://www.linkedin.com/in/diogo-oike-kanefuku/) 
[![E-mail](https://img.shields.io/badge/-Email-e9a?style=for-the-badge&logo=gmail&logoColor=E94D5F)](mailto:diogooikejapan@gmail.com)
