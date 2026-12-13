const DataSaverStats = (() => {
  const AVG_BYTES_PER_BLOCK = 51200;

  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  async function getStats() {
    const today = todayKey();
    const { stats } = await chrome.storage.local.get('stats');
    if (!stats || stats.date !== today) {
      return { date: today, blockedCount: 0, estimatedBytesSaved: 0 };
    }
    return stats;
  }

  async function saveStats(stats) {
    await chrome.storage.local.set({ stats });
    return stats;
  }

  async function recordBlockedRequest() {
    const stats = await getStats();
    stats.blockedCount += 1;
    stats.estimatedBytesSaved += AVG_BYTES_PER_BLOCK;
    return saveStats(stats);
  }

  async function resetStats() {
    return saveStats({
      date: todayKey(),
      blockedCount: 0,
      estimatedBytesSaved: 0
    });
  }

  function formatBytes(bytes) {
    if (bytes >= 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
    }
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    if (bytes >= 1024) {
      return `${Math.round(bytes / 1024)} KB`;
    }
    return `${bytes} B`;
  }

  function formatBadgeText(stats, masterEnabled) {
    if (!masterEnabled) return '';
    if (stats.blockedCount === 0) return 'ON';

    const mb = stats.estimatedBytesSaved / (1024 * 1024);
    if (mb >= 10) return `${Math.round(mb)}M`;
    if (mb >= 1) return `${mb.toFixed(1)}M`;
    return String(Math.min(stats.blockedCount, 999));
  }

  function formatSummary(stats) {
    const blocked = stats.blockedCount.toLocaleString();
    const saved = formatBytes(stats.estimatedBytesSaved);
    return `~${saved} saved today (${blocked} blocked)`;
  }

  return {
    getStats,
    recordBlockedRequest,
    resetStats,
    formatBytes,
    formatBadgeText,
    formatSummary
  };
})();
