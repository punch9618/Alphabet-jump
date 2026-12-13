#!/usr/bin/env python3
"""Generate all pre-recorded voice MP3s for Alphabet Jump using ElevenLabs.

This is an alternative to generate_audio.py (which targets Azure AI
Speech) — same output files, same assets/audio/<lang>/ layout, different
backend. Use whichever TTS provider you prefer; the game doesn't care
which one made the files.

THE PHONICS PROBLEM THIS SCRIPT EXISTS TO SOLVE
------------------------------------------------
Feed any TTS engine a single letter like "М" and it reads the letter's
*name* ("эм"), not its *sound* ("мммм"). That's wrong for a reading-practice
game aimed at a small child — see data/alphabets.js and the open item in
README.md. Plain text tricks fix most of this:

  - Vowels (А, Е, И, О, У, ...): the letter's name already *is* its sound
    in Russian/Ukrainian/Croatian, so they're sent as-is.
  - Continuant consonants (М, Н, Л, Р, С, Ш, Ф, В, З, Ж, Х, ...): these can
    be held as a pure sound, so they're sent *tripled* ("ммм") — most
    neural voices, ElevenLabs included, read a tripled letter as a
    sustained hum/hiss instead of spelling out its name.
  - Stop consonants and affricates (Б, П, Д, Т, Г, К, Ц, Ч, ...): these
    physically cannot be sustained in isolation — a "p" sound doesn't
    exist without a release into silence or a vowel. No TTS engine can be
    asked to say a vowel-less stop consonant. The practical fix used here:
    generate the consonant + a short vowel (e.g. "па"), which TTS *will*
    say clearly and correctly, and you then TRIM THE VOWEL TAIL OFF
    yourself in a free audio editor (Audacity) — see step 5 below. This
    script marks every file that needs this in its final report.

All of this is encoded in the PHONETIC_OVERRIDES table below, per
language. It's a best-effort starting point, not gospel — listen to every
generated letter with the child and adjust the text (or re-record) for
any that sound wrong. Entries in REVIEW_RECOMMENDED are extra
low-confidence (English letter-name-vs-sound mismatches are a much
bigger problem than consonants alone — "A" is read "ay", not the short
phonics "a" — and a few glides/palatals in Ukrainian/Croatian) and
deserve a careful listen before you trust them.

SETUP (do this first)
----------------------
1. Create an account at https://elevenlabs.io and open Settings > API Keys
   to generate a key. Never commit it or paste it into the game's code —
   this script only runs locally/offline to produce static MP3 files.
2. Pick a voice: go to the Voice Library in the ElevenLabs dashboard,
   find one you like (warm, clear, not too fast), and copy its Voice ID
   from the voice's page. Or run this script with --list-voices to print
   every voice available to your account and its ID.
3. (Optional) pick a different voice per language — children's voices
   aren't available in every language on every provider; it's fine to use
   one voice for all four.

USAGE
-----
    ELEVENLABS_API_KEY=xxxxx ELEVENLABS_VOICE_ID=xxxxx \
        python tools/generate_audio_elevenlabs.py

    # Only one language:
    ELEVENLABS_API_KEY=xxxxx ELEVENLABS_VOICE_ID=xxxxx \
        python tools/generate_audio_elevenlabs.py ru

    # Different voice per language (optional, overrides ELEVENLABS_VOICE_ID):
    ELEVENLABS_API_KEY=xxxxx ELEVENLABS_VOICE_ID_RU=xxxxx \
        ELEVENLABS_VOICE_ID_UK=yyyyy python tools/generate_audio_elevenlabs.py

    # List voices available to your account (no generation):
    ELEVENLABS_API_KEY=xxxxx python tools/generate_audio_elevenlabs.py --list-voices

AFTER IT RUNS
-------------
4. Listen to every file under assets/audio/<lang>/, ideally with the
   child — this is the whole point, generic TTS pronunciation guesses are
   not reliable.
5. For every file the script lists under "NEEDS MANUAL TRIM" at the end:
   open it in Audacity (free, audacity.org), look at the waveform, and
   delete everything after the initial consonant burst (keep roughly the
   first 0.1-0.2s, right up to where the vowel sound clearly starts),
   then Export as MP3 over the same file. This is the only reliable way
   to get a clean, vowel-less stop-consonant sound out of any TTS engine.
6. Re-run for just one letter at a time while you tune
   PHONETIC_OVERRIDES — it's cheap, ElevenLabs bills by character count
   and single letters/short words cost almost nothing.
"""
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
AUDIO_DIR = REPO_ROOT / "assets" / "audio"

API_BASE = "https://api.elevenlabs.io/v1"
MODEL_ID = "eleven_multilingual_v2"  # covers ru/uk/en/hr; eleven_turbo_v2_5 also works and is cheaper/faster
REQUEST_DELAY_SECONDS = 0.3  # be gentle with the API / free-tier rate limits

# ---------------------------------------------------------------------------
# Per-letter overrides: what text to actually send to TTS instead of the bare
# letter, so it reads as a *sound* rather than a letter *name*. Tune freely.
# ---------------------------------------------------------------------------
PHONETIC_OVERRIDES = {
    "ru": {
        # Continuants — held as a pure sound.
        "М": "ммм", "Н": "ннн", "Л": "ллл", "Р": "ррр", "С": "ссс",
        "Ш": "шшш", "Щ": "щщщ", "Ф": "ффф", "В": "ввв", "З": "ззз",
        "Ж": "жжж", "Х": "ххх", "Й": "йй",
        # Stops/affricates — consonant+vowel, NEEDS MANUAL TRIM (see header).
        "Б": "ба", "П": "па", "Д": "да", "Т": "та", "Г": "га", "К": "ка",
        "Ц": "ца", "Ч": "ча",
        # Vowels and Ъ/Ь are intentionally absent: vowels are sent as-is
        # (their name already is their sound), Ъ/Ь have letterNames in
        # data/alphabets.js and are spoken as those names instead.
    },
    "uk": {
        "В": "ввв", "Г": "ггг", "Ж": "жжж", "З": "ззз", "Л": "ллл",
        "М": "ммм", "Н": "ннн", "Р": "ррр", "С": "ссс", "Ф": "ффф",
        "Х": "ххх", "Ш": "шшш", "Щ": "щщщ", "Й": "йй",
        "Б": "ба", "Д": "да", "Ґ": "ґа", "К": "ка", "П": "па", "Т": "та",
        "Ц": "ца", "Ч": "ча",
    },
    "en": {
        "F": "fff", "L": "lll", "M": "mmm", "N": "nnn", "R": "rrr",
        "S": "sss", "V": "vvv", "Z": "zzz", "H": "hhh",
        "B": "ba", "C": "ka", "D": "da", "G": "ga", "J": "ja", "K": "ka",
        "P": "pa", "Q": "kwa", "T": "ta", "X": "ks",
        # Low-confidence guesses — English letter *names* don't match their
        # phonics *sounds* even for vowels (unlike ru/uk/hr), so these are
        # much shakier than the consonant overrides above. Expect to
        # rewrite these after listening.
        "A": "ah", "E": "eh", "I": "ih", "O": "ah", "U": "uh",
        "W": "wuh", "Y": "yuh",
    },
    "hr": {
        "F": "fff", "H": "hhh", "L": "lll", "M": "mmm", "N": "nnn",
        "R": "rrr", "S": "sss", "Š": "ššš", "V": "vvv", "Z": "zzz",
        "Ž": "žžž", "J": "jj",
        "B": "ba", "D": "da", "G": "ga", "K": "ka", "P": "pa", "T": "ta",
        "C": "ca", "Č": "ča", "Ć": "ća", "Dž": "dža", "Đ": "đa",
        # Low confidence — palatal consonants without a direct Latin
        # doubling convention; listen closely.
        "Lj": "ljlj", "Nj": "njnj",
    },
}

# Letters sent as a consonant+vowel syllable above and so need the vowel
# tail trimmed off by hand afterward (see header, step 5).
NEEDS_TRIM = {
    "ru": {"Б", "П", "Д", "Т", "Г", "К", "Ц", "Ч"},
    "uk": {"Б", "Д", "Ґ", "К", "П", "Т", "Ц", "Ч"},
    "en": {"B", "C", "D", "G", "J", "K", "P", "Q", "T"},
    "hr": {"B", "C", "Č", "Ć", "D", "Dž", "Đ", "G", "K", "P", "T"},
}

# Extra low-confidence entries worth a careful listen even though they
# aren't in NEEDS_TRIM (glides, palatals, English vowel-name mismatches).
REVIEW_RECOMMENDED = {
    "ru": {"Й"},
    "uk": {"Й"},
    "en": {"A", "E", "I", "O", "U", "W", "X", "Y"},
    "hr": {"J", "Lj", "Nj"},
}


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


def synthesize(text: str, voice_id: str, api_key: str) -> bytes:
    url = f"{API_BASE}/text-to-speech/{voice_id}"
    body = json.dumps({
        "text": text,
        "model_id": MODEL_ID,
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.75,
            "use_speaker_boost": True,
        },
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
            "User-Agent": "alphabet-jump-audio-generator",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def list_voices(api_key: str):
    req = urllib.request.Request(
        f"{API_BASE}/voices",
        headers={"xi-api-key": api_key, "User-Agent": "alphabet-jump-audio-generator"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read())
    print(f"{'Voice ID':<24} Name")
    print("-" * 50)
    for v in data.get("voices", []):
        print(f"{v['voice_id']:<24} {v['name']}")


def write_mp3(out_dir: pathlib.Path, filename_key: str, audio_bytes: bytes):
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{filename_for(filename_key)}.mp3"
    path.write_bytes(audio_bytes)
    print(f"  wrote {path.relative_to(REPO_ROOT)}")
    return path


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

    api_key = os.environ.get("ELEVENLABS_API_KEY")
    if not api_key:
        print(
            "ERROR: set ELEVENLABS_API_KEY first (never hard-code it here or commit it).",
            file=sys.stderr,
        )
        sys.exit(1)

    if "--list-voices" in sys.argv:
        list_voices(api_key)
        return

    default_voice = os.environ.get("ELEVENLABS_VOICE_ID")
    voice_by_lang = {
        "ru": os.environ.get("ELEVENLABS_VOICE_ID_RU", default_voice),
        "uk": os.environ.get("ELEVENLABS_VOICE_ID_UK", default_voice),
        "en": os.environ.get("ELEVENLABS_VOICE_ID_EN", default_voice),
        "hr": os.environ.get("ELEVENLABS_VOICE_ID_HR", default_voice),
    }
    if not any(voice_by_lang.values()):
        print(
            "ERROR: set ELEVENLABS_VOICE_ID (or a per-language "
            "ELEVENLABS_VOICE_ID_RU/_UK/_EN/_HR). Run with --list-voices "
            "to see what's available to your account.",
            file=sys.stderr,
        )
        sys.exit(1)

    alphabets = load_js_data("alphabets.js")
    syllables = load_js_data("syllables.js")
    characters = load_js_data("characters.js")

    only_lang = next((a for a in sys.argv[1:] if not a.startswith("--")), None)
    trim_needed = []  # (path,) list for the final report

    for lang, alpha in alphabets.items():
        if only_lang and lang != only_lang:
            continue
        voice_id = voice_by_lang.get(lang)
        if not voice_id:
            print(f"[{lang}] SKIPPED — no voice id set for this language", file=sys.stderr)
            continue

        out_dir = AUDIO_DIR / lang
        overrides = PHONETIC_OVERRIDES.get(lang, {})
        needs_trim = NEEDS_TRIM.get(lang, set())
        review = REVIEW_RECOMMENDED.get(lang, set())
        letter_names = alpha.get("letterNames", {})

        print(f"[{lang}] letters...")
        for letter in alpha["letters"]:
            # Ъ/Ь (and anything else with an explicit letterName) have no
            # sound of their own — speak the name, same as generate_audio.py.
            text = letter_names.get(letter) or overrides.get(letter, letter)
            try:
                audio = synthesize(text, voice_id, api_key)
            except urllib.error.HTTPError as e:
                print(f"  FAILED '{letter}' ({text!r}): {e}", file=sys.stderr)
                continue
            path = write_mp3(out_dir, letter, audio)
            if letter in needs_trim:
                trim_needed.append(path)
            if letter in review:
                print(f"    (low confidence — review by ear: sent {text!r} for '{letter}')")
            time.sleep(REQUEST_DELAY_SECONDS)

        if lang in syllables:
            print(f"[{lang}] syllables...")
            for syll in syllables[lang]["direct"] + syllables[lang]["reverse"]:
                try:
                    audio = synthesize(syll, voice_id, api_key)
                except urllib.error.HTTPError as e:
                    print(f"  FAILED '{syll}': {e}", file=sys.stderr)
                    continue
                write_mp3(out_dir, syll, audio)
                time.sleep(REQUEST_DELAY_SECONDS)

        print(f"[{lang}] win phrases (one per character)...")
        for character in characters:
            name = character.get("names", {}).get(lang, character["name"])
            text = alpha["winPhraseTemplate"].replace("{name}", name)
            try:
                audio = synthesize(text, voice_id, api_key)
            except urllib.error.HTTPError as e:
                print(f"  FAILED win phrase for '{character['id']}': {e}", file=sys.stderr)
                continue
            write_mp3(out_dir, f"win-{character['id']}", audio)
            time.sleep(REQUEST_DELAY_SECONDS)

    print("\nDone. Remember to also add royalty-free sound effects under assets/sfx/:")
    print("  jump.mp3, correct.mp3, wrong.mp3, wall.mp3, fall.mp3, win.mp3")

    if trim_needed:
        print(f"\nNEEDS MANUAL TRIM ({len(trim_needed)} files) — these were generated as a")
        print("consonant+vowel syllable; open each in Audacity and cut the vowel tail")
        print("(keep roughly the first 0.1-0.2s). See the script's header, step 5.")
        for path in trim_needed:
            print(f"  {path.relative_to(REPO_ROOT)}")


if __name__ == "__main__":
    main()
