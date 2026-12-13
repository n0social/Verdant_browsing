/**
 * Syncs extension settings to page localStorage for YouTube MAIN-world scripts.
 */
(function initYouTubeBridge() {
  if (globalThis.__dataSaverYtBridge) return;
  globalThis.__dataSaverYtBridge = true;

  const CONFIG_KEY = 'data-saver-yt-config';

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
      maxQuality: settings.youtubeMaxQuality || 'medium'
    };
  }

  function syncConfig(settings) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(buildConfig(settings)));
    window.postMessage({ type: 'DATA_SAVER_YT_CONFIG_UPDATED' }, '*');
  }

  async function refresh() {
    syncConfig(await DataSaverStorage.getSettings());
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'settingsUpdated') {
      syncConfig(message.settings);
      sendResponse({ ok: true });
      return true;
    }

    if (message.type === 'applyYouTubeQuality') {
      window.postMessage({ type: 'DATA_SAVER_YT_APPLY_QUALITY' }, '*');
      sendResponse({ ok: true });
      return true;
    }
  });

  refresh();
})();
