# Hand Control — Virtual Mouse via Computer Vision

Control your mouse cursor with hand gestures captured through your webcam.

---

## Technologies

![Python](https://img.shields.io/badge/Python-1F2194?style=for-the-badge&logo=python&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-0097A7?style=for-the-badge&logo=google&logoColor=white)
![PyAutoGUI](https://img.shields.io/badge/PyAutoGUI-FFD43B?style=for-the-badge&logo=python&logoColor=black)

---

## About

Turns your webcam into a virtual mouse controller using real-time hand landmark detection. The index fingertip (landmark 8) maps directly to cursor position on screen. A thumb pinch gesture triggers click or click-and-hold actions.

**Gesture reference:**

| Gesture | Action |
|---|---|
| Move index finger | Move cursor |
| Quick thumb pinch | Left click |
| Hold thumb pinch (1s+) | Click and hold (drag) |

The app includes a live calibration display showing distance and gesture state (`IDLE`, `POTENTIAL CLICK`, `HOLDING`, `CLICK`) to help calibrate the click threshold (`CLICK_THRESHOLD_DISTANCE` in `src/hand_control/config.py`).

---

## Project structure

- `main.py` — thin entrypoint that runs the capture loop
- `src/hand_control/` — camera setup, gesture detection, cursor mapping, and config constants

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
