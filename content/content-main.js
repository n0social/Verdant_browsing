const ContentMain = (() => {
  let activeSettings = null;

  function isYouTube() {
    return /(^|\.)youtube\.com$/i.test(window.location.hostname);
  }

  function isSiteAllowlisted(settings) {
    return SiteUtils.hostnameMatchesList(
      window.location.hostname,
      settings.siteAllowlist || []
    );
  }

  function isFeatureEnabled(settings, key) {
    if (!settings.masterEnabled) return false;
    if (isSiteAllowlisted(settings)) return false;
    return Boolean(settings[key]);
  }

  function applySettings(settings) {
    activeSettings = settings;

    if (typeof LazyImages !== 'undefined') {
      if (isFeatureEnabled(settings, 'lazyImages')) {
        LazyImages.start();
      } else {
        LazyImages.stop();
      }
    }

    // YouTube replaces its <video> element during load; pausing it breaks playback.
    if (typeof BlockAutoplay !== 'undefined') {
      if (isFeatureEnabled(settings, 'blockAutoplay') && !isYouTube()) {
        BlockAutoplay.start();
      } else {
        BlockAutoplay.stop();
      }
    }

    if (typeof YouTubeQuality !== 'undefined' && YouTubeQuality.isYouTube()) {
      if (isFeatureEnabled(settings, 'youtubeQualityCap')) {
        YouTubeQuality.start(settings);
      } else {
        YouTubeQuality.stop();
      }
    }

    if (typeof GenericVideoCap !== 'undefined') {
      if (isFeatureEnabled(settings, 'genericVideoCap') && !isYouTube()) {
        GenericVideoCap.start({ maxHeight: settings.genericVideoMaxHeight || 480 });
      } else {
        GenericVideoCap.stop();
      }
    }
  }

  async function init() {
    const settings = await DataSaverStorage.getSettings();
    if (activeSettings === null) {
      applySettings(settings);
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'settingsUpdated' && message.settings) {
      applySettings(message.settings);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
