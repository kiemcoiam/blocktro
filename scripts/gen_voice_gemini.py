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

CLIPS = {
    "en": {
        "nice": ("Nice move!", "Say with upbeat, crisp arcade game announcer energy:"),
        "awesome": ("Awesome!", "Say with bright, excited arcade game announcer energy:"),
        "brilliant": ("Brilliant move!", "Say with impressed, energetic game announcer praise:"),
        "combo": ("Sweet combo!", "Say with lively, punchy arcade game announcer hype:"),
        "unstoppable": ("Unstoppable!", "Say with booming, thrilled arcade game announcer excitement:"),
        "godlike": ("Unbelievable!", "Say with jaw-dropping, epic arcade game announcer hype:"),
        "perfection": ("Perfection!", "Say with triumphant, radiant arcade game announcer pride:"),
        "stage_clear": ("Stage clear! Well played!", "Say with celebratory, warm arcade game announcer energy:"),
    },
    "vi": {
        "nice": ("Tuyệt vời!", "Nói bằng giọng bình luận viên game trẻ trung, hào hứng, ngắn gọn:"),
        "awesome": ("Xuất sắc!", "Nói bằng giọng bình luận viên game cực kỳ phấn khích, trong trẻo:"),
        "brilliant": ("Nước đi quá thông minh!", "Nói bằng giọng khen ngợi đầy ấn tượng và hào hứng như bình luận viên game:"),
        "combo": ("Combo quá đẹp!", "Nói bằng giọng sôi động, tràn đầy năng lượng như game arcade:"),
        "unstoppable": ("Không thể cản phá!", "Nói bằng giọng hào hùng, bùng nổ phấn khích như game arcade:"),
        "godlike": ("Quá đỉnh cao!", "Nói bằng giọng thán phục tột độ, sôi nổi như bình luận viên game:"),
        "perfection": ("Hoàn hảo!", "Nói bằng giọng chiến thắng rạng rỡ, dứt khoát:"),
        "stage_clear": ("Qua màn xuất sắc!", "Nói bằng giọng chúc mừng vui tươi, hào hứng:"),
    },
}

GEMINI_MODEL = "gemini-2.5-flash-preview-tts"
GEMINI_VOICES = {"en": "Puck", "vi": "Kore"}
EDGE_VOICES = {"en": "en-US-AndrewMultilingualNeural", "vi": "vi-VN-HoaiMyNeural"}


def master_to_mp3(raw_path: Path, out_mp3: Path, is_pcm24k: bool = False) -> None:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    if is_pcm24k:
        cmd += ["-f", "s16le", "-ar", "24000", "-ac", "1"]
    cmd += [
        "-i", str(raw_path),
        "-af", (
            "silenceremove=start_periods=1:start_silence=0.02:start_threshold=-42dB,"
            "areverse,silenceremove=start_periods=1:start_silence=0.03:start_threshold=-42dB,areverse,"
            "highpass=f=90,equalizer=f=3200:t=q:w=1.2:g=2.5,"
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
            for key, (phrase, direction) in items.items():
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


async def generate_edge(force: bool = False) -> None:
    import edge_tts  # type: ignore

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for lang, items in CLIPS.items():
            voice_name = EDGE_VOICES[lang]
            rate = "+8%" if lang == "en" else "+6%"
            pitch = "+4Hz" if lang == "en" else "+3Hz"
            for key, (phrase, _) in items.items():
                out_mp3 = OUT_DIR / lang / f"{key}.mp3"
                if not force and out_mp3.exists() and out_mp3.stat().st_size > 1000:
                    print(f"[edge-neural] skipped existing {out_mp3.relative_to(ROOT)}")
                    continue
                raw_path = tmp_dir / f"{lang}_{key}.mp3"
                for attempt in range(1, 5):
                    try:
                        comm = edge_tts.Communicate(phrase, voice_name, rate=rate, pitch=pitch)
                        await comm.save(str(raw_path))
                        break
                    except Exception as exc:
                        if attempt == 4:
                            raise
                        await asyncio.sleep(0.8 * attempt)
                        print(f"[edge-neural] retry {attempt} for {lang}/{key}: {exc}")
                master_to_mp3(raw_path, out_mp3, is_pcm24k=False)
                print(f"[edge-neural] generated {out_mp3.relative_to(ROOT)} ({out_mp3.stat().st_size} bytes)")
                await asyncio.sleep(0.35)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate BLOCKTRO AI voice praise clips.")
    parser.add_argument("--edge", action="store_true", help="Use Microsoft Edge Neural TTS instead of Gemini TTS.")
    parser.add_argument("--force", action="store_true", help="Overwrite existing clips.")
    args = parser.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not args.edge and api_key:
        print(f"Using Google AI Studio ({GEMINI_MODEL})...")
        generate_gemini(api_key)
        return 0
    if not args.edge and not api_key:
        print("GEMINI_API_KEY not found in environment. Pass --edge or set GEMINI_API_KEY.", file=sys.stderr)
        return 1

    print("Using Microsoft Neural TTS (edge-tts) + FFmpeg mastering...")
    asyncio.run(generate_edge(force=args.force))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
