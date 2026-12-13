# Алфавит-прыжки (Alphabet Jump)

A browser game for Аня: jump across lettered/syllable cubes to practice
reading. Static HTML/CSS/vanilla JS, no backend, no build step.

## Status: playable prototype

Everything in the spec is implemented **except** real recorded audio and
the live Azure deployment, which both need accounts/keys only the project
owner has:

- **Voice & TTS**: the game currently speaks every prompt with the
  browser's built-in `speechSynthesis` (see `js/audio.js`). This is a
  stand-in only — the spec explicitly wants identical-everywhere
  pre-recorded MP3s. Run `tools/generate_audio.py` (Azure AI Speech) or
  `tools/generate_audio_elevenlabs.py` (ElevenLabs — see that script's own
  header for full setup/usage, including how it makes single letters say
  their *sound* rather than their *name*, e.g. "ммм" not "эм") to generate
  the real files; the game will automatically prefer a real MP3 over the
  speech-synthesis fallback as soon as one exists at
  `assets/audio/<lang>/<slug>.mp3`.
- **Sound effects** (jump, correct, wrong, wall, fall, win fanfare):
  currently a tiny synthesized beep per effect (see `BEEP_FALLBACKS` in
  `js/audio.js`). Drop royalty-free MP3s into `assets/sfx/` named
  `jump.mp3`, `correct.mp3`, `wrong.mp3`, `wall.mp3`, `fall.mp3`, `win.mp3`
  to replace them — same "real file wins" auto-fallback.
- **Azure Static Web Apps deployment**: not yet set up. Push this folder
  to a (private, recommended — it includes a personal photo) GitHub repo,
  then create a Static Web App in the Azure Portal (Free plan) pointing at
  it with "App location" = `/` and no build step. Azure will generate the
  GitHub Actions workflow for you on first connect.

## Try it locally

Just double-click `index.html` to open it in a browser — no server
needed. (Game data lives in `data/alphabets.js` / `data/syllables.js` as
plain `<script>`-loaded globals specifically so this works with no local
server; an earlier version used `fetch()` on `.json` files, which
browsers silently block under `file://` and makes every button look
unresponsive.) You can still serve it with any static file server if you
prefer, e.g.:

```powershell
python -m http.server 8080
```

Then visit `http://localhost:8080/`.

## Project structure

See `index.html` / `js/` / `data/` / `assets/` — matches the structure in
the spec. Key tunables live in `js/config.js` (round counts, cube counts,
star thresholds, and all Hard-level wall-speed constants).

## Assumptions made while building (confirm / adjust as needed)

1. **Letters spoken as sounds, not names** (spec default), except Ъ and
   Ь(/uk Ь), which use their name — see `letterNames` in
   `data/alphabets.js`. Generic TTS voices often still say the letter's
   *name* rather than its phoneme; review the generated audio with Аня
   and adjust (see the note in `tools/generate_audio.py`).
2. **Win phrases** for uk/en/hr are the spec's own "assumption, to
   confirm" text, unchanged — see `data/alphabets.js`.
3. **Syllable lists** (`data/syllables.js`): Russian and Ukrainian use
   standard primer (букварь) CV/VC syllables. English and Croatian lists
   are a reasonable first pass (common consonant+vowel blends) rather
   than linguistically curated sets — worth a native-speaker pass before
   relying on them.
4. **Hard-level wall tuning**: tuned faster/more competitive than the
   spec's original defaults per live feedback ("the wall was too slow") —
   current values (4.0s start, 1.2s/30s step, 1.2s cap, bigger wrong-tap
   penalty) still need real playtesting with Аня to get exactly right —
   all of it is in one place, `CONFIG.hard` in `js/config.js`.
5. **Access protection**: not yet decided — the deployed link will rely
   on an unguessable URL + `robots.txt`/`noindex` for now. Azure Static
   Web Apps' free-plan built-in auth (GitHub/Microsoft login with
   invitations) is the next step if that's not enough.
6. **Splash image**: used the illustrated reference image you provided
   directly as `assets/img/splash.jpg` (already stylised rather than a
   raw photo, which is friendlier for the "don't get indexed" privacy
   requirement).
7. **Character art**: the girl sprite is now your actual reference
   illustration (`assets/img/girl.webp`), not a redrawn SVG. Its white
   background is stripped to transparent at runtime via a flood-fill
   (`js/character-sprite.js`) rather than a pre-edited second asset —
   simplest path that needed no image-editing tool. Since it's a single
   static pose, all animations (idle bob, jump, fall, win bounce) are
   whole-sprite transforms; there's no per-limb animation (no separate
   arm-wave) anymore.
8. **Hard level is a true rolling belt**: 5 cubes are always visible;
   tapping the correct one removes just that one (she stands on it, it
   becomes her platform), appends one fresh cube on the right, and the
   other 4 survive and shift left — see `createBeltGenerator` in
   `js/levels/hard.js` and `settleHardRound` in `js/game.js`. The upcoming
   target can land on any of the 5 slots (including a surviving cube,
   whose letter then silently changes) so the sequence still cycles the
   alphabet fairly and distractor-matching stays by sound, not position.
9. **Pause vs. exit**: Pause now actually pauses (freezes the wall/timers
   behind a "Продолжить" overlay) and every screen has a plain back arrow
   (top-left, no press-and-hold) that returns straight to the menu — the
   original spec's "press-and-hold Pause to exit" was replaced per
   feedback that the hold was uncomfortable. "Сбросить прогресс" on the
   menu still requires a hold, since wiping saved stars is harder to
   undo than leaving a level.
10. **Character select**: a new screen between splash and menu lets the
    child pick Аня / Сашка / Лідія (`data/characters.js`), each the
    owner's own reference art with its background removed the same way
    as Аня's originally was. The choice is kept only in memory for the
    session (not saved to `localStorage`) — easy to add if it should
    persist across visits.
11. **Progress bar**: restyled as a candy strip with a cat (Buba) riding
    the fill boundary (`#progress-cat` in `index.html`, styling in
    `css/styles.css`). Same percentage-of-40 logic as before — only the
    skin changed, in `updateProgress()` in `js/game.js`.
    The candy artwork is drawn on a diagonal; `.candy-strip-img` rotates
    it level with a plain CSS `transform` (native resolution, no canvas
    resampling — an earlier canvas-rotate-and-stretch attempt looked
    muddy). The `29.3deg`/`896x1190px` values are specific to
    `assets/img/candy.webp`'s actual content — they were computed, not
    guessed, from the pixel centroid and principal axis of its non-white
    pixels (see the one-off analysis script in this project's history if
    the art is ever swapped: sample every other pixel, find non-white
    ones, centroid = mean (x,y), angle = principal axis of their
    covariance matrix).

### A note on caching while iterating

Every `<script>`/`<link>` tag has a `?v=8` query string. Browsers (and
Azure's static-file serving) can cache JS/CSS aggressively; without a
cache-buster, a code change can silently not show up for a returning
browser (this bit us once during testing — looked exactly like a "stuck"
game, but it was just a stale cached `game.js`). Bump every `?v=` number
when you deploy a change and want to make sure it's not served stale.

## What's not done yet

- Real MP3 voice + sound effects (see above).
- Azure deployment + GitHub Actions workflow.
- Native-speaker review of the en/hr syllable lists.
- Real playtesting/tuning of the Hard level's wall speed with Аня.
