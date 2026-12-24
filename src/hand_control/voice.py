"""Voz para texto: escuta o microfone, separa frases por pausa e transcreve com faster-whisper (local)."""

import os
import queue
import string
import threading
import winsound

import numpy as np
import pyautogui

from . import config
from .text_input import type_text

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")  # aviso do cache do Hugging Face no Windows

_PUNCTUATION = str.maketrans("", "", string.punctuation + "…")


def _as_command(text):
    return " ".join(text.lower().translate(_PUNCTUATION).split())


class DictationController:
    """Recebe frases transcritas: executa comandos falados ou digita o texto se o ditado estiver ligado."""

    def __init__(self):
        self.dictating = False
        self.partial = ""
        self._last_typed = ""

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
        command = _as_command(text)
        if not command:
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
        elif command in config.VOICE_UNDO_COMMANDS:
            if self._last_typed:
                pyautogui.press("backspace", presses=len(self._last_typed))
                self._last_typed = ""
        else:
            self._last_typed = text + " "
            type_text(self._last_typed)

    def _set_dictating(self, on):
        if on == self.dictating:
            return
        self.dictating = on
        self._last_typed = ""
        winsound.Beep(1200 if on else 600, 80)


class SpeechSegmenter:
    """Junta blocos de áudio em frases: começa quando o volume sobe, termina após um silêncio."""

    def __init__(self):
        rate, block = config.VOICE_SAMPLE_RATE, config.VOICE_BLOCK_SECONDS
        self._preroll_blocks = round(config.VOICE_PREROLL_SECONDS / block)
        self._end_blocks = round(config.VOICE_END_SILENCE_SECONDS / block)
        self._min_samples = int(config.VOICE_MIN_SPEECH_SECONDS * rate)
        self._max_samples = int(config.VOICE_MAX_UTTERANCE_SECONDS * rate)
        self._noise = config.VOICE_MIN_RMS
        self._blocks = []
        self._silent = 0
        self._speech_samples = 0
        self.speaking = False

    def feed(self, block):
        """Recebe um bloco float32 mono; devolve a frase completa (np.ndarray) quando ela termina, senão None."""
        rms = float(np.sqrt(np.mean(block ** 2)))
        loud = rms > max(config.VOICE_MIN_RMS, self._noise * config.VOICE_NOISE_FACTOR)
        if not self.speaking:
            self._noise += 0.05 * (rms - self._noise)
            self._blocks = (self._blocks + [block])[-self._preroll_blocks - 1:]
            if loud:
                self.speaking = True
                self._silent = 0
                self._speech_samples = len(block)
            return None

        self._blocks.append(block)
        if loud:
            self._silent = 0
            self._speech_samples += len(block)
        else:
            self._silent += 1
        total = sum(len(b) for b in self._blocks)
        if self._silent < self._end_blocks and total < self._max_samples:
            return None

        audio = np.concatenate(self._blocks)
        speech = self._speech_samples
        self._blocks, self.speaking = [], False
        return audio if speech >= self._min_samples else None


class VoiceListener:
    """Captura o microfone numa thread, transcreve cada frase e repassa ao DictationController."""

    def __init__(self, dictation):
        import sounddevice as sd
        from faster_whisper import WhisperModel

        self._model = WhisperModel(config.WHISPER_MODEL, device="cpu", compute_type=config.WHISPER_COMPUTE_TYPE,
                                   cpu_threads=config.WHISPER_CPU_THREADS,
                                   download_root=str(config.WHISPER_MODEL_DIR))
        self._dictation = dictation
        self._segmenter = SpeechSegmenter()
        self._audio = queue.Queue()
        self._running = True
        self._stream = sd.InputStream(samplerate=config.VOICE_SAMPLE_RATE, channels=1, dtype="float32",
                                      blocksize=int(config.VOICE_SAMPLE_RATE * config.VOICE_BLOCK_SECONDS),
                                      callback=self._on_audio)
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._stream.start()
        self._thread.start()

    def _on_audio(self, data, frames, time_info, status):
        self._audio.put(data[:, 0].copy())

    def _run(self):
        while self._running:
            try:
                block = self._audio.get(timeout=0.5)
            except queue.Empty:
                continue
            utterance = self._segmenter.feed(block)
            if self._segmenter.speaking:
                self._dictation.on_partial("ouvindo...")
            if utterance is None:
                if not self._segmenter.speaking and self._dictation.partial == "ouvindo...":
                    self._dictation.on_partial("")
                continue
            seconds = len(utterance) / config.VOICE_SAMPLE_RATE
            if not self._dictation.dictating and seconds > config.VOICE_COMMAND_MAX_SECONDS:
                self._dictation.on_partial("")
                continue
            self._dictation.on_partial("transcrevendo...")
            self._dictation.on_final(self.transcribe(utterance))

    def transcribe(self, audio):
        segments, _info = self._model.transcribe(
            audio, language=config.WHISPER_LANGUAGE, beam_size=config.WHISPER_BEAM_SIZE,
            vad_filter=True, condition_on_previous_text=False,
        )
        return " ".join(
            s.text.strip() for s in segments
            if s.no_speech_prob < config.WHISPER_MAX_NO_SPEECH_PROB and s.avg_logprob > config.WHISPER_MIN_AVG_LOGPROB
        )

    def close(self):
        self._running = False
        self._stream.stop()
        self._stream.close()
        self._thread.join(timeout=1)
