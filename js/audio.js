// Plays pre-generated MP3 voice lines and sound effects.
//
// IMPORTANT (prototype status): real MP3s are generated offline by
// tools/generate_audio.py using Azure AI Speech, which needs an API key
// the game must never ship with. Until those files exist under
// assets/audio/<lang>/ and assets/sfx/, this module falls back to the
// browser's built-in speechSynthesis so the game is still fully playable
// for development and testing. Swap in real MP3s before shipping —
// speechSynthesis quality/voice varies by device and was explicitly
// ruled out for production in the spec.
window.AudioManager = (function () {
  const sfxCache = {};
  const voiceCache = {};
  let unlocked = false;
  let currentVoiceAudio = null;

  function slug(text) {
    return encodeURIComponent(text);
  }

  function tryLoadAudio(url) {
    return new Promise((resolve) => {
      const a = new Audio();
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok ? a : null);
      };
      a.addEventListener("canplaythrough", () => finish(true), { once: true });
      a.addEventListener("error", () => finish(false), { once: true });
      a.src = url;
      a.load();
      // Some browsers never fire canplaythrough for cached/short files; time out generously.
      setTimeout(() => finish(a.readyState >= 3), 1500);
    });
  }

  function speakWithBrowserTTS(text, lang) {
    return new Promise((resolve) => {
      if (!window.speechSynthesis) {
        resolve();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.rate = 0.9;
        u.onend = () => resolve();
        u.onerror = () => resolve();
        window.speechSynthesis.speak(u);
      } catch (e) {
        resolve();
      }
    });
  }

  const BCP47 = { ru: "ru-RU", uk: "uk-UA", en: "en-US", hr: "hr-HR" };

  async function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch (e) {
      // Ignore — some browsers don't need this, others will just rely on
      // the user gesture already in progress.
    }
  }

  async function getVoiceClip(alphabet, key) {
    const cacheKey = alphabet + "|" + key;
    if (voiceCache[cacheKey] !== undefined) return voiceCache[cacheKey];
    const url = `assets/audio/${alphabet}/${slug(key)}.mp3`;
    const clip = await tryLoadAudio(url);
    voiceCache[cacheKey] = clip;
    return clip;
  }

  async function preloadVoice(alphabet, keys) {
    await Promise.all(keys.map((k) => getVoiceClip(alphabet, k)));
  }

  async function speak(alphabet, key, fallbackText) {
    const clip = await getVoiceClip(alphabet, key);
    if (currentVoiceAudio) {
      currentVoiceAudio.pause();
    }
    if (clip) {
      currentVoiceAudio = clip;
      clip.currentTime = 0;
      await clip.play().catch(() => {});
    } else {
      await speakWithBrowserTTS(fallbackText || key, BCP47[alphabet] || "ru-RU");
    }
  }

  async function getSfxClip(name) {
    if (sfxCache[name] !== undefined) return sfxCache[name];
    const url = `assets/sfx/${name}.mp3`;
    const clip = await tryLoadAudio(url);
    sfxCache[name] = clip;
    return clip;
  }

  // Tiny WebAudio beep used only when a real sfx file isn't present yet.
  function beep(freq, durationMs, type) {
    try {
      const ctx =
        window.__ajAudioCtx ||
        (window.__ajAudioCtx = new (window.AudioContext || window.webkitAudioContext)());
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch (e) {
      /* no-op */
    }
  }

  const BEEP_FALLBACKS = {
    jump: () => beep(520, 150, "triangle"),
    correct: () => beep(880, 180, "sine"),
    wrong: () => beep(180, 220, "sawtooth"),
    wall: () => beep(300, 120, "square"),
    fall: () => beep(140, 400, "sawtooth"),
    win: () => beep(1046, 400, "sine")
  };

  async function playSfx(name) {
    const clip = await getSfxClip(name);
    if (clip) {
      try {
        clip.currentTime = 0;
        await clip.play();
        return;
      } catch (e) {
        /* fall through to beep */
      }
    }
    if (BEEP_FALLBACKS[name]) BEEP_FALLBACKS[name]();
  }

  return { unlock, speak, preloadVoice, playSfx };
})();
