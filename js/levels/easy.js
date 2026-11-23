// Easy level: 4 cubes, single letters, 40 correct to win.
// Also reused as the prompt source for the Hard level (same letters logic,
// game.js layers the chasing wall on top).
window.Levels = window.Levels || {};
window.Levels.easy = {
  generate(alphabetData) {
    const letters = alphabetData.letters;
    const total = window.CONFIG.roundsToWin;
    const order = window.Utils.cycleToLength(letters, total);
    return order.map((letter) => ({
      target: letter,
      audioKey: letter,
      options: window.Utils.buildOptions(letter, letters, window.CONFIG.cubesPerRound.easy)
    }));
  }
};
