/**
 * Removes corrupted YouTube quality prefs left by older extension versions.
 * Does NOT touch data-saver-yt-config (used by current features).
 */
(function youtubeCleanup() {
  if (!/(^|\.)youtube\.com$/i.test(window.location.hostname)) return;

  try {
    for (const key of ['yt-player-quality', 'yt-player-quality-pref']) {
      const value = localStorage.getItem(key);
      if (!value) continue;

      const normalized = value.trim().replace(/^"|"$/g, '');
      if (normalized === 'small' || normalized === 'medium' || normalized === 'tiny') {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore
  }
})();
