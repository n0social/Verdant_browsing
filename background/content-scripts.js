/**
 * Registers content scripts only when lighter browsing is on (saves parse cost when off).
 */
const VerdantContentScripts = (() => {
  const EXCLUDE_MATCHES = [
    '*://chrome.google.com/webstore/*',
    '*://chromewebstore.google.com/*',
    '*://*.youtube.com/*',
    '*://chrome.dev/*'
  ];

  const GENERIC_MATCHES = ['<all_urls>'];

  const SCRIPT_IDS = {
    ytCleanup: 'verdant-yt-cleanup',
    ytBridge: 'verdant-yt-bridge',
    ytQualityMain: 'verdant-yt-quality-main',
    generic: 'verdant-generic'
  };

  let syncChain = Promise.resolve();

  function definitions() {
    return [
      {
        id: SCRIPT_IDS.ytCleanup,
        matches: ['*://*.youtube.com/*'],
        js: ['content/youtube-cleanup.js'],
        runAt: 'document_start'
      },
      {
        id: SCRIPT_IDS.ytBridge,
        matches: ['*://*.youtube.com/*'],
        js: [
          'lib/sites.js',
          'lib/storage.js',
          'content/youtube-bridge.js',
          'content/youtube-autoplay.js'
        ],
        runAt: 'document_start'
      },
      {
        id: SCRIPT_IDS.ytQualityMain,
        matches: ['*://*.youtube.com/*'],
        js: ['content/youtube-quality-page.js'],
        runAt: 'document_idle',
        world: 'MAIN'
      },
      {
        id: SCRIPT_IDS.generic,
        matches: GENERIC_MATCHES,
        excludeMatches: EXCLUDE_MATCHES,
        js: [
          'lib/sites.js',
          'lib/storage.js',
          'content/lazy-images.js',
          'content/block-autoplay.js',
          'content/generic-video-cap.js',
          'content/content-main.js'
        ],
        runAt: 'document_idle'
      }
    ];
  }

  function isDuplicateScriptError(err) {
    const text = String(err?.message || err);
    return /duplicate script id/i.test(text);
  }

  async function getExistingIds() {
    const existing = await chrome.scripting.getRegisteredContentScripts();
    return new Set(existing.map((entry) => entry.id));
  }

  async function registerMissing(defs) {
    let existingIds = await getExistingIds();
    const missing = defs.filter((def) => !existingIds.has(def.id));
    if (!missing.length) return;

    try {
      await chrome.scripting.registerContentScripts(missing);
    } catch (err) {
      if (!isDuplicateScriptError(err)) throw err;
      // Another sync raced us, or Chrome already holds these IDs after reload.
      existingIds = await getExistingIds();
      const stillMissing = missing.filter((def) => !existingIds.has(def.id));
      if (stillMissing.length) {
        await chrome.scripting.registerContentScripts(stillMissing);
      }
    }
  }

  async function syncNow(masterEnabled) {
    const allIds = Object.values(SCRIPT_IDS);
    let existingIds = await getExistingIds();

    if (!masterEnabled) {
      const toRemove = allIds.filter((id) => existingIds.has(id));
      if (toRemove.length) {
        await chrome.scripting.unregisterContentScripts({ ids: toRemove });
      }
      return;
    }

    await registerMissing(definitions());
  }

  function sync(masterEnabled) {
    syncChain = syncChain.then(() => syncNow(masterEnabled)).catch((err) => {
      console.error('[Verdant Browse] content script sync failed:', err);
    });
    return syncChain;
  }

  return { sync, SCRIPT_IDS };
})();