"""Voz para texto: escuta o microfone com Vosk (offline) e digita o que foi dito."""

import json
import queue
import threading
import winsound

import pyautogui

from . import config
from .model_files import ensure_model_dir
from .text_input import type_text


class DictationController:
    """Recebe frases reconhecidas: executa comandos falados ou digita o texto se o ditado estiver ligado."""

    def __init__(self):
        self.dictating = False
        self.partial = ""
        self._last_typed = ""
        self._new_message = True

    @property
    def status(self):
        return "DITANDO" if self.dictating else "VOZ EM ESPERA"

    def toggle(self):
        self._set_dictating(not self.dictating)

    def on_partial(self, text):
        self.partial = text

    def on_final(self, text):
        self.partial = ""
        text = text.strip()
        command = text.lower()
        if not text:
            return
        if command in config.VOICE_START_COMMANDS:
            self._set_dictating(True)
        elif command in config.VOICE_STOP_COMMANDS:
            self._set_dictating(False)
        elif not self.dictating:
            return
        elif command in config.VOICE_SEND_COMMANDS:
            if self._last_typed.endswith(" "):
                pyautogui.press("backspace")
            pyautogui.press("enter")
            self._last_typed = ""
            self._new_message = True
        elif command in config.VOICE_UNDO_COMMANDS:
            if self._last_typed:
                pyautogui.press("backspace", presses=len(self._last_typed))
                self._last_typed = ""
        else:
            if self._new_message:
                text = text[0].upper() + text[1:]
                self._new_message = False
            self._last_typed = text + " "
            type_text(self._last_typed)

    def _set_dictating(self, on):
        if on == self.dictating:
            return
        self.dictating = on
        self._last_typed = ""
        self._new_message = True
        winsound.Beep(1200 if on else 600, 80)


class VoiceListener:
    """Captura o microfone numa thread e repassa frases parciais/finais ao DictationController."""

    def __init__(self, dictation):
        import sounddevice as sd
        from vosk import KaldiRecognizer, Model, SetLogLevel

        SetLogLevel(-1)
        model = Model(ensure_model_dir(config.VOSK_MODEL_PATH, config.VOSK_MODEL_URL))
        self._recognizer = KaldiRecognizer(model, config.VOICE_SAMPLE_RATE)
        self._dictation = dictation
        self._audio = queue.Queue()
        self._running = True
        self._stream = sd.RawInputStream(samplerate=config.VOICE_SAMPLE_RATE, blocksize=config.VOICE_BLOCK_SIZE,
                                         dtype="int16", channels=1, callback=self._on_audio)
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._stream.start()
        self._thread.start()

    def _on_audio(self, data, frames, time_info, status):
        self._audio.put(bytes(data))

    def _run(self):
        while self._running:
            try:
                data = self._audio.get(timeout=0.5)
            except queue.Empty:
                continue
            if self._recognizer.AcceptWaveform(data):
                self._dictation.on_final(json.loads(self._recognizer.Result()).get("text", ""))
            else:
                self._dictation.on_partial(json.loads(self._recognizer.PartialResult()).get("partial", ""))

    def close(self):
        self._running = False
        self._stream.stop()
        self._stream.close()
        self._thread.join(timeout=1)
