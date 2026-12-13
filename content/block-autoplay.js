const BlockAutoplay = (() => {
  let observer = null;

  function pauseElement(el) {
    if (!(el instanceof HTMLMediaElement)) return;
    el.autoplay = false;
    el.removeAttribute('autoplay');
    if (!el.paused && !el.dataset.dataSaverUserStarted) {
      el.pause();
    }
  }

  function markUserStarted(el) {
    el.dataset.dataSaverUserStarted = '1';
  }

  function bindMedia(el) {
    if (el.dataset.dataSaverAutoplayBound) return;
    el.dataset.dataSaverAutoplayBound = '1';
    el.addEventListener('play', () => markUserStarted(el), { once: true });
    pauseElement(el);
  }

  function applyToAll() {
    document.querySelectorAll('video, audio').forEach(bindMedia);
  }

  function start() {
    applyToAll();

    if (observer) return;

    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.matches?.('video, audio')) {
            bindMedia(node);
          } else if (node.querySelectorAll) {
            node.querySelectorAll('video, audio').forEach(bindMedia);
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
