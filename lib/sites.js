/**
 * Domain normalization and hostname matching for allow/block lists.
 * Safe to include in multiple content-script bundles on the same page.
 */
(function initSiteUtils() {
  if (globalThis.SiteUtils) return;

  globalThis.SiteUtils = {
    normalizeDomain(input) {
      if (!input || typeof input !== 'string') return '';
      let domain = input.trim().toLowerCase();
      domain = domain.replace(/^https?:\/\//, '');
      domain = domain.replace(/\/.*$/, '');
      domain = domain.replace(/^www\./, '');
      domain = domain.split(':')[0];
      return domain;
    },

    parseDomainList(text) {
      if (!text) return [];
      if (Array.isArray(text)) {
        return [...new Set(text.map(globalThis.SiteUtils.normalizeDomain).filter(Boolean))];
      }
      return [...new Set(
        text.split(/[\n,]+/).map(globalThis.SiteUtils.normalizeDomain).filter(Boolean)
      )];
    },

    formatDomainList(domains) {
      return (domains || []).join('\n');
    },

    /** Returns { valid, invalidLines } for textarea editing feedback. */
    validateDomainListText(text) {
      const invalidLines = [];
      const valid = [];

      if (!text) return { valid, invalidLines };

      const lines = text.split(/\n/);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (/[\s/]/.test(line.replace(/^https?:\/\//i, ''))) {
          invalidLines.push(raw);
          continue;
        }
        const normalized = globalThis.SiteUtils.normalizeDomain(line);
        if (
          !normalized ||
          !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(normalized)
        ) {
          invalidLines.push(raw);
          continue;
        }
        valid.push(normalized);
      }

      return { valid: [...new Set(valid)], invalidLines };
    },

    hostnameMatchesList(hostname, domains) {
      if (!hostname || !domains?.length) return false;
      const host = hostname.toLowerCase().replace(/^www\./, '');
      return domains.some((entry) => {
        const domain = globalThis.SiteUtils.normalizeDomain(entry);
        if (!domain) return false;
        return host === domain || host.endsWith('.' + domain);
      });
    }
  };
})();

var SiteUtils = globalThis.SiteUtils;
