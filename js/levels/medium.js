// Medium level: 6 cubes, syllables. Prompts 1-20 are direct (CV) syllables
// only; prompts 21-40 mix in reverse (VC) syllables. Distractors are drawn
// from the same pool and prefer visual similarity (same first or last
// letter) so the child has to really read, not just spot a unique shape.
window.Levels = window.Levels || {};
window.Levels.medium = {
  generate(syllableData) {
    const direct = syllableData.direct;
    const reverse = syllableData.reverse;
    const total = window.CONFIG.roundsToWin;
    const directOnlyCount = Math.min(window.CONFIG.mediumDirectOnlyCount, total);
    const remaining = total - directOnlyCount;

    const directOrder = window.Utils.cycleToLength(direct, directOnlyCount);
    const mixedPool = direct.concat(reverse);
    const mixedOrder = window.Utils.cycleToLength(mixedPool, remaining);

    const prompts = [];
    directOrder.forEach((syll) => prompts.push(buildPrompt(syll, direct)));
    mixedOrder.forEach((syll) => prompts.push(buildPrompt(syll, mixedPool)));
    return prompts;
  }
};

function buildPrompt(target, pool) {
  const similar = pool.filter(
    (s) => s !== target && (s[0] === target[0] || s[s.length - 1] === target[target.length - 1])
  );
  return {
    target,
    audioKey: target,
    options: window.Utils.buildOptions(target, pool, window.CONFIG.cubesPerRound.medium, similar)
  };
}
