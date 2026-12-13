/**
 * Shared settings helper for popup, options, service worker, and content scripts.
 * Safe to include in multiple content-script bundles on the same page.
 */
(function initDataSaverStorage() {
  if (globalThis.DataSaverStorage) return;

  const DEFAULTS = {
    masterEnabled: true,
    blockAds: true,
    blockAdsExtended: false,
    blockAutoplay: true,
    lazyImages: true,
    youtubeQualityCap: true,
    youtubeMaxQuality: 'medium',
    genericVideoCap: false,
    genericVideoMaxHeight: 480,
    dataSaverPreset: 'balanced',
    syncSettings: true,
    siteAllowlist: [],
    siteBlocklist: [],
    debugYoutubeQuality: false
  };

  const PRESETS = {
    balanced: {
      masterEnabled: true,
      blockAds: true,
      blockAdsExtended: false,
      blockAutoplay: true,
      lazyImages: true,
      youtubeQualityCap: true,
      youtubeMaxQuality: 'medium',
      genericVideoCap: false,
      genericVideoMaxHeight: 480,
      dataSaverPreset: 'balanced'
    },
    aggressive: {
      masterEnabled: true,
      blockAds: true,
      blockAdsExtended: true,
      blockAutoplay: true,
      lazyImages: true,
      youtubeQualityCap: true,
      youtubeMaxQuality: 'small',
      genericVideoCap: true,
      genericVideoMaxHeight: 480,
      dataSaverPreset: 'aggressive'
    }
  };

  const SYNC_KEYS = [
    'masterEnabled',
    'blockAds',
    'blockAdsExtended',
    'blockAutoplay',
    'lazyImages',
    'youtubeQualityCap',
    'youtubeMaxQuality',
    'genericVideoCap',
    'genericVideoMaxHeight',
    'dataSaverPreset',
    'syncSettings',
    'siteAllowlist',
    'siteBlocklist'
  ];

  async function getSyncEnabled() {
    const { syncSettings } = await chrome.storage.local.get({ syncSettings: true });
    return syncSettings !== false;
  }

  async function readFromAreas() {
    const local = await chrome.storage.local.get(DEFAULTS);
    const useSync = local.syncSettings !== false;
    if (!useSync) {
      return { ...DEFAULTS, ...local };
    }

    const synced = await chrome.storage.sync.get(SYNC_KEYS);
    const merged = { ...DEFAULTS, ...local, ...synced };
    merged.siteAllowlist = merged.siteAllowlist || [];
    merged.siteBlocklist = merged.siteBlocklist || [];
    return merged;
  }

  async function getSettings() {
    return readFromAreas();
  }

  async function writeSettings(partial) {
    const useSync = partial.syncSettings !== undefined
      ? partial.syncSettings !== false
      : await getSyncEnabled();

    const localPartial = { ...partial };
    const syncPartial = {};
    for (const key of SYNC_KEYS) {
      if (Object.prototype.hasOwnProperty.call(partial, key)) {
        syncPartial[key] = partial[key];
      }
    }

    await chrome.storage.local.set(localPartial);
    if (useSync && Object.keys(syncPartial).length > 0) {
      await chrome.storage.sync.set(syncPartial);
    }
  }

  async function setSettings(partial) {
    await writeSettings(partial);
    return getSettings();
  }

  async function applyPreset(presetName) {
    const preset = PRESETS[presetName];
    if (!preset) return getSettings();
    return setSettings(preset);
  }

  async function resetSettings() {
    await chrome.storage.local.set(DEFAULTS);
    await chrome.storage.sync.set(
      Object.fromEntries(SYNC_KEYS.map((key) => [key, DEFAULTS[key]]))
    );
    return getSettings();
  }

  async function addToAllowlist(domain) {
    const settings = await getSettings();
    const normalized = globalThis.SiteUtils.normalizeDomain(domain);
    if (!normalized) return settings;
    const list = [...new Set([...(settings.siteAllowlist || []), normalized])];
    return setSettings({ siteAllowlist: list, dataSaverPreset: 'custom' });
  }

  async function removeFromAllowlist(domain) {
    const settings = await getSettings();
    const normalized = globalThis.SiteUtils.normalizeDomain(domain);
    const list = (settings.siteAllowlist || []).filter(
      (entry) => globalThis.SiteUtils.normalizeDomain(entry) !== normalized
    );
    return setSettings({ siteAllowlist: list, dataSaverPreset: 'custom' });
  }

  globalThis.DataSaverStorage = {
    DEFAULTS,
    PRESETS,
    SYNC_KEYS,
    getSettings,
    setSettings,
    applyPreset,
    resetSettings,
    addToAllowlist,
    removeFromAllowlist
  };
})();

var DataSaverStorage = globalThis.DataSaverStorage;
