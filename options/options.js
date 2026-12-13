const TOGGLE_IDS = [
  'masterEnabled',
  'blockAds',
  'blockAutoplay',
  'lazyImages',
  'youtubeQualityCap',
  'genericVideoCap',
  'syncSettings'
];

function $(id) {
  return document.getElementById(id);
}

function setFeatureSectionEnabled(enabled) {
  $('featureSection').classList.toggle('disabled', !enabled);
}

function readForm() {
  return {
    masterEnabled: $('masterEnabled').checked,
    syncSettings: $('syncSettings').checked,
    blockAds: $('blockAds').checked,
    blockAutoplay: $('blockAutoplay').checked,
    lazyImages: $('lazyImages').checked,
    youtubeQualityCap: $('youtubeQualityCap').checked,
    youtubeMaxQuality: $('youtubeMaxQuality').value,
    genericVideoCap: $('genericVideoCap').checked,
    genericVideoMaxHeight: Number($('genericVideoMaxHeight').value) || 480,
    siteAllowlist: SiteUtils.parseDomainList($('siteAllowlist').value),
    siteBlocklist: SiteUtils.parseDomainList($('siteBlocklist').value),
    dataSaverPreset: 'custom'
  };
}

function fillForm(settings) {
  for (const id of TOGGLE_IDS) {
    $(id).checked = Boolean(settings[id]);
  }
  $('youtubeMaxQuality').value = settings.youtubeMaxQuality || 'medium';
  $('genericVideoMaxHeight').value = settings.genericVideoMaxHeight || 480;
  $('siteAllowlist').value = SiteUtils.formatDomainList(settings.siteAllowlist);
  $('siteBlocklist').value = SiteUtils.formatDomainList(settings.siteBlocklist);
  setFeatureSectionEnabled(settings.masterEnabled);
  updatePresetButtons(settings.dataSaverPreset || 'balanced');
}

function updatePresetButtons(activePreset) {
  document.querySelectorAll('.btn-preset').forEach((button) => {
    button.classList.toggle('active', button.dataset.preset === activePreset);
  });
  $('presetHint').textContent = activePreset === 'aggressive'
    ? 'Light mode: 360p YouTube, tighter video caps, all blocking on.'
    : activePreset === 'balanced'
      ? 'Balanced mode: 480p YouTube, standard blocking.'
      : 'Custom settings — pick Balanced or Light to apply defaults.';
}

function showStatus(message) {
  $('status').textContent = message;
  setTimeout(() => {
    if ($('status').textContent === message) {
      $('status').textContent = '';
    }
  }, 2000);
}

function formatStats(stats) {
  const bytes = stats.estimatedBytesSaved;
  let saved;
  if (bytes >= 1024 * 1024) {
    saved = `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  } else if (bytes >= 1024) {
    saved = `${Math.round(bytes / 1024)} KB`;
  } else {
    saved = `${bytes} B`;
  }
  return `~${saved} saved · ${stats.blockedCount.toLocaleString()} requests blocked`;
}

async function loadStats() {
  const stats = await chrome.runtime.sendMessage({ type: 'getStats' });
  $('statsSummary').textContent = formatStats(stats);
}

async function saveSettings(partial) {
  await chrome.runtime.sendMessage({ type: 'setSettings', settings: partial });
  showStatus('Settings saved.');
  await loadStats();
}

async function init() {
  const settings = await DataSaverStorage.getSettings();
  fillForm(settings);
  await loadStats();

  for (const id of TOGGLE_IDS) {
    $(id).addEventListener('change', async () => {
      const next = readForm();
      setFeatureSectionEnabled(next.masterEnabled);
      await saveSettings(next);
      updatePresetButtons('custom');
    });
  }

  $('youtubeMaxQuality').addEventListener('change', async () => {
    await saveSettings({
      youtubeMaxQuality: $('youtubeMaxQuality').value,
      dataSaverPreset: 'custom'
    });
    updatePresetButtons('custom');
  });

  $('genericVideoMaxHeight').addEventListener('change', async () => {
    await saveSettings({
      genericVideoMaxHeight: Number($('genericVideoMaxHeight').value) || 480,
      dataSaverPreset: 'custom'
    });
    updatePresetButtons('custom');
  });

  $('siteAllowlist').addEventListener('blur', async () => {
    await saveSettings({
      siteAllowlist: SiteUtils.parseDomainList($('siteAllowlist').value),
      dataSaverPreset: 'custom'
    });
    updatePresetButtons('custom');
  });

  $('siteBlocklist').addEventListener('blur', async () => {
    await saveSettings({
      siteBlocklist: SiteUtils.parseDomainList($('siteBlocklist').value),
      dataSaverPreset: 'custom'
    });
    updatePresetButtons('custom');
  });

  document.querySelectorAll('.btn-preset').forEach((button) => {
    button.addEventListener('click', async () => {
      const response = await chrome.runtime.sendMessage({
        type: 'applyPreset',
        preset: button.dataset.preset
      });
      fillForm(response.settings);
      showStatus(`${button.dataset.preset} preset applied.`);
    });
  });

  $('resetStats').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'resetStats' });
    await loadStats();
    showStatus('Stats reset.');
  });

  $('leaveReview').addEventListener('click', () => {
    chrome.tabs.create({ url: VERDANT_STORE_REVIEW_URL });
  });
}

init();
