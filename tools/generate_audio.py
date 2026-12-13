#!/usr/bin/env python3
"""Generate all pre-recorded voice MP3s for Alphabet Jump using Azure AI Speech.

Reads data/alphabets.js, data/syllables.js and data/characters.js
(relative to the repo root) and writes one MP3 per letter, per syllable,
and one win phrase per character, into assets/audio/<alphabet-code>/.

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
import re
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


def filename_for(text: str) -> str:
    """The on-disk filename for a given letter/syllable/key.

    js/audio.js builds the request URL as
    `assets/audio/<lang>/${encodeURIComponent(key)}.mp3` — browsers send
    that percent-escaped path as-is, and the web server (or Azure Static
    Web Apps) decodes it back to the real, literal filename before
    looking the file up on disk. So the file on disk must be named with
    the raw text (e.g. "М.mp3"), NOT the percent-encoded form
    ("%D0%9C.mp3") — writing the encoded form here was a bug: the server
    would 404 looking for a file whose name has an actual "%" in it.
    """
    return text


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
    path = out_dir / f"{filename_for(filename_key)}.mp3"
    path.write_bytes(audio_bytes)
    print(f"  wrote {path.relative_to(REPO_ROOT)}")


def load_js_data(filename: str):
    """Reads one of the project's data/*.js files (a single
    `window.NAME = {...};` assignment with double-quoted JSON-style
    object/array literals) and returns the parsed value, without needing a
    JS engine."""
    text = (DATA_DIR / filename).read_text(encoding="utf-8")
    match = re.search(r"=\s*(\{.*\}|\[.*\])\s*;?\s*$", text, re.DOTALL)
    if not match:
        raise ValueError(f"Couldn't find a window.X = {{...}}; assignment in {filename}")
    return json.loads(match.group(1))


def main():
    # Letters/syllables printed below are non-ASCII (Cyrillic, etc.); on
    # Windows, stdout defaults to the legacy console codepage, which can't
    # encode them and crashes the print. Force UTF-8 if possible.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass

    key = os.environ.get("AZURE_SPEECH_KEY")
    region = os.environ.get("AZURE_SPEECH_REGION")
    if not key or not region:
        print(
            "ERROR: set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION environment "
            "variables first (never hard-code them here or commit them).",
            file=sys.stderr,
        )
        sys.exit(1)

    alphabets = load_js_data("alphabets.js")
    syllables = load_js_data("syllables.js")
    characters = load_js_data("characters.js")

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

        print(f"[{lang}] win phrases (one per character)...")
        for character in characters:
            name = character.get("names", {}).get(lang, character["name"])
            text = alpha["winPhraseTemplate"].replace("{name}", name)
            try:
                audio = synthesize(text, lang, key, region)
            except urllib.error.HTTPError as e:
                print(f"  FAILED win phrase for '{character['id']}': {e}", file=sys.stderr)
                continue
            write_mp3(out_dir, f"win-{character['id']}", audio)

    print("Done. Remember to also add royalty-free sound effects under assets/sfx/:")
    print("  jump.mp3, correct.mp3, wrong.mp3, wall.mp3, fall.mp3, win.mp3")


if __name__ == "__main__":
    main()
