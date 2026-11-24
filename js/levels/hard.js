// Hard level: a persistent 5-cube rolling belt, plus a chasing-wall state
// machine. Pure logic, no DOM — game.js renders the belt/wall/hearts each
// frame from this module's state.
window.Levels = window.Levels || {};
window.Levels.hard = {
  // Exactly one of the 5 visible cubes is always the current target.
  // Tapping it correctly removes it from the belt (it becomes her new
  // standing platform — see game.js) and appends one fresh cube on the
  // right, so only one cube ever changes per round instead of the whole
  // group refreshing at once. The sequence of targets still cycles the
  // full alphabet fairly, exactly like Easy.
  createBeltGenerator(alphabetData) {
    const letters = alphabetData.letters;
    const total = window.CONFIG.roundsToWin;
    const cubeCount = window.CONFIG.cubesPerRound.hard;
    const targetSequence = window.Utils.cycleToLength(letters, total);

    function randomLetterExcluding(exclude) {
      const pool = letters.filter((l) => !exclude.has(l));
      const choices = pool.length ? pool : letters;
      return choices[Math.floor(Math.random() * choices.length)];
    }

    function dedupe(preserveIndex) {
      const seen = new Set([belt[preserveIndex]]);
      for (let i = 0; i < belt.length; i++) {
        if (i === preserveIndex) continue;
        if (seen.has(belt[i])) {
          belt[i] = randomLetterExcluding(seen);
        }
        seen.add(belt[i]);
      }
    }

    const belt = [];
    for (let i = 0; i < cubeCount; i++) {
      belt.push(randomLetterExcluding(new Set(belt)));
    }
    let roundIndex = 0;
    const firstSlot = Math.floor(Math.random() * cubeCount);
    belt[firstSlot] = targetSequence[0];
    dedupe(firstSlot);

    function snapshot() {
      const target = targetSequence[roundIndex];
      return { target, audioKey: target, options: belt.slice() };
    }

    return {
      totalRounds: total,
      current() {
        return snapshot();
      },
      peekNextTarget() {
        return roundIndex + 1 < total ? targetSequence[roundIndex + 1] : null;
      },
      // Called after a correct tap at `slotIndex` (its position among the
      // current 5 options): advances to the next round's belt state.
      advance(slotIndex) {
        roundIndex += 1;
        belt.splice(slotIndex, 1);
        belt.push(randomLetterExcluding(new Set(belt)));
        if (roundIndex < total) {
          const slot = Math.floor(Math.random() * cubeCount);
          belt[slot] = targetSequence[roundIndex];
          dedupe(slot);
        }
        return snapshot();
      }
    };
  },

  createWallController() {
    const cfg = window.CONFIG.hard;

    let lives = cfg.lives;
    let secondsPerLetter = cfg.startSecondsPerLetter;
    let distanceUnits = cfg.startDistanceUnits;
    let elapsedPlayMs = 0;

    function creepSpeed() {
      // Units per second. Chosen so that answering at exactly
      // `secondsPerLetter` per prompt keeps the wall at equilibrium:
      // the forward creep over that time equals one correct push-back.
      return cfg.correctPushBackSeconds / secondsPerLetter;
    }

    return {
      get lives() { return lives; },
      get secondsPerLetter() { return secondsPerLetter; },
      getFraction() {
        return Math.max(0, Math.min(1, distanceUnits / cfg.startDistanceUnits));
      },

      tick(dtSeconds) {
        elapsedPlayMs += dtSeconds * 1000;
        const steps = Math.floor(elapsedPlayMs / cfg.speedupIntervalMs);
        secondsPerLetter = Math.max(
          cfg.minSecondsPerLetter,
          cfg.startSecondsPerLetter - steps * cfg.speedupStep
        );
        distanceUnits -= creepSpeed() * dtSeconds;
        if (distanceUnits <= 0) {
          distanceUnits = 0;
          return { hitWall: true };
        }
        return { hitWall: false };
      },

      onCorrect() {
        distanceUnits = Math.min(cfg.startDistanceUnits, distanceUnits + cfg.correctPushBackSeconds);
      },

      onWrong() {
        distanceUnits = Math.max(0, distanceUnits - cfg.wrongPenaltySeconds);
      },

      // Called after the girl falls: consumes a life and resets the wall's
      // distance (but not the speed schedule — the wall keeps getting
      // faster over total play time, per spec).
      loseLifeAndResetWall() {
        lives -= 1;
        distanceUnits = cfg.startDistanceUnits;
        return lives;
      }
    };
  }
};
