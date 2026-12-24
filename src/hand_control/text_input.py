"""Digita texto Unicode (acentos incluídos) na janela em foco via SendInput do Windows.

pyautogui.write só envia ASCII; aqui cada caractere vai como KEYEVENTF_UNICODE.
"""

import ctypes
from ctypes import wintypes

_INPUT_KEYBOARD = 1
_KEYEVENTF_KEYUP = 0x0002
_KEYEVENTF_UNICODE = 0x0004
_ULONG_PTR = ctypes.c_size_t


class _KEYBDINPUT(ctypes.Structure):
    _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD), ("dwExtraInfo", _ULONG_PTR)]


class _MOUSEINPUT(ctypes.Structure):
    _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD),
                ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", _ULONG_PTR)]


class _INPUTUNION(ctypes.Union):
    _fields_ = [("ki", _KEYBDINPUT), ("mi", _MOUSEINPUT)]


class _INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", _INPUTUNION)]


def type_text(text: str) -> None:
    events = []
    data = text.encode("utf-16-le")
    for i in range(0, len(data), 2):  # unidades UTF-16 (emoji viram par substituto)
        unit = int.from_bytes(data[i:i + 2], "little")
        for flags in (_KEYEVENTF_UNICODE, _KEYEVENTF_UNICODE | _KEYEVENTF_KEYUP):
            events.append(_INPUT(type=_INPUT_KEYBOARD, u=_INPUTUNION(ki=_KEYBDINPUT(wScan=unit, dwFlags=flags))))
    if events:
        array = (_INPUT * len(events))(*events)
        ctypes.windll.user32.SendInput(len(events), array, ctypes.sizeof(_INPUT))
