// Core game loop: renders cubes, handles taps, scoring, and (for Hard)
// the chasing wall. One session per call to start().
window.Game = (function () {
  const el = {};
  let session = null;
  let rafId = null;
  let initialized = false;

  function cacheEls() {
    el.screenGame = document.getElementById("screen-game");
    el.scene = document.getElementById("game-scene");
    el.progressFill = document.getElementById("progress-fill");
    el.lives = document.getElementById("lives");
    el.btnRepeat = document.getElementById("btn-repeat");
    el.btnPause = document.getElementById("btn-pause");
    el.wall = document.getElementById("wall");
    el.girl = document.getElementById("girl");
    el.cubesRow = document.getElementById("cubes-row");
    el.holdHint = document.getElementById("hold-hint");
  }

  function renderHearts(lives, total) {
    el.lives.innerHTML = "";
    if (!total) return;
    for (let i = 0; i < total; i++) {
      const span = document.createElement("span");
      span.className = "heart" + (i < lives ? "" : " lost");
      span.textContent = "❤️";
      el.lives.appendChild(span);
    }
  }

  function renderCubes(options, onTap) {
    el.cubesRow.innerHTML = "";
    options.forEach((value, i) => {
      const btn = document.createElement("button");
      btn.className = "cube";
      btn.style.animationDelay = i * window.CONFIG.anim.cubeRevealStagger + "ms";
      btn.style.background = window.CONFIG.cubeColors[i % window.CONFIG.cubeColors.length];
      btn.textContent = value;
      btn.addEventListener("click", () => onTap(value, btn));
      el.cubesRow.appendChild(btn);
    });
  }

  function speakTarget(prompt) {
    window.AudioManager.speak(session.alphabetCode, prompt.audioKey, prompt.target);
  }

  function preloadNext() {
    const next = session.prompts[session.index + 1];
    if (next) window.AudioManager.preloadVoice(session.alphabetCode, [next.audioKey]);
  }

  function startRound() {
    const prompt = session.prompts[session.index];
    session.locked = false;
    renderCubes(prompt.options, handleTap);
    speakTarget(prompt);
    preloadNext();
    updateProgress();
  }

  function updateProgress() {
    const pct = (session.index / session.prompts.length) * 100;
    el.progressFill.style.width = pct + "%";
  }

  function handleTap(value, cubeEl) {
    if (session.locked) return;
    const prompt = session.prompts[session.index];
    if (value === prompt.target) {
      session.locked = true;
      window.AudioManager.playSfx("correct");
      Array.from(el.cubesRow.children).forEach((c) => {
        if (c !== cubeEl) c.classList.add("cube-gone");
      });
      el.girl.classList.remove("idle");
      el.girl.classList.add("jump");
      window.AudioManager.playSfx("jump");
      if (session.wall) session.wall.onCorrect();

      setTimeout(() => {
        speakTarget(prompt);
        el.girl.classList.remove("jump");
        el.girl.classList.add("idle");
        session.index += 1;
        updateProgress();
        if (session.index >= session.prompts.length) {
          finishWin();
        } else {
          startRound();
        }
      }, window.CONFIG.anim.jumpDuration);
    } else {
      window.AudioManager.playSfx("wrong");
      cubeEl.classList.add("shake-wrong");
      session.mistakes += 1;
      if (session.wall) session.wall.onWrong();
      session.locked = true;
      setTimeout(() => {
        cubeEl.classList.remove("shake-wrong");
        session.locked = false;
        speakTarget(prompt);
      }, window.CONFIG.anim.shakeDuration);
    }
  }

  function computeStarsByMistakes(mistakes) {
    const rule = window.CONFIG.starsByMistakes.find((r) => mistakes <= r.maxMistakes);
    return rule ? rule.stars : 1;
  }

  function finishWin() {
    stopWallLoop();
    const isHard = session.levelKey === "hard";
    const stars = isHard
      ? Math.max(1, session.wall.lives)
      : computeStarsByMistakes(session.mistakes);
    const result = {
      stars,
      mistakes: session.mistakes,
      livesRemaining: isHard ? session.wall.lives : undefined
    };
    window.Storage.saveResult(session.alphabetCode, session.levelKey, result);
    window.Main.onLevelWin({
      alphabetCode: session.alphabetCode,
      alphabetData: session.alphabetData,
      stars
    });
  }

  function triggerFall() {
    session.locked = true;
    window.AudioManager.playSfx("fall");
    el.girl.classList.remove("idle");
    el.girl.classList.add("fall");
    setTimeout(() => {
      const livesLeft = session.wall.loseLifeAndResetWall();
      renderHearts(livesLeft, window.CONFIG.hard.lives);
      el.girl.classList.remove("fall");
      el.girl.classList.add("idle");
      if (livesLeft <= 0) {
        stopWallLoop();
        window.Main.onGameOver();
      } else {
        session.locked = false;
        speakTarget(session.prompts[session.index]);
      }
    }, window.CONFIG.anim.fallDuration);
  }

  function wallLoop(ts) {
    if (!session || !session.wall) return;
    if (session.lastTs == null) session.lastTs = ts;
    const dt = Math.min(0.1, (ts - session.lastTs) / 1000);
    session.lastTs = ts;

    if (!session.locked) {
      const result = session.wall.tick(dt);
      const fraction = session.wall.getFraction();
      const startPct = -12;
      const endPct = 5;
      el.wall.style.left = startPct + (1 - fraction) * (endPct - startPct) + "%";
      if (result.hitWall) {
        triggerFall();
      }
    }
    rafId = requestAnimationFrame(wallLoop);
  }

  function stopWallLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
  }

  function start({ alphabetCode, alphabetData, syllableData, levelKey }) {
    cacheEls();
    el.girl.className = "girl idle";
    el.screenGame.classList.toggle("hard-mode", levelKey === "hard");

    let prompts;
    if (levelKey === "easy") prompts = window.Levels.easy.generate(alphabetData);
    else if (levelKey === "medium") prompts = window.Levels.medium.generate(syllableData);
    else prompts = window.Levels.hard.generate(alphabetData);

    session = {
      alphabetCode,
      alphabetData,
      levelKey,
      prompts,
      index: 0,
      mistakes: 0,
      locked: false,
      wall: levelKey === "hard" ? window.Levels.hard.createWallController() : null,
      lastTs: null
    };

    el.btnRepeat.onclick = () => speakTarget(session.prompts[session.index]);
    if (!initialized) {
      initialized = true;
      window.Utils.attachHoldToConfirm(
        el.btnPause,
        window.CONFIG.parentHoldMs,
        () => {
          stopWallLoop();
          window.Main.showMenu();
        },
        () => el.holdHint.classList.remove("hidden"),
        () => el.holdHint.classList.add("hidden")
      );
    }

    if (session.wall) {
      renderHearts(window.CONFIG.hard.lives, window.CONFIG.hard.lives);
      el.wall.style.left = "-12%";
      stopWallLoop();
      rafId = requestAnimationFrame(wallLoop);
    } else {
      el.lives.innerHTML = "";
    }

    startRound();
  }

  function stop() {
    stopWallLoop();
    session = null;
  }

  return { start, stop };
})();
