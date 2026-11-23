// Progress persistence. Falls back to an in-memory store if localStorage
// is unavailable (private browsing, disabled storage, etc.) so the game
// still works, it just won't remember progress between sessions.
window.Storage = (function () {
  const KEY = "alphabetJump.progress.v1";
  let memoryFallback = null;
  let usingFallback = false;

  function isLocalStorageAvailable() {
    try {
      const t = "__ajtest__";
      window.localStorage.setItem(t, "1");
      window.localStorage.removeItem(t);
      return true;
    } catch (e) {
      return false;
    }
  }

  usingFallback = !isLocalStorageAvailable();

  function readAll() {
    if (usingFallback) {
      return memoryFallback || {};
    }
    try {
      const raw = window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function writeAll(data) {
    if (usingFallback) {
      memoryFallback = data;
      return;
    }
    try {
      window.localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      // Quota exceeded or storage disabled mid-session: keep playing in memory.
      usingFallback = true;
      memoryFallback = data;
    }
  }

  function keyFor(alphabet, level) {
    return alphabet + ":" + level;
  }

  function getProgress(alphabet, level) {
    const all = readAll();
    return all[keyFor(alphabet, level)] || { completed: false, stars: 0, bestResult: null };
  }

  function saveResult(alphabet, level, result) {
    const all = readAll();
    const k = keyFor(alphabet, level);
    const prev = all[k] || { completed: false, stars: 0, bestResult: null };
    all[k] = {
      completed: true,
      stars: Math.max(prev.stars || 0, result.stars),
      bestResult: result
    };
    writeAll(all);
    return all[k];
  }

  function resetAll() {
    writeAll({});
  }

  return { getProgress, saveResult, resetAll };
})();
