/**
 * YouTube autoplay block — only intercepts play events, never pauses during load.
 */
(function initYouTubeAutoplay() {
  if (globalThis.__dataSaverYtAutoplay) return;
  globalThis.__dataSaverYtAutoplay = true;

  let userAllowedPlayback = false;

  function getConfig() {
    try {
      return JSON.parse(localStorage.getItem('data-saver-yt-config') || '{}');
    } catch {
      return {};
    }
  }

  function isWatchPage() {
    return window.location.pathname === '/watch' && /[?&]v=/.test(window.location.search);
  }

  function isEnabled() {
    return getConfig().blockAutoplay === true && isWatchPage();
  }

  function markUserAllowed() {
    userAllowedPlayback = true;
  }

  function isYouTubeVideo(target) {
    return target instanceof HTMLVideoElement &&
      Boolean(target.closest('#movie_player, .html5-video-player'));
  }

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(
      '#movie_player, .html5-video-player, .ytp-play-button, .ytp-large-play-button, .ytp-cued-thumbnail-overlay'
    )) {
      markUserAllowed();
    }
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.key === 'k' || event.key === 'K') {
      markUserAllowed();
    }
  }, true);

  document.addEventListener('play', (event) => {
    if (!isEnabled() || userAllowedPlayback) return;
    if (!isYouTubeVideo(event.target)) return;
    event.target.pause();
  }, true);

  document.addEventListener('yt-navigate-finish', () => {
    userAllowedPlayback = false;
  });
})();
