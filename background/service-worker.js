importScripts(
  '../lib/sites.js',
  '../lib/storage.js',
  './stats.js',
  './content-scripts.js'
);

const ADS_RULESET_ID = 'ads';
const ADS_EXTENDED_RULESET_ID = 'ads_extended';
const ALLOW_RULE_BASE_ID = 10000;
const BLOCK_RULE_BASE_ID = 20000;
const DYNAMIC_DOMAIN_WARN_THRESHOLD = 100;
const DYNAMIC_RULE_LIMIT = 5000;

let notifyTabsTimer = null;
let pendingNotifySettings = null;
let settingsSyncChain = Promise.resolve();

async function applyRulesets(settings) {
  const shouldBlock = settings.masterEnabled && settings.blockAds;
  const enableIds = [];
  const disableIds = [ADS_RULESET_ID, ADS_EXTENDED_RULESET_ID];

  if (shouldBlock) {
    enableIds.push(ADS_RULESET_ID);
    if (settings.blockAdsExtended) {
      enableIds.push(ADS_EXTENDED_RULESET_ID);
    }
  }

  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: enableIds,
    disableRulesetIds: shouldBlock
      ? disableIds.filter((id) => !enableIds.includes(id))
      : disableIds
  });
}

async function syncDynamicRules(settings) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing
    .filter((rule) => rule.id >= ALLOW_RULE_BASE_ID && rule.id < BLOCK_RULE_BASE_ID + 10000)
    .map((rule) => rule.id);

  const allowDomains = (settings.siteAllowlist || [])
    .map(SiteUtils.normalizeDomain)
    .filter(Boolean);

  const blockDomains = (settings.siteBlocklist || [])
    .map(SiteUtils.normalizeDomain)
    .filter(Boolean);

  const blockingActive = settings.masterEnabled && settings.blockAds;

  const resourceTypes = [
    'script',
    'image',
    'xmlhttprequest',
    'sub_frame',
    'media',
    'other',
    'ping'
  ];

  const allowRules = blockingActive
    ? allowDomains.map((domain, index) => ({
        id: ALLOW_RULE_BASE_ID + index,
        priority: 100,
        action: { type: 'allow' },
        condition: {
          initiatorDomains: [domain],
          resourceTypes
        }
      }))
    : [];

  const blockRules = blockingActive
    ? blockDomains.map((domain, index) => ({
        id: BLOCK_RULE_BASE_ID + index,
        priority: 2,
        action: { type: 'block' },
        condition: {
          requestDomains: [domain],
          resourceTypes
        }
      }))
    : [];

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules: [...allowRules, ...blockRules]
  });
}

async function updateBadge(settings) {
  const stats = await DataSaverStats.getStats();
  const text = DataSaverStats.formatBadgeText(stats, settings.masterEnabled);
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color: '#2e7d32' });
  await chrome.action.setTitle({
    title: settings.masterEnabled
      ? `Verdant Browse — ${DataSaverStats.formatSummary(stats)}`
      : 'Verdant Browse — Off'
  });
}

function tabShouldReceiveSettings(tab, settings) {
  if (!tab.id || !tab.url) return false;
  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) return false;
  if (tab.url.startsWith('edge://') || tab.url.startsWith('about:')) return false;

  try {
    const hostname = new URL(tab.url).hostname;
    return !SiteUtils.hostnameMatchesList(hostname, settings.siteAllowlist || []);
  } catch {
    return false;
  }
}

async function notifyActiveTabsNow(settings) {
  const tabs = await chrome.tabs.query({});
  const jobs = [];
  for (const tab of tabs) {
    if (!tabShouldReceiveSettings(tab, settings)) continue;
    jobs.push(
      chrome.tabs.sendMessage(tab.id, { type: 'settingsUpdated', settings }).catch(() => {})
    );
  }
  await Promise.all(jobs);
}

function scheduleNotifyActiveTabs(settings) {
  pendingNotifySettings = settings;
  clearTimeout(notifyTabsTimer);
  notifyTabsTimer = setTimeout(async () => {
    const snapshot = pendingNotifySettings;
    pendingNotifySettings = null;
    if (snapshot) await notifyActiveTabsNow(snapshot);
  }, 250);
}

function syncFromSettings(settings) {
  settingsSyncChain = settingsSyncChain.then(async () => {
    await applyRulesets(settings);
    await syncDynamicRules(settings);
    await VerdantContentScripts.sync(settings.masterEnabled);
    await updateBadge(settings);
    scheduleNotifyActiveTabs(settings);
  });
  return settingsSyncChain;
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const meta = await chrome.storage.local.get(['installedAt', 'reviewPromptSnoozeUntil']);
  if (!meta.installedAt) {
    await chrome.storage.local.set({ installedAt: Date.now() });
  }

  const settings = await DataSaverStorage.getSettings();
  await syncFromSettings(settings);

  if (details.reason === 'update') {
    await chrome.storage.session.remove('youtubeCapLastFailure');
  }
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await DataSaverStorage.getSettings();
  await syncFromSettings(settings);
});

chrome.storage.onChanged.addListener(async (_changes, area) => {
  if (area !== 'local' && area !== 'sync') return;
  const settings = await DataSaverStorage.getSettings();
  await syncFromSettings(settings);
});

chrome.declarativeNetRequest.onRuleMatchedDebug.addListener(async () => {
  const settings = await DataSaverStorage.getSettings();
  if (!settings.masterEnabled || !settings.blockAds) return;

  const stats = await DataSaverStats.recordBlockedRequest();
  const text = DataSaverStats.formatBadgeText(stats, settings.masterEnabled);
  await chrome.action.setBadgeText({ text });
  await chrome.action.setTitle({
    title: `Verdant Browse — ${DataSaverStats.formatSummary(stats)}`
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'getSettings') {
    DataSaverStorage.getSettings().then(sendResponse);
    return true;
  }

  if (message.type === 'getStats') {
    DataSaverStats.getStats().then(sendResponse);
    return true;
  }

  if (message.type === 'getMeta') {
    chrome.storage.local
      .get(['installedAt', 'reviewPromptSnoozeUntil', 'debugYoutubeQuality'])
      .then((meta) => {
        sendResponse({
          ...meta,
          dynamicDomainWarnThreshold: DYNAMIC_DOMAIN_WARN_THRESHOLD,
          dynamicRuleLimit: DYNAMIC_RULE_LIMIT
        });
      });
    return true;
  }

  if (message.type === 'snoozeReviewPrompt') {
    const days = message.days || 30;
    chrome.storage.local
      .set({ reviewPromptSnoozeUntil: Date.now() + days * 86400000 })
      .then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'youtubeQualityFailed') {
    chrome.storage.session.set({ youtubeCapLastFailure: Date.now() }).then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'resetStats') {
    DataSaverStats.resetStats()
      .then(async (stats) => {
        const settings = await DataSaverStorage.getSettings();
        await updateBadge(settings);
        sendResponse({ ok: true, stats });
      });
    return true;
  }

  if (message.type === 'setSettings') {
    DataSaverStorage.setSettings(message.settings)
      .then(async (settings) => {
        await syncFromSettings(settings);
        sendResponse({ ok: true, settings });
      });
    return true;
  }

  if (message.type === 'applyPreset') {
    DataSaverStorage.applyPreset(message.preset)
      .then(async (settings) => {
        await syncFromSettings(settings);
        sendResponse({ ok: true, settings });
      });
    return true;
  }

  if (message.type === 'addToAllowlist') {
    DataSaverStorage.addToAllowlist(message.domain)
      .then(async (settings) => {
        await syncFromSettings(settings);
        sendResponse({ ok: true, settings });
      });
    return true;
  }

  if (message.type === 'removeFromAllowlist') {
    DataSaverStorage.removeFromAllowlist(message.domain)
      .then(async (settings) => {
        await syncFromSettings(settings);
        sendResponse({ ok: true, settings });
      });
    return true;
  }
});