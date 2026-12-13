/**
 * Syncs extension settings to page localStorage for YouTube MAIN-world scripts.
 */
(function initYouTubeBridge() {
  if (globalThis.__dataSaverYtBridge) return;
  globalThis.__dataSaverYtBridge = true;

  const CONFIG_KEY = 'data-saver-yt-config';
  const APPLY_RESULT_TIMEOUT_MS = 12000;

  function buildConfig(settings) {
    const onAllowlist = SiteUtils.hostnameMatchesList(
      window.location.hostname,
      settings.siteAllowlist || []
    );
    const active = settings.masterEnabled && !onAllowlist;

    return {
      masterEnabled: active,
      blockAutoplay: active && settings.blockAutoplay,
      youtubeQualityCap: active && settings.youtubeQualityCap,
      maxQuality: settings.youtubeMaxQuality || 'medium',
      debug: Boolean(settings.debugYoutubeQuality)
    };
  }

  function syncConfig(settings) {
    try {
      localStorage.setItem('data-saver-yt-debug', settings.debugYoutubeQuality ? '1' : '0');
    } catch {
      // ignore
    }
    localStorage.setItem(CONFIG_KEY, JSON.stringify(buildConfig(settings)));
    window.postMessage({ type: 'DATA_SAVER_YT_CONFIG_UPDATED' }, '*');
  }

  async function refresh() {
    syncConfig(await DataSaverStorage.getSettings());
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.type === 'DATA_SAVER_YT_QUALITY_AUTO_FAILED') {
      chrome.runtime.sendMessage({ type: 'youtubeQualityFailed' }).catch(() => {});
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'settingsUpdated') {
      syncConfig(message.settings);
      sendResponse({ ok: true });
      return true;
    }

    if (message.type === 'applyYouTubeQuality') {
      let settled = false;

      const onResult = (event) => {
        if (event.source !== window) return;
        if (event.data?.type !== 'DATA_SAVER_YT_APPLY_RESULT') return;
        settled = true;
        window.removeEventListener('message', onResult);
        if (!event.data.ok) {
          chrome.runtime.sendMessage({ type: 'youtubeQualityFailed' }).catch(() => {});
        }
        sendResponse({ ok: Boolean(event.data.ok) });
      };

      window.addEventListener('message', onResult);
      window.postMessage({ type: 'DATA_SAVER_YT_APPLY_QUALITY' }, '*');

      setTimeout(() => {
        if (settled) return;
        window.removeEventListener('message', onResult);
        chrome.runtime.sendMessage({ type: 'youtubeQualityFailed' }).catch(() => {});
        sendResponse({ ok: false, timeout: true });
      }, APPLY_RESULT_TIMEOUT_MS);

      return true;
    }
  });

  refresh();
})();