// Hard level: reuses Easy's letter prompts (window.Levels.easy.generate) and
// adds a chasing-wall state machine. Pure logic, no DOM — game.js renders
// the wall position and hearts each frame from this controller's state.
window.Levels = window.Levels || {};
window.Levels.hard = {
  generate(alphabetData) {
    return window.Levels.easy.generate(alphabetData);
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
