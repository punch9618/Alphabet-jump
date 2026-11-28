// Core game loop: renders cubes, handles taps, scoring, pause, and (for
// Hard) the rolling cube belt + chasing wall. One session per call to
// start().
window.Game = (function () {
  const el = {};
  let session = null;
  let rafId = null;
  let initialized = false;

  function cacheEls() {
    el.screenGame = document.getElementById("screen-game");
    el.scene = document.getElementById("game-scene");
    el.progressFill = document.getElementById("progress-fill");
    el.progressCat = document.getElementById("progress-cat");
    el.lives = document.getElementById("lives");
    el.btnRepeat = document.getElementById("btn-repeat");
    el.btnPause = document.getElementById("btn-pause");
    el.btnResume = document.getElementById("btn-resume");
    el.pauseOverlay = document.getElementById("pause-overlay");
    el.wall = document.getElementById("wall");
    el.girl = document.getElementById("girl");
    el.cubesRow = document.getElementById("cubes-row");
    el.stanceCube = document.getElementById("stance-cube");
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

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Pixel offset from the girl to a target's TOP face, so the jump lands
  // her standing on top of it (feet on its top edge) instead of sunk into
  // its center.
  function computeOffset(fromEl, toEl) {
    const a = fromEl.getBoundingClientRect();
    const b = toEl.getBoundingClientRect();
    return {
      dx: b.left + b.width / 2 - (a.left + a.width / 2),
      dy: b.top - a.bottom
    };
  }

  // Plays a transform animation on the girl via the Web Animations API
  // (so the arc can use a per-tap dx/dy instead of fixed CSS keyframes),
  // then releases it so the CSS idle-bob animation can resume normally.
  function playGirlAnimation(keyframes, duration, easing) {
    const anim = el.girl.animate(keyframes, { duration, easing, fill: "forwards" });
    return anim.finished.then(
      () => anim.cancel(),
      () => anim.cancel()
    );
  }

  function jumpTo(dx, dy, duration) {
    return playGirlAnimation(
      [
        { transform: "translate(0px, 0px) rotate(0deg)" },
        { transform: `translate(${dx * 0.35}px, ${dy - 70}px) rotate(-8deg)`, offset: 0.35 },
        { transform: `translate(${dx * 0.75}px, ${dy - 20}px) rotate(6deg)`, offset: 0.7 },
        { transform: `translate(${dx}px, ${dy}px) rotate(0deg)` }
      ],
      duration,
      "ease-out"
    );
  }

  function jumpBack(dx, dy, duration) {
    return playGirlAnimation(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(0deg)` },
        { transform: `translate(${dx * 0.65}px, ${dy - 50}px) rotate(6deg)`, offset: 0.3 },
        { transform: `translate(${dx * 0.25}px, ${dy - 60}px) rotate(-6deg)`, offset: 0.65 },
        { transform: "translate(0px, 0px) rotate(0deg)" }
      ],
      duration,
      "ease-in-out"
    );
  }

  // The cube she's currently standing on (if any) drops away. It's a
  // disposable visual clone of the stance cube, so the real #stance-cube
  // element is immediately free to be reused for the next arrival.
  function ejectOldStance() {
    if (el.stanceCube.classList.contains("hidden")) return;
    const ghost = el.stanceCube.cloneNode(true);
    ghost.id = "";
    ghost.classList.remove("hidden");
    ghost.classList.add("cube-fall");
    ghost.style.transform = el.stanceCube.style.transform || "";
    el.scene.appendChild(ghost);
    window.AudioManager.playSfx("fall");
    setTimeout(() => ghost.remove(), window.CONFIG.anim.cubeFallDuration + 50);
  }

  // Hard level only: the tapped cube (and the girl riding it) travel from
  // the tap position back to the fixed stance spot, the 4 unused cubes
  // FLIP-shift left to close the gap, and a fresh cube slides in on the
  // right — a real rolling belt, one cube changes at a time.
  async function settleHardRound(tappedCubeEl, tappedIndex, dx, dy) {
    const next = session.hardBelt.advance(tappedIndex);

    ejectOldStance();

    // Measure the stance slot's natural resting rect.
    el.stanceCube.style.transition = "none";
    el.stanceCube.style.transform = "translate(0px, 0px)";
    el.stanceCube.classList.remove("hidden");
    const stanceRestRect = el.stanceCube.getBoundingClientRect();

    const tappedRect = tappedCubeEl.getBoundingClientRect();
    const offsetX = tappedRect.left - stanceRestRect.left;
    const offsetY = tappedRect.top - stanceRestRect.top;

    el.stanceCube.style.background = tappedCubeEl.style.background;
    el.stanceCube.textContent = tappedCubeEl.textContent;
    el.stanceCube.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
    void el.stanceCube.offsetWidth; // force reflow before transitioning
    tappedCubeEl.remove();

    // FLIP the 4 surviving cubes into their new slots; the 5th (brand new)
    // cube keeps its normal cubeIn fade-in.
    const survivorRectsBefore = Array.from(el.cubesRow.children).map((c) => c.getBoundingClientRect());
    renderCubes(next.options, handleTap);
    const newChildren = Array.from(el.cubesRow.children);
    survivorRectsBefore.forEach((oldRect, i) => {
      const cubeEl = newChildren[i];
      const newRect = cubeEl.getBoundingClientRect();
      const flipDx = oldRect.left - newRect.left;
      const flipDy = oldRect.top - newRect.top;
      cubeEl.style.animation = "none";
      cubeEl.style.transition = "none";
      cubeEl.style.opacity = "1";
      cubeEl.style.transform = `translate(${flipDx}px, ${flipDy}px)`;
      void cubeEl.offsetWidth;
      cubeEl.style.transition = `transform ${window.CONFIG.anim.stanceRideDuration}ms ease`;
      cubeEl.style.transform = "translate(0px, 0px)";
    });

    // Girl's clean (untransformed) rect, to compute precisely where she
    // needs to end up standing on the stance cube's top face.
    const savedGirlTransform = el.girl.style.transform;
    el.girl.style.transform = "translate(0px, 0px)";
    const baseGirlRect = el.girl.getBoundingClientRect();
    el.girl.style.transform = savedGirlTransform;
    const finalDx = stanceRestRect.left + stanceRestRect.width / 2 - (baseGirlRect.left + baseGirlRect.width / 2);
    const finalDy = stanceRestRect.top - baseGirlRect.bottom;

    el.stanceCube.style.transition = `transform ${window.CONFIG.anim.stanceRideDuration}ms ease`;
    el.stanceCube.style.transform = "translate(0px, 0px)";

    await playGirlAnimation(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(0deg)` },
        { transform: `translate(${finalDx}px, ${finalDy}px) rotate(0deg)` }
      ],
      window.CONFIG.anim.stanceRideDuration,
      "ease"
    );
    el.girl.style.transform = `translate(${finalDx}px, ${finalDy}px) rotate(0deg)`;
  }

  function currentPrompt() {
    return session.levelKey === "hard" ? session.hardBelt.current() : session.prompts[session.index];
  }

  function speakTarget(prompt) {
    window.AudioManager.speak(session.alphabetCode, prompt.audioKey, prompt.target);
  }

  function preloadNext() {
    let nextKey = null;
    if (session.levelKey === "hard") {
      nextKey = session.hardBelt.peekNextTarget();
    } else {
      const next = session.prompts[session.index + 1];
      nextKey = next ? next.audioKey : null;
    }
    if (nextKey) window.AudioManager.preloadVoice(session.alphabetCode, [nextKey]);
  }

  function startRound() {
    const prompt = currentPrompt();
    session.locked = false;
    renderCubes(prompt.options, handleTap);
    speakTarget(prompt);
    preloadNext();
    updateProgress();
  }

  function updateProgress() {
    const pct = (session.index / window.CONFIG.roundsToWin) * 100;
    el.progressFill.style.width = pct + "%";
    el.progressCat.style.left = pct + "%";
  }

  async function handleTap(value, cubeEl) {
    if (session.locked || session.paused) return;
    const prompt = currentPrompt();
    if (value === prompt.target) {
      session.locked = true;
      window.AudioManager.playSfx("correct");
      const isHard = session.levelKey === "hard";
      const tappedIndex = Array.from(el.cubesRow.children).indexOf(cubeEl);
      if (!isHard) {
        Array.from(el.cubesRow.children).forEach((c) => {
          if (c !== cubeEl) c.classList.add("cube-gone");
        });
      }
      window.AudioManager.playSfx("jump");
      if (session.wall) session.wall.onCorrect();

      const { dx, dy } = computeOffset(el.girl, cubeEl);
      el.girl.classList.remove("idle");
      await jumpTo(dx, dy, window.CONFIG.anim.jumpOutDuration);
      el.girl.style.transform = `translate(${dx}px, ${dy}px) rotate(0deg)`;
      speakTarget(prompt);
      await wait(window.CONFIG.anim.jumpStandPause);

      session.index += 1;
      updateProgress();
      const levelFinished = session.index >= window.CONFIG.roundsToWin;

      if (isHard && !levelFinished) {
        await settleHardRound(cubeEl, tappedIndex, dx, dy);
        el.girl.classList.add("idle");
      } else {
        await jumpBack(dx, dy, window.CONFIG.anim.jumpBackDuration);
        el.girl.classList.add("idle");
      }

      if (levelFinished) {
        finishWin();
      } else {
        startRound();
      }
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
      el.girl.style.transform = "translate(0px, 0px) rotate(0deg)";
      if (livesLeft <= 0) {
        stopWallLoop();
        window.Main.onGameOver();
      } else {
        session.locked = false;
        speakTarget(currentPrompt());
      }
    }, window.CONFIG.anim.fallDuration);
  }

  function wallLoop(ts) {
    if (!session || !session.wall) return;
    if (session.lastTs == null) session.lastTs = ts;
    const dt = Math.min(0.1, (ts - session.lastTs) / 1000);
    session.lastTs = ts;

    if (!session.locked && !session.paused) {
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

  function setPaused(paused) {
    if (!session) return;
    session.paused = paused;
    el.pauseOverlay.classList.toggle("hidden", !paused);
  }

  function start({ alphabetCode, alphabetData, syllableData, levelKey }) {
    cacheEls();
    el.girl.className = "girl idle";
    el.girl.style.transform = "";
    el.stanceCube.classList.add("hidden");
    el.stanceCube.style.transform = "";
    el.stanceCube.style.transition = "";
    el.pauseOverlay.classList.add("hidden");
    el.screenGame.classList.toggle("hard-mode", levelKey === "hard");

    session = {
      alphabetCode,
      alphabetData,
      levelKey,
      prompts: null,
      hardBelt: null,
      index: 0,
      mistakes: 0,
      locked: false,
      paused: false,
      wall: levelKey === "hard" ? window.Levels.hard.createWallController() : null,
      lastTs: null
    };

    if (levelKey === "easy") session.prompts = window.Levels.easy.generate(alphabetData);
    else if (levelKey === "medium") session.prompts = window.Levels.medium.generate(syllableData);
    else session.hardBelt = window.Levels.hard.createBeltGenerator(alphabetData);

    el.btnRepeat.onclick = () => speakTarget(currentPrompt());
    if (!initialized) {
      initialized = true;
      el.btnPause.addEventListener("click", () => setPaused(true));
      el.btnResume.addEventListener("click", () => setPaused(false));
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
