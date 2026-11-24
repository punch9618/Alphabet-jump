// All tunable game constants live here so gameplay can be adjusted without touching logic.
window.CONFIG = {
  playerName: "Аня",

  // How many correct answers are needed to win a level.
  roundsToWin: 40,

  // Cubes shown on screen per round, per level.
  cubesPerRound: {
    easy: 4,
    medium: 5,
    hard: 4
  },

  // Medium level: how many of the 40 prompts are direct (CV) syllables
  // before reverse (VC) syllables start being mixed in.
  mediumDirectOnlyCount: 20,

  // Star thresholds for Easy/Medium, based on number of mistakes made.
  starsByMistakes: [
    { maxMistakes: 2, stars: 3 },
    { maxMistakes: 6, stars: 2 },
    { maxMistakes: Infinity, stars: 1 }
  ],

  // Hard level: the chasing wall.
  hard: {
    lives: 3,
    startSecondsPerLetter: 6.0,
    speedupStep: 1.0,       // seconds removed per interval
    speedupIntervalMs: 45000, // every 45s of play (faster ramp-up = more competitive)
    minSecondsPerLetter: 1.5, // cap, game must stay winnable here
    correctPushBackSeconds: 3.0, // wall moves back this many "seconds" worth of distance on a correct tap
    wrongPenaltySeconds: 0.7,    // wall moves closer by this many "seconds" worth of distance on a wrong tap
    startDistanceUnits: 9.0,     // distance (same units as above) the wall starts/resets to
    conveyorDurationMs: 700      // how long the cube strip (and the girl riding it) takes to ride left between rounds
  },

  // Press-and-hold duration (ms) for parent-protected controls.
  parentHoldMs: 1000,

  // Animation timings (ms).
  anim: {
    jumpOutDuration: 500,
    jumpStandPause: 250,
    jumpBackDuration: 450,
    shakeDuration: 400,
    fallDuration: 900,
    cubeRevealStagger: 60
  },

  // Fireworks duration on the win screen (ms).
  winFireworksDuration: 6500,

  // Bright, friendly cube colors (cycled across cube slots).
  cubeColors: ["#FF6B6B", "#4ECDC4", "#FFD93D", "#6C5CE7", "#2ED573", "#FF9F43", "#FF85C0", "#45AAF2"]
};
