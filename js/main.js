window.Main = (function () {
  const ALPHABET_ORDER = ["ru", "uk", "en", "hr"];
  const LEVELS = [
    { key: "easy", label: "Лёгкий" },
    { key: "medium", label: "Средний" },
    { key: "hard", label: "Сложный" }
  ];

  let alphabets = null;
  let syllables = null;
  let state = { alphabetCode: "ru", levelKey: "easy", characterId: "anya" };
  const spriteCache = {}; // character id -> processed (background-removed) data URL

  const screens = {};

  function cacheScreens() {
    ["splash", "character", "menu", "game", "win", "gameover"].forEach((name) => {
      screens[name] = document.getElementById("screen-" + name);
    });
  }

  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("active"));
    screens[name].classList.add("active");
  }

  function showMenu() {
    window.Game.stop();
    renderLevelStars();
    showScreen("menu");
  }

  function loadData() {
    // Loaded as plain <script> globals (data/alphabets.js, data/syllables.js),
    // not fetched as JSON, so the game also works opened directly as a file
    // with no local server.
    alphabets = window.ALPHABETS;
    syllables = window.SYLLABLES;
  }

  function starString(n) {
    return "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n);
  }

  function renderAlphabetButtons() {
    const row = document.getElementById("alphabet-buttons");
    row.innerHTML = "";
    ALPHABET_ORDER.forEach((code) => {
      const btn = document.createElement("button");
      btn.className = "choice-button" + (code === state.alphabetCode ? " selected" : "");
      btn.textContent = alphabets[code].name;
      btn.addEventListener("click", () => {
        state.alphabetCode = code;
        renderAlphabetButtons();
        renderLevelStars();
      });
      row.appendChild(btn);
    });
  }

  function renderCharacterButtons() {
    const row = document.getElementById("character-buttons");
    row.innerHTML = "";
    window.CHARACTERS.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "choice-button character-button" + (c.id === state.characterId ? " selected" : "");
      const src = spriteCache[c.id] || c.src;
      btn.innerHTML = `<img class="character-thumb" data-char-id="${c.id}" src="${src}" alt="" /><span>${c.name}</span>`;
      btn.addEventListener("click", () => {
        state.characterId = c.id;
        renderCharacterButtons();
      });
      row.appendChild(btn);
    });
  }

  function applyCharacterSprite() {
    const character = window.CHARACTERS.find((c) => c.id === state.characterId) || window.CHARACTERS[0];
    const src = spriteCache[character.id] || character.src;
    document.querySelectorAll(".girl-sprite-img").forEach((img) => {
      img.src = src;
    });
  }

  function loadCharacterSprites() {
    const jobs = window.CHARACTERS.map((c) =>
      window.CharacterSprite.loadProcessed(c.src).then((dataUrl) => {
        spriteCache[c.id] = dataUrl;
        const thumb = document.querySelector(`.character-thumb[data-char-id="${c.id}"]`);
        if (thumb) thumb.src = dataUrl;
        applyCharacterSprite();
      })
    );
    const catJob = window.CharacterSprite.loadProcessed("assets/img/cat-buba.webp").then((dataUrl) => {
      const catImg = document.getElementById("progress-cat");
      if (catImg) catImg.src = dataUrl;
    });
    // The candy artwork is drawn on the "/" diagonal; rotate it level and
    // trim the white margin so it reads as a horizontal progress strip.
    const candyJob = window.CharacterSprite.loadProcessedRotated("assets/img/candy.webp", 45).then((dataUrl) => {
      const strip = document.getElementById("candy-strip");
      if (strip) strip.style.backgroundImage = `url(${dataUrl})`;
    });
    return Promise.all(jobs.concat([catJob, candyJob]));
  }

  function renderLevelStars() {
    const row = document.getElementById("level-buttons");
    row.innerHTML = "";
    LEVELS.forEach((lvl) => {
      const progress = window.Storage.getProgress(state.alphabetCode, lvl.key);
      const btn = document.createElement("button");
      btn.className = "choice-button" + (lvl.key === state.levelKey ? " selected" : "");
      btn.innerHTML = `<span>${lvl.label}</span><span class="choice-stars">${starString(progress.stars || 0)}</span>`;
      btn.addEventListener("click", () => {
        state.levelKey = lvl.key;
        renderLevelStars();
      });
      row.appendChild(btn);
    });
  }

  function startSelectedGame() {
    showScreen("game");
    applyCharacterSprite();
    window.Game.start({
      alphabetCode: state.alphabetCode,
      alphabetData: alphabets[state.alphabetCode],
      syllableData: syllables[state.alphabetCode],
      levelKey: state.levelKey
    });
  }

  function currentWinPhrase(alphabetCode, alphabetData) {
    const character = window.CHARACTERS.find((c) => c.id === state.characterId) || window.CHARACTERS[0];
    const name = (character.names && character.names[alphabetCode]) || character.name;
    return alphabetData.winPhraseTemplate.replace("{name}", name);
  }

  function onLevelWin({ alphabetCode, alphabetData, stars }) {
    showScreen("win");
    applyCharacterSprite();
    const winPhrase = currentWinPhrase(alphabetCode, alphabetData);
    document.getElementById("win-title").textContent = winPhrase;
    document.getElementById("win-stars").textContent = starString(stars);
    const canvas = document.getElementById("win-canvas");
    window.Effects.start(canvas, window.CONFIG.winFireworksDuration);
    window.AudioManager.speak(alphabetCode, "win-" + state.characterId, winPhrase);
  }

  function onGameOver() {
    showScreen("gameover");
  }

  function wireButtons() {
    document.getElementById("btn-play-splash").addEventListener("click", async () => {
      await window.AudioManager.unlock();
      showScreen("character");
    });

    document.getElementById("btn-character-next").addEventListener("click", showMenu);

    document.getElementById("btn-start-game").addEventListener("click", startSelectedGame);

    document.getElementById("btn-play-again").addEventListener("click", startSelectedGame);
    document.getElementById("btn-to-menu").addEventListener("click", showMenu);

    document.getElementById("btn-retry").addEventListener("click", startSelectedGame);
    document.getElementById("btn-gameover-menu").addEventListener("click", showMenu);

    document.getElementById("btn-back-menu").addEventListener("click", () => showScreen("character"));
    document.getElementById("btn-back-game").addEventListener("click", showMenu);
    document.getElementById("btn-back-win").addEventListener("click", showMenu);
    document.getElementById("btn-back-gameover").addEventListener("click", showMenu);

    const resetBtn = document.getElementById("btn-reset-progress");
    const originalLabel = resetBtn.textContent;
    window.Utils.attachHoldToConfirm(
      resetBtn,
      window.CONFIG.parentHoldMs,
      () => {
        window.Storage.resetAll();
        renderLevelStars();
        resetBtn.textContent = originalLabel;
      },
      () => (resetBtn.textContent = "Удерживайте…"),
      () => (resetBtn.textContent = originalLabel)
    );
  }

  function preventAccidentalGestures() {
    document.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener("gesturestart", (e) => e.preventDefault());
    let lastTouchEnd = 0;
    document.addEventListener(
      "touchend",
      (e) => {
        const now = Date.now();
        if (now - lastTouchEnd <= 300) e.preventDefault();
        lastTouchEnd = now;
      },
      { passive: false }
    );
  }

  function init() {
    cacheScreens();
    preventAccidentalGestures();
    loadData();
    renderAlphabetButtons();
    renderLevelStars();
    renderCharacterButtons();
    wireButtons();
    showScreen("splash");
    loadCharacterSprites();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { showMenu, onLevelWin, onGameOver };
})();
