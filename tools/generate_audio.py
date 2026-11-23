#!/usr/bin/env python3
"""Generate all pre-recorded voice MP3s for Alphabet Jump using Azure AI Speech.

Reads data/alphabets.json and data/syllables.json (relative to the repo
root) and writes one MP3 per letter, per syllable, and the win phrase, into
assets/audio/<alphabet-code>/.

Usage:
    AZURE_SPEECH_KEY=xxxxx AZURE_SPEECH_REGION=westeurope \
        python tools/generate_audio.py

Never commit AZURE_SPEECH_KEY, and never ship it to the browser — this
script only runs locally/offline to produce static MP3 files.

Voice per language (change here if you want a different one; see
https://learn.microsoft.com/azure/ai-services/speech-service/language-support
for the full neural voice list):
"""
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
AUDIO_DIR = REPO_ROOT / "assets" / "audio"

VOICE_BY_LANG = {
    "ru": "ru-RU-SvetlanaNeural",
    "uk": "uk-UA-PolinaNeural",
    "en": "en-US-AnaNeural",       # a bright, child-friendly US English voice
    "hr": "hr-HR-GabrijelaNeural",
}

LOCALE_BY_LANG = {
    "ru": "ru-RU",
    "uk": "uk-UA",
    "en": "en-US",
    "hr": "hr-HR",
}

OUTPUT_FORMAT = "audio-24khz-96kbitrate-mono-mp3"


def slug(text: str) -> str:
    """Must match the encodeURIComponent() scheme used by js/audio.js."""
    from urllib.parse import quote
    return quote(text, safe="")


def synthesize(text: str, lang: str, key: str, region: str) -> bytes:
    voice = VOICE_BY_LANG[lang]
    locale = LOCALE_BY_LANG[lang]
    ssml = (
        f'<speak version="1.0" xml:lang="{locale}">'
        f'<voice name="{voice}">{escape_ssml(text)}</voice>'
        f"</speak>"
    )
    url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
    req = urllib.request.Request(
        url,
        data=ssml.encode("utf-8"),
        method="POST",
        headers={
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": OUTPUT_FORMAT,
            "User-Agent": "alphabet-jump-audio-generator",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def escape_ssml(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def write_mp3(out_dir: pathlib.Path, filename_key: str, audio_bytes: bytes):
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{slug(filename_key)}.mp3"
    path.write_bytes(audio_bytes)
    print(f"  wrote {path.relative_to(REPO_ROOT)}")


def main():
    key = os.environ.get("AZURE_SPEECH_KEY")
    region = os.environ.get("AZURE_SPEECH_REGION")
    if not key or not region:
        print(
            "ERROR: set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION environment "
            "variables first (never hard-code them here or commit them).",
            file=sys.stderr,
        )
        sys.exit(1)

    alphabets = json.loads((DATA_DIR / "alphabets.json").read_text(encoding="utf-8"))
    syllables = json.loads((DATA_DIR / "syllables.json").read_text(encoding="utf-8"))

    only_lang = sys.argv[1] if len(sys.argv) > 1 else None

    for lang, alpha in alphabets.items():
        if only_lang and lang != only_lang:
            continue
        out_dir = AUDIO_DIR / lang
        print(f"[{lang}] letters...")
        letter_names = alpha.get("letterNames", {})
        for letter in alpha["letters"]:
            # Letters are spoken as their reading-practice sound where
            # possible; letters with no sound of their own (e.g. Ъ, Ь) use
            # their name instead. NOTE: generic neural TTS voices will
            # often read a single letter as its *name*, not its phoneme —
            # review the generated files with the child and consider SSML
            # <phoneme> tags or manual re-recording for ones that don't
            # sound right (see spec Open Decision #1).
            text = letter_names.get(letter, letter)
            try:
                audio = synthesize(text, lang, key, region)
            except urllib.error.HTTPError as e:
                print(f"  FAILED '{letter}': {e}", file=sys.stderr)
                continue
            write_mp3(out_dir, letter, audio)

        if lang in syllables:
            print(f"[{lang}] syllables...")
            for syll in syllables[lang]["direct"] + syllables[lang]["reverse"]:
                try:
                    audio = synthesize(syll, lang, key, region)
                except urllib.error.HTTPError as e:
                    print(f"  FAILED '{syll}': {e}", file=sys.stderr)
                    continue
                write_mp3(out_dir, syll, audio)

        print(f"[{lang}] win phrase...")
        try:
            audio = synthesize(alpha["winPhrase"], lang, key, region)
            write_mp3(out_dir, "win", audio)
        except urllib.error.HTTPError as e:
            print(f"  FAILED win phrase: {e}", file=sys.stderr)

    print("Done. Remember to also add royalty-free sound effects under assets/sfx/:")
    print("  jump.mp3, correct.mp3, wrong.mp3, wall.mp3, fall.mp3, win.mp3")


if __name__ == "__main__":
    main()
