const TOGGLE_IDS = [
  'masterEnabled',
  'blockAds',
  'blockAutoplay',
  'lazyImages',
  'youtubeQualityCap',
  'genericVideoCap'
];

let currentTabDomain = '';
let currentTabId = null;

function isYouTubeDomain(domain) {
  return /(^|\.)youtube\.com$/i.test(domain || '');
}

function updateYouTubeControls(settings) {
  const show = isYouTubeDomain(currentTabDomain) && settings.masterEnabled && settings.youtubeQualityCap;
  $('youtubeQualityAction').hidden = !show;
}

function $(id) {
  return document.getElementById(id);
}

function setFeatureSectionEnabled(enabled) {
  $('featureSection').classList.toggle('disabled', !enabled);
}

function readForm() {
  return {
    masterEnabled: $('masterEnabled').checked,
    blockAds: $('blockAds').checked,
    blockAutoplay: $('blockAutoplay').checked,
    lazyImages: $('lazyImages').checked,
    youtubeQualityCap: $('youtubeQualityCap').checked,
    youtubeMaxQuality: $('youtubeMaxQuality').value,
    genericVideoCap: $('genericVideoCap').checked,
    dataSaverPreset: $('dataSaverPreset').value
  };
}

function fillForm(settings) {
  for (const id of TOGGLE_IDS) {
    $(id).checked = Boolean(settings[id]);
  }
  $('youtubeMaxQuality').value = settings.youtubeMaxQuality || 'medium';
  $('dataSaverPreset').value = settings.dataSaverPreset || 'balanced';
  setFeatureSectionEnabled(settings.masterEnabled);
  updateSiteButton(settings);
  updateYouTubeControls(settings);
}

function updateSiteButton(settings) {
  const button = $('toggleSiteAllowlist');
  const hint = $('siteHint');

  if (!currentTabDomain) {
    button.disabled = true;
    hint.textContent = 'Site controls unavailable on this page.';
    return;
  }

  button.disabled = false;
  const allowlisted = SiteUtils.hostnameMatchesList(
    currentTabDomain,
    settings.siteAllowlist || []
  );

  if (allowlisted) {
    button.textContent = 'Enable lighter browsing here';
    hint.textContent = `${currentTabDomain} is skipped (lighter browsing off here).`;
  } else {
    button.textContent = 'Skip on this site';
    hint.textContent = `Use lighter browsing on ${currentTabDomain}.`;
  }
}

async function loadStats() {
  const stats = await chrome.runtime.sendMessage({ type: 'getStats' });
  $('statsText').textContent = formatStatsFallback(stats);
}

function formatStatsFallback(stats) {
  const bytes = stats.estimatedBytesSaved;
  let saved;
  if (bytes >= 1024 * 1024) {
    saved = `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  } else if (bytes >= 1024) {
    saved = `${Math.round(bytes / 1024)} KB`;
  } else {
    saved = `${bytes} B`;
  }
  return `~${saved} trimmed today (${stats.blockedCount.toLocaleString()} blocked)`;
}

async function saveSettings(partial) {
  const payload = { ...partial };
  if (!Object.prototype.hasOwnProperty.call(payload, 'dataSaverPreset')) {
    payload.dataSaverPreset = 'custom';
  }
  const response = await chrome.runtime.sendMessage({
    type: 'setSettings',
    settings: payload
  });
  fillForm(response.settings);
  await loadStats();
  return response.settings;
}

async function initCurrentTab() {
  currentTabId = null;
  currentTabDomain = '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
      return;
    }
    currentTabId = tab.id;
    currentTabDomain = new URL(tab.url).hostname;
  } catch {
    currentTabId = null;
    currentTabDomain = '';
  }
}

async function init() {
  await initCurrentTab();
  const settings = await DataSaverStorage.getSettings();
  fillForm(settings);
  await loadStats();

  for (const id of TOGGLE_IDS) {
    $(id).addEventListener('change', async () => {
      const next = readForm();
      next.dataSaverPreset = 'custom';
      $('dataSaverPreset').value = 'custom';
      setFeatureSectionEnabled(next.masterEnabled);
      await saveSettings(next);
    });
  }

  $('youtubeMaxQuality').addEventListener('change', async () => {
    await saveSettings({
      youtubeMaxQuality: $('youtubeMaxQuality').value,
      dataSaverPreset: 'custom'
    });
    $('dataSaverPreset').value = 'custom';
  });

  $('dataSaverPreset').addEventListener('change', async () => {
    const preset = $('dataSaverPreset').value;
    if (preset === 'custom') return;
    const response = await chrome.runtime.sendMessage({ type: 'applyPreset', preset });
    fillForm(response.settings);
    await loadStats();
  });

  $('toggleSiteAllowlist').addEventListener('click', async () => {
    if (!currentTabDomain) return;
    const settings = await DataSaverStorage.getSettings();
    const allowlisted = SiteUtils.hostnameMatchesList(
      currentTabDomain,
      settings.siteAllowlist || []
    );

    if (allowlisted) {
      await chrome.runtime.sendMessage({
        type: 'removeFromAllowlist',
        domain: currentTabDomain
      });
    } else {
      await chrome.runtime.sendMessage({
        type: 'addToAllowlist',
        domain: currentTabDomain
      });
    }

    const updated = await DataSaverStorage.getSettings();
    fillForm(updated);
  });

  const openOptions = (event) => {
    event.preventDefault();
    chrome.runtime.openOptionsPage();
  };

  $('openOptions').addEventListener('click', openOptions);
  $('openOptionsFull').addEventListener('click', openOptions);

  $('leaveReview').addEventListener('click', (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: VERDANT_STORE_REVIEW_URL });
  });

  $('applyYouTubeQuality').addEventListener('click', async () => {
    if (!currentTabId) return;
    $('youtubeCapHint').hidden = true;
    try {
      const result = await chrome.tabs.sendMessage(currentTabId, { type: 'applyYouTubeQuality' });
      if (result && !result.ok) {
        $('youtubeCapHint').hidden = false;
      }
    } catch {
      $('youtubeCapHint').hidden = false;
    }
  });
}

async function showYoutubeCapFailureIfNeeded() {
  if (!isYouTubeDomain(currentTabDomain)) return;
  try {
    const session = await chrome.storage.session.get('youtubeCapLastFailure');
    if (session.youtubeCapLastFailure) {
      $('youtubeCapHint').hidden = false;
    }
  } catch {
    // session unavailable in old builds
  }
}

init().then(() => showYoutubeCapFailureIfNeeded());
