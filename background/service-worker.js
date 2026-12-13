importScripts('../lib/sites.js', '../lib/storage.js', './stats.js');

const ADS_RULESET_ID = 'ads';
const ALLOW_RULE_BASE_ID = 10000;
const BLOCK_RULE_BASE_ID = 20000;

async function applyRulesets(settings) {
  const shouldBlock = settings.masterEnabled && settings.blockAds;

  if (shouldBlock) {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds: [ADS_RULESET_ID],
      disableRulesetIds: []
    });
  } else {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds: [],
      disableRulesetIds: [ADS_RULESET_ID]
    });
  }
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

async function notifyActiveTabs(settings) {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id || !tab.url || tab.url.startsWith('chrome://')) continue;
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'settingsUpdated', settings });
    } catch {
      // Tab may not have a content script yet.
    }
  }
}

async function syncFromSettings(settings) {
  await applyRulesets(settings);
  await syncDynamicRules(settings);
  await updateBadge(settings);
  await notifyActiveTabs(settings);
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await DataSaverStorage.getSettings();
  await syncFromSettings(settings);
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
