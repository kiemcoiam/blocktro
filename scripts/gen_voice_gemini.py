#!/usr/bin/env python3
"""
Generate 16 studio-mastered bilingual (EN / VI) AI game announcer voice clips for BLOCKTRO.

Usage:
  1) Google AI Studio — Gemini 2.5 Flash Preview TTS (best emotional game announcer acting):
       $env:GEMINI_API_KEY = "YOUR_KEY"
       python scripts/gen_voice_gemini.py

  2) Offline-friendly Microsoft Neural TTS fallback (no API key needed, requires `pip install edge-tts`):
       python scripts/gen_voice_gemini.py --edge
"""

import argparse
import asyncio
import base64
import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio" / "voice"

# Format: key -> (phrase, gemini_direction, edge_rate, pitch_factor)
CLIPS = {
    "en": {
        "nice": ("Ooh, nice move!", "Say with delighted, surprised arcade announcer spark:", "+6%", 1.02),
        "combo": ("Whoa! Sweet combo!", "Say with rising-pitch, hyped arcade announcer excitement:", "+8%", 1.035),
        "awesome": ("Whoa! Awesome clear!", "Say with genuinely amazed, energetic game announcer awe:", "+9%", 1.045),
        "brilliant": ("Oh! Brilliant move!", "Say with impressed, astonished game announcer admiration:", "+8%", 1.04),
        "unstoppable": ("Unbelievable! Unstoppable!", "Say with soaring, thrilled arcade announcer hype:", "+10%", 1.055),
        "godlike": ("Oh my gosh! Incredible!", "Say with jaw-dropping, breathless awe like an esports caster:", "+10%", 1.065),
        "perfection": ("Whoa! Pure perfection!", "Say with radiant, astonished triumph:", "+8%", 1.055),
        "stage_clear": ("Yes! Stage clear!", "Say with punchy, joyful celebration:", "+7%", 1.03),
    },
    "vi": {
        "nice": ("Ồ! Hay quá!", "Nói với giọng ngạc nhiên thích thú, trong trẻo, ngắn gọn:", "+5%", 1.02),
        "combo": ("Woa! Combo quá đẹp!", "Nói với giọng trầm trồ phấn khích, đẩy tông cao dần:", "+7%", 1.035),
        "awesome": ("Ôi trời ơi! Quá xuất sắc!", "Nói với giọng kinh ngạc đầy hào hứng như bình luận viên game:", "+8%", 1.045),
        "brilliant": ("Woa! Nước đi quá thông minh!", "Nói với giọng trầm trồ thán phục, sáng bừng ngạc nhiên:", "+7%", 1.04),
        "unstoppable": ("Đỉnh thật sự! Không thể cản phá!", "Nói với giọng bùng nổ phấn khích, đẩy cao trào:", "+9%", 1.055),
        "godlike": ("Trời ơi! Quá đỉnh cao!", "Nói với giọng sửng sốt trầm trồ tột độ như bình luận viên esports:", "+9%", 1.065),
        "perfection": ("Woa! Hoàn hảo tuyệt đối!", "Nói với giọng trầm trồ vỡ òa chiến thắng rạng rỡ:", "+7%", 1.055),
        "stage_clear": ("Tuyệt vời! Qua màn quá đỉnh!", "Nói với giọng chúc mừng vui tươi rạng rỡ:", "+6%", 1.03),
    },
}

GEMINI_MODEL = "gemini-2.5-flash-preview-tts"
GEMINI_VOICES = {"en": "Puck", "vi": "Kore"}
EDGE_VOICES = {"en": "en-US-GuyNeural", "vi": "vi-VN-HoaiMyNeural"}


def master_to_mp3(raw_path: Path, out_mp3: Path, is_pcm24k: bool = False, pitch_factor: float = 1.0) -> None:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    if is_pcm24k:
        cmd += ["-f", "s16le", "-ar", "24000", "-ac", "1"]
    pitch_chain = (
        f"aresample=24000,asetrate={int(round(24000 * pitch_factor))},aresample=24000,atempo={1.0 / pitch_factor:.4f},"
        if abs(pitch_factor - 1.0) > 0.002
        else ""
    )
    cmd += [
        "-i", str(raw_path),
        "-af", (
            f"{pitch_chain}"
            "silenceremove=start_periods=1:start_silence=0.02:start_threshold=-42dB,"
            "areverse,silenceremove=start_periods=1:start_silence=0.03:start_threshold=-42dB,areverse,"
            "highpass=f=90,equalizer=f=3200:t=q:w=1.2:g=2.8,"
            "acompressor=threshold=-16dB:ratio=3:attack=5:release=60,"
            "loudnorm=I=-14:TP=-1.5:LRA=7"
        ),
        "-codec:a", "libmp3lame", "-b:a", "64k", "-ac", "1", "-ar", "24000",
        str(out_mp3),
    ]
    subprocess.run(cmd, check=True)


def generate_gemini(api_key: str) -> None:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={api_key}"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for lang, items in CLIPS.items():
            voice_name = GEMINI_VOICES[lang]
            for key, (phrase, direction, _rate, _pitch) in items.items():
                payload = {
                    "contents": [{"parts": [{"text": f"{direction} \"{phrase}\""}]}],
                    "generationConfig": {
                        "responseModalities": ["AUDIO"],
                        "speechConfig": {
                            "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}
                        },
                    },
                }
                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=45) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                part = body["candidates"][0]["content"]["parts"][0]["inlineData"]
                raw_bytes = base64.b64decode(part["data"])
                mime = part.get("mimeType", "")
                raw_path = tmp_dir / f"{lang}_{key}.pcm"
                raw_path.write_bytes(raw_bytes)
                out_mp3 = OUT_DIR / lang / f"{key}.mp3"
                master_to_mp3(raw_path, out_mp3, is_pcm24k=("L16" in mime or "pcm" in mime.lower()))
                print(f"[gemini] generated {out_mp3.relative_to(ROOT)} ({out_mp3.stat().st_size} bytes)")


async def generate_edge(force: bool = False, only_targets: set[str] | None = None) -> None:
    import edge_tts  # type: ignore

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for lang, items in CLIPS.items():
            voice_name = EDGE_VOICES[lang]
            for key, (phrase, _direction, rate, pitch_factor) in items.items():
                if only_targets and f"{lang}/{key}" not in only_targets:
                    continue
                out_mp3 = OUT_DIR / lang / f"{key}.mp3"
                if not force and not only_targets and out_mp3.exists() and out_mp3.stat().st_size > 1000:
                    print(f"[edge-neural] skipped existing {out_mp3.relative_to(ROOT)}")
                    continue
                raw_path = tmp_dir / f"{lang}_{key}.mp3"
                for attempt in range(1, 9):
                    try:
                        comm = edge_tts.Communicate(phrase, voice_name, rate=rate)
                        await comm.save(str(raw_path))
                        break
                    except Exception as exc:
                        if attempt == 8:
                            raise
                        await asyncio.sleep(1.5 * attempt)
                        print(f"[edge-neural] retry {attempt} for {lang}/{key}: {exc}")
                master_to_mp3(raw_path, out_mp3, is_pcm24k=False, pitch_factor=pitch_factor)
                print(f"[edge-neural] generated {out_mp3.relative_to(ROOT)} ({out_mp3.stat().st_size} bytes)")
                await asyncio.sleep(1.0)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate BLOCKTRO AI voice praise clips.")
    parser.add_argument("--edge", action="store_true", help="Use Microsoft Edge Neural TTS instead of Gemini TTS.")
    parser.add_argument("--force", action="store_true", help="Overwrite existing clips.")
    parser.add_argument("--only", default="", help="Comma-separated lang/key targets (e.g. vi/unstoppable,vi/godlike).")
    args = parser.parse_args()
    only_targets = {s.strip() for s in args.only.split(",") if s.strip()} or None

    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not args.edge and api_key:
        print(f"Using Google AI Studio ({GEMINI_MODEL})...")
        generate_gemini(api_key)
        return 0
    if not args.edge and not api_key:
        print("GEMINI_API_KEY not found in environment. Pass --edge or set GEMINI_API_KEY.", file=sys.stderr)
        return 1

    print("Using Microsoft Neural TTS (edge-tts) + FFmpeg mastering...")
    asyncio.run(generate_edge(force=args.force, only_targets=only_targets))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
