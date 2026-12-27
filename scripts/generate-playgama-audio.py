"""Generate Bloomies' Playgama audio assets (original synth-rendered music + SFX).

Playgama audio rule 3.3.2 requires music and sound effects to be shipped as
compressed audio files (ogg/mp3); procedural Web Audio playback is rejected.
This script renders original, royalty-free loops/SFX with numpy and encodes
them to MP3 with FFmpeg into playgama/audio/.

Usage:
    python scripts/generate-playgama-audio.py
"""

from __future__ import annotations

import math
import os
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "playgama", "audio")

FFMPEG_CANDIDATES = [
    os.environ.get("FFMPEG_BIN", ""),
    r"C:\Users\USMANI\AppData\Local\Programs\Python\Python312\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v9.0.2.exe",
]


def find_ffmpeg() -> str:
    for cand in FFMPEG_CANDIDATES:
        if cand and os.path.exists(cand):
            return cand
    found = shutil.which("ffmpeg")
    if found:
        return found
    raise SystemExit("ffmpeg not found; set FFMPEG_BIN")


def midi_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(round(dur * SR))) / SR


def attack_env(t: np.ndarray, attack: float = 0.004) -> np.ndarray:
    return np.clip(t / max(attack, 1e-4), 0.0, 1.0)


# --------------------------------------------------------------------------
# Instruments (return mono arrays)
# --------------------------------------------------------------------------

def kalimba(freq: float, dur: float = 1.5, decay: float = 0.42) -> np.ndarray:
    t = t_axis(dur)
    env = attack_env(t) * np.exp(-t / decay)
    sig = (
        np.sin(2 * np.pi * freq * t)
        + 0.34 * np.sin(2 * np.pi * 2.0 * freq * t) * np.exp(-t * 5.0)
        + 0.12 * np.sin(2 * np.pi * 3.01 * freq * t) * np.exp(-t * 9.0)
        + 0.05 * np.sin(2 * np.pi * 5.42 * freq * t) * np.exp(-t * 22.0)
    )
    tail = np.clip((dur - t) / 0.03, 0.0, 1.0)
    return (sig * env * tail).astype(np.float64)


def bell(freq: float, dur: float = 1.8, decay: float = 0.55) -> np.ndarray:
    t = t_axis(dur)
    env = attack_env(t, 0.002) * np.exp(-t / decay)
    sig = (
        np.sin(2 * np.pi * freq * t) * 0.7
        + 0.34 * np.sin(2 * np.pi * 2.0 * freq * t) * np.exp(-t * 2.5)
        + 0.22 * np.sin(2 * np.pi * 2.76 * freq * t) * np.exp(-t * 4.0)
        + 0.10 * np.sin(2 * np.pi * 5.4 * freq * t) * np.exp(-t * 8.0)
    )
    tail = np.clip((dur - t) / 0.05, 0.0, 1.0)
    return (sig * env * tail).astype(np.float64)


def pad_tone(freq: float, dur: float, detune_cents: float, attack: float = 0.7, release: float = 0.9) -> np.ndarray:
    t = t_axis(dur)
    f = freq * (2.0 ** (detune_cents / 1200.0))
    # gentle vibrato / drift for a warm analog feel
    drift = 1.0 + 0.0012 * np.sin(2 * np.pi * 0.21 * t + freq)
    phase = 2 * np.pi * np.cumsum(f * drift) / SR
    sig = (
        np.sin(phase)
        + 0.28 * np.sin(2 * phase)
        + 0.09 * np.sin(3 * phase)
    )
    env = np.clip(t / attack, 0.0, 1.0) ** 1.5
    rel = np.clip((dur - t) / release, 0.0, 1.0) ** 1.5
    return (sig * env * rel).astype(np.float64)


def bass_tone(freq: float, dur: float = 1.1, decay: float = 0.55) -> np.ndarray:
    t = t_axis(dur)
    env = attack_env(t, 0.012) * np.exp(-t / decay)
    sig = np.sin(2 * np.pi * freq * t) + 0.22 * np.sin(2 * np.pi * 2 * freq * t) + 0.06 * np.sin(2 * np.pi * 3 * freq * t)
    tail = np.clip((dur - t) / 0.04, 0.0, 1.0)
    return (sig * env * tail).astype(np.float64)


def shaker(dur: float = 0.09, decay: float = 0.022, seed: int = 3) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = t_axis(dur)
    noise = rng.standard_normal(len(t))
    # simple high-pass: difference of noise
    hp = np.concatenate(([0.0], np.diff(noise)))
    env = attack_env(t, 0.003) * np.exp(-t / decay)
    return (hp * env * 0.5).astype(np.float64)


# --------------------------------------------------------------------------
# Loop helpers (wrap tails around the loop boundary for a seamless loop)
# --------------------------------------------------------------------------

def add_wrapped(buf: np.ndarray, start: float, sig: np.ndarray, gain: float, pan: float = 0.0) -> None:
    n = buf.shape[1]
    start_i = int(round(start * SR))
    idx = (start_i + np.arange(len(sig))) % n
    # equal-power pan, pan in [-1, 1]
    ang = (pan + 1.0) * math.pi / 4.0
    gl, gr = math.cos(ang) * gain, math.sin(ang) * gain
    np.add.at(buf[0], idx, sig * gl)
    np.add.at(buf[1], idx, sig * gr)


def add_wrapped_mono(buf: np.ndarray, start: float, sig: np.ndarray, gain: float = 1.0) -> None:
    n = len(buf)
    start_i = int(round(start * SR))
    idx = (start_i + np.arange(len(sig))) % n
    np.add.at(buf, idx, sig * gain)


# --------------------------------------------------------------------------
# Background music: "Garden Morning" (90 bpm, 12 bars = 32 s seamless loop)
# --------------------------------------------------------------------------

def build_bgm() -> np.ndarray:
    bpm = 90.0
    beat = 60.0 / bpm            # 0.666667 s
    bar = 4 * beat               # 2.666667 s
    bars = 12
    loop = bar * bars            # 32.0 s
    n = int(round(loop * SR))
    buf = np.zeros((2, n), dtype=np.float64)

    # Chord progression: C - Am - F - G (root, chord tones, pad voicing)
    chords = [
        # root midi, chord tones (midi)
        (36, [48, 55, 60, 64]),   # C:  C3 G3 C4 E4
        (33, [45, 52, 57, 60]),   # Am: A2 E3 A3 C4
        (29, [41, 48, 53, 57]),   # F:  F2 F3 C4 A4 -> keep warm: [41, 53, 57, 60]
        (31, [43, 50, 55, 59]),   # G:  G2 D3 G3 B3
    ]
    chords[2] = (29, [41, 53, 57, 60])  # F2 F3 A3 C4

    # ---- Pad layer ----
    for b in range(bars):
        root, tones = chords[b % 4]
        t0 = b * bar
        for i, m in enumerate(tones):
            f = midi_hz(m)
            dur = bar + 0.9
            g = 0.075 if i < 3 else 0.06
            # Two slightly detuned voices panned left/right for width
            add_wrapped(buf, t0, pad_tone(f, dur, -5.0, attack=0.75, release=1.0), g, pan=-0.55)
            add_wrapped(buf, t0, pad_tone(f, dur, +5.0, attack=0.75, release=1.0), g, pan=+0.55)

    # ---- Bass layer ----
    for b in range(bars):
        root, _ = chords[b % 4]
        f = midi_hz(root)
        t0 = b * bar
        add_wrapped(buf, t0, bass_tone(f, 1.15, 0.6), 0.20)
        add_wrapped(buf, t0 + 2 * beat, bass_tone(f, 0.95, 0.45), 0.13)
        # soft pickup on the "and" of beat 4 every other bar
        if b % 2 == 1:
            add_wrapped(buf, t0 + 3.5 * beat, bass_tone(f, 0.5, 0.25), 0.08)

    # ---- Shaker layer ----
    for b in range(bars):
        t0 = b * bar
        for step in range(8):
            when = t0 + step * 0.5 * beat
            accent = 0.85 if step % 2 == 1 else 0.45
            add_wrapped(buf, when, shaker(seed=100 + b * 8 + step), 0.035 * accent, pan=0.3 if step % 2 else -0.25)

    # ---- Melody (kalimba) ----
    # Each bar: list of (eighth_index 0..7, midi, velocity)
    melody_bars = [
        [(0, 76, 1.0), (1, 79, 0.8), (2, 81, 0.95), (3, 79, 0.7), (5, 76, 0.85)],
        [(0, 81, 0.95), (1, 84, 0.85), (2, 81, 0.75), (3, 79, 0.7), (4, 76, 0.9)],
        [(0, 81, 0.9), (1, 79, 0.75), (2, 76, 0.85), (3, 74, 0.7), (5, 72, 0.85)],
        [(0, 74, 0.85), (1, 76, 0.8), (2, 79, 0.9), (4, 81, 0.8), (5, 79, 0.75)],
        [(0, 79, 0.95), (1, 84, 0.9), (2, 88, 1.0), (3, 84, 0.8), (4, 81, 0.8), (6, 79, 0.75)],
        [(0, 81, 0.95), (1, 84, 0.85), (2, 81, 0.75), (4, 79, 0.8), (5, 76, 0.85)],
        [(0, 81, 0.9), (1, 84, 0.9), (2, 81, 0.75), (3, 79, 0.7), (4, 76, 0.8), (5, 74, 0.75)],
        [(0, 74, 0.85), (1, 79, 0.85), (2, 81, 0.9), (3, 79, 0.75), (5, 74, 0.7), (6, 76, 0.8)],
        [(0, 88, 0.9), (1, 84, 0.85), (2, 79, 0.8), (3, 81, 0.85), (4, 79, 0.75), (5, 76, 0.9)],
        [(0, 84, 0.9), (1, 81, 0.8), (2, 76, 0.8), (4, 79, 0.75), (5, 81, 0.85)],
        [(0, 84, 0.9), (1, 81, 0.8), (2, 79, 0.75), (3, 76, 0.8), (4, 74, 0.7), (5, 72, 0.85)],
        [(0, 74, 0.8), (1, 79, 0.8), (3, 81, 0.8), (4, 79, 0.7)],
    ]

    for b, notes in enumerate(melody_bars):
        t0 = b * bar
        for step, midi, vel in notes:
            when = t0 + step * 0.5 * beat + 0.004 * (step % 2)
            f = midi_hz(midi)
            pan = -0.22 + 0.44 * ((step * 37 + b * 11) % 7) / 6.0
            add_wrapped(buf, when, kalimba(f, 1.6, 0.5), 0.185 * vel, pan=pan)
            # soft octave-below body for warmth on downbeats
            if step == 0:
                add_wrapped(buf, when, kalimba(f / 2, 1.8, 0.65), 0.075 * vel, pan=-pan * 0.5)

    # Sparkle bells on cycle 2 & 3 downbeats
    for b in (4, 5, 6, 7, 8, 9, 10, 11):
        if b in (5, 7, 9, 11):
            _, tones = chords[b % 4]
            top = midi_hz(tones[-1] + 24 if tones[-1] < 70 else tones[-1] + 12)
            add_wrapped(buf, b * bar + 0.5 * beat, bell(top, 1.8, 0.6), 0.06, pan=0.35)
            add_wrapped(buf, b * bar + 2.5 * beat, bell(top * 1.5, 1.4, 0.45), 0.04, pan=-0.35)

    # ---- Master: gentle high-pass DC blocker, soft saturation, normalize ----
    for ch in range(2):
        x = buf[ch]
        # DC blocker
        x = x - np.mean(x)
        buf[ch] = x
    peak = np.max(np.abs(buf))
    buf *= 0.86 / max(peak, 1e-9)
    # soft knee saturation to keep it cozy
    buf = np.tanh(buf * 1.25) / np.tanh(1.25)
    buf *= 0.82 / max(np.max(np.abs(buf)), 1e-9)
    return buf


# --------------------------------------------------------------------------
# SFX
# --------------------------------------------------------------------------

def to_stereo(mono: np.ndarray, pan: float = 0.0) -> np.ndarray:
    ang = (pan + 1.0) * math.pi / 4.0
    return np.stack([mono * math.cos(ang), mono * math.sin(ang)], axis=0)


def fade_tail(sig: np.ndarray, tail: float = 0.02) -> np.ndarray:
    n = int(tail * SR)
    if sig.shape[-1] > n:
        ramp = np.linspace(1.0, 0.0, n)
        sig[..., -n:] *= ramp
    return sig


def build_drop() -> np.ndarray:
    # soft wooden "thock" with tiny airy click
    dur = 0.16
    t = t_axis(dur)
    body_f = 150.0 + 160.0 * np.exp(-t / 0.025)
    phase = 2 * np.pi * np.cumsum(body_f) / SR
    body = np.sin(phase) * np.exp(-t / 0.05) * attack_env(t, 0.002)
    knock = np.sin(2 * np.pi * 520.0 * t) * np.exp(-t / 0.012) * 0.35
    rng = np.random.default_rng(7)
    air = rng.standard_normal(len(t)) * np.exp(-t / 0.006) * 0.12
    sig = (body + knock + air) * 0.9
    return fade_tail(to_stereo(sig), 0.03)


def build_merge() -> np.ndarray:
    # bright two-note marimba/bell chime (E5 -> B5) with a sparkle layer
    dur = 0.5
    t = t_axis(dur)
    out = np.zeros_like(t)
    for start, midi, gain, dec in ((0.0, 76, 0.85, 0.16), (0.085, 83, 0.75, 0.2)):
        tt = t - start
        m = tt >= 0
        local = np.where(m, tt, 0.0)
        f = midi_hz(midi)
        env = attack_env(local, 0.003) * np.exp(-local / dec) * m
        sig = np.sin(2 * np.pi * f * local) + 0.4 * np.sin(2 * np.pi * 2 * f * local) * np.exp(-local * 12) + 0.16 * np.sin(2 * np.pi * 4.0 * f * local) * np.exp(-local * 26)
        out += gain * sig * env
    # airy shimmer
    shim = np.sin(2 * np.pi * midi_hz(95) * t) * np.exp(-t / 0.07) * attack_env(t, 0.02) * 0.12
    out += shim
    out = np.tanh(out * 0.9) * 0.9
    return fade_tail(to_stereo(out), 0.04)


def build_golden() -> np.ndarray:
    # celebratory arpeggio (C6 E6 G6 C7) with bell shimmer
    dur = 1.25
    out = np.zeros((2, int(round(dur * SR))))
    for i, (midi, when) in enumerate(((84, 0.0), (88, 0.09), (91, 0.18), (96, 0.27), (100, 0.4))):
        f = midi_hz(midi)
        b = bell(f, dur - when, 0.5 if i < 3 else 0.65)
        start = int(when * SR)
        end = min(start + len(b), out.shape[1])
        seg = b[: end - start]
        pan = -0.45 + 0.9 * (i / 4.0)
        ang = (pan + 1.0) * math.pi / 4.0
        out[0, start:end] += seg * math.cos(ang) * 0.42
        out[1, start:end] += seg * math.sin(ang) * 0.42
        k = kalimba(f, min(1.0, dur - when), 0.3)
        kend = min(start + len(k), out.shape[1])
        out[0, start:kend] += k[: kend - start] * 0.2
        out[1, start:kend] += k[: kend - start] * 0.2
    out = np.tanh(out * 0.9) * 0.92
    return fade_tail(out, 0.08)


def build_powerup() -> np.ndarray:
    # rising "whoosh + sparkle" for Rain / Bee / Sunshine power-ups
    dur = 0.62
    out = np.zeros((2, int(round(dur * SR))))
    # rising sweep
    t = t_axis(dur)
    f = 300.0 * (2.0 ** (1.6 * np.clip(t / 0.36, 0, 1)))
    phase = 2 * np.pi * np.cumsum(f) / SR
    sweep = (np.sin(phase) + 0.3 * np.sin(2 * phase)) * np.clip(t / 0.03, 0, 1) * np.exp(-np.maximum(t - 0.36, 0) / 0.09) * 0.22
    out[0] += sweep
    out[1] += sweep
    # sparkle notes (G5 B5 D6 G6)
    for i, (midi, when) in enumerate(((79, 0.06), (83, 0.15), (86, 0.24), (91, 0.34))):
        k = kalimba(midi_hz(midi), min(0.5, dur - when), 0.22)
        start = int(when * SR)
        end = min(start + len(k), out.shape[1])
        seg = k[: end - start]
        pan = -0.4 + 0.27 * i
        ang = (pan + 1.0) * math.pi / 4.0
        out[0, start:end] += seg * math.cos(ang) * 0.4
        out[1, start:end] += seg * math.sin(ang) * 0.4
    out = np.tanh(out) * 0.9
    return fade_tail(out, 0.06)


def build_gameover() -> np.ndarray:
    # gentle descending kalimba phrase (G4 E4 C4 G3) with a soft pad swell
    dur = 1.7
    out = np.zeros((2, int(round(dur * SR))))
    for i, (midi, when) in enumerate(((67, 0.0), (64, 0.19), (60, 0.38), (55, 0.58))):
        k = kalimba(midi_hz(midi), dur - when, 0.5 if i < 3 else 0.75)
        start = int(when * SR)
        end = min(start + len(k), out.shape[1])
        seg = k[: end - start] * 0.36
        pan = 0.25 - 0.16 * i
        ang = (pan + 1.0) * math.pi / 4.0
        out[0, start:end] += seg * math.cos(ang) * 1.3
        out[1, start:end] += seg * math.sin(ang) * 1.3
    # low warm pad under the phrase
    for det, ch in ((-4.0, 0), (4.0, 1)):
        p = pad_tone(midi_hz(48), dur, det, attack=0.25, release=0.7) * 0.11
        out[ch, : len(p)] += p[: out.shape[1]]
    out = np.tanh(out * 0.9) * 0.9
    return fade_tail(out, 0.1)


def build_click() -> np.ndarray:
    dur = 0.06
    t = t_axis(dur)
    env = attack_env(t, 0.0015) * np.exp(-t / 0.012)
    sig = (np.sin(2 * np.pi * 880.0 * t) + 0.3 * np.sin(2 * np.pi * 1320.0 * t)) * env * 0.55
    return fade_tail(to_stereo(sig), 0.02)


# --------------------------------------------------------------------------
# WAV / MP3 output
# --------------------------------------------------------------------------

def write_wav(path: str, audio: np.ndarray) -> None:
    # audio shape (channels, samples) float in [-1, 1]
    channels, samples = audio.shape
    data = np.clip(audio.T, -1.0, 1.0)
    pcm = (data * 32767.0).astype("<i2")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def encode_mp3(ffmpeg: str, wav_path: str, mp3_path: str, bitrate: str) -> None:
    cmd = [
        ffmpeg, "-y", "-loglevel", "error", "-i", wav_path,
        "-codec:a", "libmp3lame", "-b:a", bitrate, "-ar", str(SR), "-ac", "2",
        "-map_metadata", "-1", "-id3v2_version", "0",
        mp3_path,
    ]
    subprocess.run(cmd, check=True)


def main() -> None:
    ffmpeg = find_ffmpeg()
    os.makedirs(OUT_DIR, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="bloomies-audio-")
    try:
        print("Rendering background music (32 s seamless loop)...")
        bgm = build_bgm()
        tracks = [
            ("bgm", bgm, "160k"),
            ("sfx-drop", build_drop(), "128k"),
            ("sfx-merge", build_merge(), "128k"),
            ("sfx-golden", build_golden(), "160k"),
            ("sfx-powerup", build_powerup(), "128k"),
            ("sfx-gameover", build_gameover(), "128k"),
            ("sfx-click", build_click(), "128k"),
        ]
        for name, audio, bitrate in tracks:
            wav_path = os.path.join(tmp, f"{name}.wav")
            mp3_path = os.path.join(OUT_DIR, f"{name}.mp3")
            write_wav(wav_path, audio)
            encode_mp3(ffmpeg, wav_path, mp3_path, bitrate)
            peak = float(np.max(np.abs(audio)))
            dur = audio.shape[1] / SR
            size_kb = os.path.getsize(mp3_path) / 1024.0
            print(f"  {name + '.mp3':<18} {dur:5.2f}s  peak {peak:.2f}  {size_kb:6.1f} KB")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
