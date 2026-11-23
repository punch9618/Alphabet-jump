window.Utils = (function () {
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Builds a list of `count` option strings (unique) that always includes
  // `target`, drawing distractors from `pool` (preferring `preferredPool`
  // when given, e.g. visually-similar syllables), in random order.
  function buildOptions(target, pool, count, preferredPool) {
    const others = pool.filter((x) => x !== target);
    let chosen = [];
    if (preferredPool && preferredPool.length) {
      chosen = shuffle(preferredPool.filter((x) => x !== target)).slice(0, count - 1);
    }
    if (chosen.length < count - 1) {
      const rest = others.filter((x) => !chosen.includes(x));
      chosen = chosen.concat(shuffle(rest).slice(0, count - 1 - chosen.length));
    }
    return shuffle([target, ...chosen]);
  }

  // Cycles `items` (reshuffling each pass) until `total` entries are produced.
  function cycleToLength(items, total) {
    let out = [];
    while (out.length < total) {
      out = out.concat(shuffle(items));
    }
    return out.slice(0, total);
  }

  // Parent-safe press-and-hold confirmation for Pause/Exit and Reset
  // Progress controls, so a child's quick tap can't trigger them.
  function attachHoldToConfirm(button, ms, onConfirm, onStart, onCancel) {
    let timer = null;
    const start = (ev) => {
      ev.preventDefault();
      if (onStart) onStart();
      timer = setTimeout(() => {
        if (onCancel) onCancel();
        onConfirm();
      }, ms);
    };
    const cancel = () => {
      clearTimeout(timer);
      if (onCancel) onCancel();
    };
    button.addEventListener("pointerdown", start);
    button.addEventListener("pointerup", cancel);
    button.addEventListener("pointerleave", cancel);
    button.addEventListener("pointercancel", cancel);
  }

  return { shuffle, buildOptions, cycleToLength, attachHoldToConfirm };
})();
