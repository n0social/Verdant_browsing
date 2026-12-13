/**
 * YouTube quality cap — MAIN world. One UI apply per video while paused.
 * Never writes yt-player-quality localStorage keys.
 */
(function YouTubeQualityPage() {
  if (window.__dataSaverYtQuality) return;
  window.__dataSaverYtQuality = true;

  const QUALITY_UI = {
    small: { maxHeight: 360, labels: ['360p', '360p60'] },
    medium: { maxHeight: 480, labels: ['480p', '480p60'] },
    tiny: { maxHeight: 144, labels: ['144p'] }
  };

  const CLICK_DELAY_MS = 400;
  const APPLY_DELAY_MS = 3500;

  let appliedVideoId = '';
  let applyTimer = null;
  let uiBusy = false;

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function getConfig() {
    try {
      return JSON.parse(localStorage.getItem('data-saver-yt-config') || '{}');
    } catch {
      return {};
    }
  }

  function isEnabled() {
    const config = getConfig();
    return config.masterEnabled !== false && config.youtubeQualityCap === true;
  }

  function getMaxQualityKey() {
    const key = getConfig().maxQuality || 'medium';
    return QUALITY_UI[key] ? key : 'medium';
  }

  function isWatchPage() {
    return window.location.pathname === '/watch' && /[?&]v=/.test(window.location.search);
  }

  function getVideoId() {
    try {
      return new URLSearchParams(window.location.search).get('v') || '';
    } catch {
      return '';
    }
  }

  function getPlayerRoot() {
    return document.querySelector('.html5-video-player') || document.getElementById('movie_player');
  }

  function getVideoElement() {
    return document.querySelector('video.html5-main-video') || document.querySelector('#movie_player video');
  }

  function parseQualityHeight(label) {
    const match = (label || '').match(/(\d+)p/i);
    return match ? parseInt(match[1], 10) : null;
  }

  function isAutoLabel(label) {
    return !label || /^auto$/i.test(label.trim());
  }

  function isStreamWithinCap(maxKey) {
    const info = QUALITY_UI[maxKey];
    const video = getVideoElement();
    if (!info || !video || video.videoHeight <= 0) return false;
    return video.videoHeight <= info.maxHeight + 20;
  }

  function findQualitySettingsRow(playerRoot) {
    for (const row of playerRoot.querySelectorAll('.ytp-panel-menu .ytp-menuitem')) {
      const label = row.querySelector('.ytp-menuitem-label');
      if (label && /quality|qualit/i.test(label.textContent.trim())) {
        return row;
      }
    }
    return null;
  }

  function getQualityMenuItems(playerRoot) {
    return [...playerRoot.querySelectorAll('.ytp-panel.ytp-quality-menu .ytp-menuitem, .ytp-quality-menu .ytp-menuitem')];
  }

  function getItemLabel(item) {
    return (item.querySelector('.ytp-menuitem-label')?.textContent || item.textContent || '').trim();
  }

  function pickQualityItem(items, info) {
    let bestFallback = null;
    let bestHeight = -1;

    for (const item of items) {
      const text = getItemLabel(item);
      if (!text || isAutoLabel(text)) continue;

      if (info.labels.some((label) => text.startsWith(label))) {
        return item;
      }

      const height = parseQualityHeight(text);
      if (height !== null && height <= info.maxHeight && height > bestHeight) {
        bestHeight = height;
        bestFallback = item;
      }
    }

    return bestFallback;
  }

  function closeMenus(playerRoot, settingsBtn) {
    const backBtn = playerRoot.querySelector('.ytp-panel-header button');
    if (backBtn) backBtn.click();
    if (settingsBtn?.getAttribute('aria-expanded') === 'true') {
      settingsBtn.click();
    }
  }

  async function clickQualityInUI(maxKey) {
    if (uiBusy) return false;

    const info = QUALITY_UI[maxKey];
    const playerRoot = getPlayerRoot();
    if (!playerRoot) return false;

    const settingsBtn = playerRoot.querySelector('.ytp-settings-button');
    if (!settingsBtn) return false;

    uiBusy = true;

    try {
      settingsBtn.click();
      await delay(CLICK_DELAY_MS);

      const qualityRow = findQualitySettingsRow(playerRoot);
      if (!qualityRow) {
        closeMenus(playerRoot, settingsBtn);
        return false;
      }

      const currentLabel = qualityRow.querySelector('.ytp-menuitem-content')?.textContent?.trim();
      if (currentLabel && !isAutoLabel(currentLabel)) {
        const height = parseQualityHeight(currentLabel);
        if (height !== null && height <= info.maxHeight) {
          closeMenus(playerRoot, settingsBtn);
          return true;
        }
      }

      qualityRow.click();
      await delay(CLICK_DELAY_MS);

      const target = pickQualityItem(getQualityMenuItems(playerRoot), info);
      if (!target) {
        closeMenus(playerRoot, settingsBtn);
        return false;
      }

      if (target.getAttribute('aria-checked') !== 'true') {
        target.click();
        await delay(150);
      }

      closeMenus(playerRoot, settingsBtn);
      return true;
    } catch {
      closeMenus(playerRoot, settingsBtn);
      return false;
    } finally {
      uiBusy = false;
    }
  }

  async function applyQuality(options = {}) {
    if (!isEnabled() || !isWatchPage()) return;

    const videoId = getVideoId();
    if (!videoId) return;

    if (!options.force && appliedVideoId === videoId) return;

    const video = getVideoElement();
    if (!video || video.readyState < 1) {
      scheduleApply(APPLY_DELAY_MS, options.force);
      return;
    }

    if (!options.force && !video.paused) return;
    if (!options.force && isStreamWithinCap(getMaxQualityKey())) {
      appliedVideoId = videoId;
      return;
    }

    const ok = await clickQualityInUI(getMaxQualityKey());
    if (ok) {
      appliedVideoId = videoId;
    } else if (!options.force) {
      try {
        const debug = localStorage.getItem('data-saver-yt-debug') === '1';
        if (debug) {
          console.info('[Verdant Browse] YouTube quality cap could not apply automatically.');
        }
      } catch {
        // ignore
      }
      window.postMessage({ type: 'DATA_SAVER_YT_QUALITY_AUTO_FAILED' }, '*');
    }

    if (options.force) {
      window.postMessage({ type: 'DATA_SAVER_YT_APPLY_RESULT', ok }, '*');
    }
  }

  function scheduleApply(waitMs = APPLY_DELAY_MS, force = false) {
    clearTimeout(applyTimer);
    applyTimer = setTimeout(() => applyQuality({ force }), waitMs);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    if (event.data?.type === 'DATA_SAVER_YT_CONFIG_UPDATED') {
      appliedVideoId = '';
      scheduleApply(800, false);
    }

    if (event.data?.type === 'DATA_SAVER_YT_APPLY_QUALITY') {
      appliedVideoId = '';
      applyQuality({ force: true });
    }
  });

  document.addEventListener('yt-navigate-finish', () => {
    appliedVideoId = '';
    scheduleApply(APPLY_DELAY_MS, false);
  });

  if (isWatchPage()) {
    scheduleApply(APPLY_DELAY_MS, false);
  }
})();
