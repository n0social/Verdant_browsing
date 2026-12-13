const TOGGLE_IDS = [
  'masterEnabled',
  'blockAds',
  'blockAdsExtended',
  'blockAutoplay',
  'lazyImages',
  'youtubeQualityCap',
  'genericVideoCap',
  'syncSettings',
  'debugYoutubeQuality'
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
    blockAdsExtended: $('blockAdsExtended').checked,
    blockAutoplay: $('blockAutoplay').checked,
    lazyImages: $('lazyImages').checked,
    youtubeQualityCap: $('youtubeQualityCap').checked,
    youtubeMaxQuality: $('youtubeMaxQuality').value,
    genericVideoCap: $('genericVideoCap').checked,
    genericVideoMaxHeight: Number($('genericVideoMaxHeight').value) || 480,
    debugYoutubeQuality: $('debugYoutubeQuality').checked,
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
  updateSyncHint(settings.syncSettings);
  refreshListMeta(settings);
  clearListErrors();
}

function updateSyncHint(syncOn) {
  $('syncHint').textContent = syncOn
    ? 'Settings are stored in your Chrome profile via sync — not on Verdant servers.'
    : 'Settings stay on this device only until you turn sync on.';
}

function updatePresetButtons(activePreset) {
  document.querySelectorAll('.btn-preset').forEach((button) => {
    button.classList.toggle('active', button.dataset.preset === activePreset);
  });
  $('presetHint').textContent = activePreset === 'aggressive'
    ? 'Light mode: 360p YouTube, extended blocking, tighter video caps.'
    : activePreset === 'balanced'
      ? 'Balanced mode: 480p YouTube, essential blocking list.'
      : 'Custom settings — pick Balanced or Light to apply defaults.';
}

function showStatus(message) {
  $('status').textContent = message;
  setTimeout(() => {
    if ($('status').textContent === message) {
      $('status').textContent = '';
    }
  }, 2500);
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

function clearListErrors() {
  $('allowlistError').hidden = true;
  $('blocklistError').hidden = true;
  $('siteAllowlist').classList.remove('field-invalid');
  $('siteBlocklist').classList.remove('field-invalid');
}

function showListValidation(idPrefix, result) {
  const errorEl = $(`${idPrefix}Error`);
  const textarea = $(`site${idPrefix === 'allowlist' ? 'Allowlist' : 'Blocklist'}`);

  if (result.invalidLines.length) {
    errorEl.hidden = false;
    errorEl.textContent = `Could not use: ${result.invalidLines.slice(0, 3).join(', ')}${
      result.invalidLines.length > 3 ? '…' : ''
    } (use domains like example.com)`;
    textarea.classList.add('field-invalid');
    return false;
  }

  errorEl.hidden = true;
  textarea.classList.remove('field-invalid');
  return true;
}

function refreshListMeta(settings, warnThreshold = 100) {
  const allowCount = (settings.siteAllowlist || []).length;
  const blockCount = (settings.siteBlocklist || []).length;
  const total = allowCount + blockCount;

  const allowMeta = $('allowlistMeta');
  allowMeta.textContent = allowCount ? `${allowCount} domain(s)` : '';
  allowMeta.classList.remove('warn');

  const blockMeta = $('blocklistMeta');
  blockMeta.textContent = blockCount ? `${blockCount} custom block domain(s)` : '';
  blockMeta.classList.toggle('warn', blockCount >= warnThreshold);

  if (total >= warnThreshold) {
    $('blocklistMeta').textContent = `${blockCount} block domain(s) — large lists use Chrome dynamic rules (limit ~${warnThreshold}+)`;
    $('blocklistMeta').classList.add('warn');
  }
}

async function maybeShowReviewBanner(stats, meta) {
  const now = Date.now();
  if (meta.reviewPromptSnoozeUntil && meta.reviewPromptSnoozeUntil > now) {
    $('reviewBanner').hidden = true;
    return;
  }

  const installedAt = meta.installedAt || now;
  const daysInstalled = (now - installedAt) / 86400000;
  const eligible =
    daysInstalled >= REVIEW_PROMPT_MIN_DAYS ||
    stats.estimatedBytesSaved >= REVIEW_PROMPT_MIN_BYTES_SAVED;

  $('reviewBanner').hidden = !eligible;
}

async function loadStats() {
  const stats = await chrome.runtime.sendMessage({ type: 'getStats' });
  $('statsSummary').textContent = formatStats(stats);
  const meta = await chrome.runtime.sendMessage({ type: 'getMeta' });
  await maybeShowReviewBanner(stats, meta);
}

async function saveSettings(partial) {
  await chrome.runtime.sendMessage({ type: 'setSettings', settings: partial });
  showStatus('Settings saved.');
  const settings = await DataSaverStorage.getSettings();
  const meta = await chrome.runtime.sendMessage({ type: 'getMeta' });
  refreshListMeta(settings, meta.dynamicDomainWarnThreshold);
  await loadStats();
}

async function handleListBlur(idPrefix, fieldKey) {
  const textarea = $(`site${idPrefix === 'allowlist' ? 'Allowlist' : 'Blocklist'}`);
  const result = SiteUtils.validateDomainListText(textarea.value);
  const ok = showListValidation(idPrefix, result);
  if (!ok) return;

  await saveSettings({
    [fieldKey]: result.valid,
    dataSaverPreset: 'custom'
  });
  updatePresetButtons('custom');
}

async function init() {
  const meta = await chrome.runtime.sendMessage({ type: 'getMeta' });
  const settings = await DataSaverStorage.getSettings();
  fillForm(settings);
  await loadStats();

  $('privacyLink').href = VERDANT_PRIVACY_POLICY_URL;
  $('privacyLink').addEventListener('click', (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: VERDANT_PRIVACY_POLICY_URL });
  });

  for (const id of TOGGLE_IDS) {
    $(id).addEventListener('change', async () => {
      const next = readForm();
      if (id === 'blockAds' && !next.blockAds) {
        next.blockAdsExtended = false;
        $('blockAdsExtended').checked = false;
      }
      setFeatureSectionEnabled(next.masterEnabled);
      if (id === 'syncSettings') updateSyncHint(next.syncSettings);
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

  $('siteAllowlist').addEventListener('blur', () => handleListBlur('allowlist', 'siteAllowlist'));
  $('siteBlocklist').addEventListener('blur', () => handleListBlur('blocklist', 'siteBlocklist'));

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

  const openReview = () => chrome.tabs.create({ url: VERDANT_STORE_REVIEW_URL });

  $('leaveReview').addEventListener('click', openReview);
  $('reviewBannerLeave').addEventListener('click', openReview);
  $('reviewBannerSnooze').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({
      type: 'snoozeReviewPrompt',
      days: REVIEW_PROMPT_SNOOZE_DAYS
    });
    $('reviewBanner').hidden = true;
  });

  refreshListMeta(settings, meta.dynamicDomainWarnThreshold);
}

init();