const LazyImages = (() => {
  let observer = null;
  let rafScheduled = false;
  const pendingRoots = new Set();

  function applyToImage(img) {
    if (img.loading !== 'lazy') {
      img.loading = 'lazy';
    }
  }

  function processRoot(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.tagName === 'IMG') {
      applyToImage(node);
    } else if (node.querySelectorAll) {
      node.querySelectorAll('img').forEach(applyToImage);
    }
  }

  function flushPending() {
    rafScheduled = false;
    for (const node of pendingRoots) {
      processRoot(node);
    }
    pendingRoots.clear();
  }

  function queueNode(node) {
    pendingRoots.add(node);
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(flushPending);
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
          queueNode(node);
        }
      }
    });

    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function stop() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    pendingRoots.clear();
    rafScheduled = false;
  }

  return { start, stop };
})();