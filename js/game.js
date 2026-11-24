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

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Pixel offset from the girl to a cube's TOP face, so the jump lands her
  // standing on top of the tapped cube (feet on its top edge) instead of
  // sunk into its center.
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

  // Hard level only: after landing on a cube at (startDx, startDy), she and
  // the whole cube strip ride left together at a constant speed — a real
  // conveyor, not a slide transition — until the used cubes are well off
  // screen, then both snap back to their resting spot (invisible at that
  // point) and the next round's cubes are rendered.
  function conveyorAdvance(startDx, startDy) {
    return new Promise((resolve) => {
      const distance = el.scene.clientWidth * 1.4;
      const duration = window.CONFIG.hard.conveyorDurationMs;
      const startTime = performance.now();

      function frame(now) {
        const t = Math.min(1, (now - startTime) / duration);
        const driftX = -distance * t;
        el.cubesRow.style.transition = "none";
        el.cubesRow.style.transform = `translateX(${driftX}px)`;
        el.girl.style.transform = `translate(${startDx + driftX}px, ${startDy}px) rotate(0deg)`;
        if (t < 1) {
          requestAnimationFrame(frame);
        } else {
          el.cubesRow.style.transform = "translateX(0px)";
          el.girl.style.transform = "translate(0px, 0px) rotate(0deg)";
          resolve();
        }
      }
      requestAnimationFrame(frame);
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

  async function handleTap(value, cubeEl) {
    if (session.locked) return;
    const prompt = session.prompts[session.index];
    if (value === prompt.target) {
      session.locked = true;
      window.AudioManager.playSfx("correct");
      Array.from(el.cubesRow.children).forEach((c) => {
        if (c !== cubeEl) c.classList.add("cube-gone");
      });
      window.AudioManager.playSfx("jump");
      if (session.wall) session.wall.onCorrect();

      const isHard = session.levelKey === "hard";
      const { dx, dy } = computeOffset(el.girl, cubeEl);
      el.girl.classList.remove("idle");
      await jumpTo(dx, dy, window.CONFIG.anim.jumpOutDuration);
      el.girl.style.transform = `translate(${dx}px, ${dy}px) rotate(0deg)`;
      speakTarget(prompt);
      await wait(window.CONFIG.anim.jumpStandPause);

      session.index += 1;
      updateProgress();
      const levelFinished = session.index >= session.prompts.length;

      if (isHard && !levelFinished) {
        await conveyorAdvance(dx, dy);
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
    el.girl.style.transform = "";
    el.cubesRow.style.transform = "";
    el.cubesRow.style.transition = "";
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
