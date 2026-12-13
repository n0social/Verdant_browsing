const LazyImages = (() => {
  let observer = null;

  function applyToImage(img) {
    if (img.loading !== 'lazy') {
      img.loading = 'lazy';
    }
  }

  function applyToAll() {
    document.querySelectorAll('img').forEach(applyToImage);
  }

  function start() {
    applyToAll();

    if (observer) return;

    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.tagName === 'IMG') {
            applyToImage(node);
          } else if (node.querySelectorAll) {
            node.querySelectorAll('img').forEach(applyToImage);
          }
        }
      }
    });

    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function stop() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  return { start, stop };
})();
