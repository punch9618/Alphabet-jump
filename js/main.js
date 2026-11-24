window.Main = (function () {
  const ALPHABET_ORDER = ["ru", "uk", "en", "hr"];
  const LEVELS = [
    { key: "easy", label: "Лёгкий" },
    { key: "medium", label: "Средний" },
    { key: "hard", label: "Сложный" }
  ];

  let alphabets = null;
  let syllables = null;
  let state = { alphabetCode: "ru", levelKey: "easy" };

  const screens = {};

  function cacheScreens() {
    ["splash", "menu", "game", "win", "gameover"].forEach((name) => {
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
    window.Game.start({
      alphabetCode: state.alphabetCode,
      alphabetData: alphabets[state.alphabetCode],
      syllableData: syllables[state.alphabetCode],
      levelKey: state.levelKey
    });
  }

  function onLevelWin({ alphabetCode, alphabetData, stars }) {
    showScreen("win");
    document.getElementById("win-title").textContent = alphabetData.winPhrase;
    document.getElementById("win-stars").textContent = starString(stars);
    const canvas = document.getElementById("win-canvas");
    window.Effects.start(canvas, window.CONFIG.winFireworksDuration);
    window.AudioManager.speak(alphabetCode, "win", alphabetData.winPhrase);
  }

  function onGameOver() {
    showScreen("gameover");
  }

  function wireButtons() {
    document.getElementById("btn-play-splash").addEventListener("click", async () => {
      await window.AudioManager.unlock();
      showMenu();
    });

    document.getElementById("btn-start-game").addEventListener("click", startSelectedGame);

    document.getElementById("btn-play-again").addEventListener("click", startSelectedGame);
    document.getElementById("btn-to-menu").addEventListener("click", showMenu);

    document.getElementById("btn-retry").addEventListener("click", startSelectedGame);
    document.getElementById("btn-gameover-menu").addEventListener("click", showMenu);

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

  function loadCharacterSprite() {
    window.CharacterSprite.loadProcessed("assets/img/girl.webp").then((dataUrl) => {
      document.querySelectorAll(".girl-sprite-img").forEach((img) => {
        img.src = dataUrl;
      });
    });
  }

  function init() {
    cacheScreens();
    preventAccidentalGestures();
    loadData();
    loadCharacterSprite();
    renderAlphabetButtons();
    renderLevelStars();
    wireButtons();
    showScreen("splash");
  }

  document.addEventListener("DOMContentLoaded", init);

  return { showMenu, onLevelWin, onGameOver };
})();
