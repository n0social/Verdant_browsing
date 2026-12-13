const GenericVideoCap = (() => {
  let observer = null;
  let maxHeight = 480;

  function applyToVideo(video) {
    if (!(video instanceof HTMLVideoElement)) return;
    if (video.dataset.dataSaverVideoCapBound) return;

    video.dataset.dataSaverVideoCapBound = '1';
    video.preload = 'metadata';
    video.setAttribute('preload', 'metadata');

    if (maxHeight > 0) {
      video.style.maxHeight = `${maxHeight}px`;
      video.style.width = '100%';
      video.style.height = 'auto';
      video.style.objectFit = 'contain';
    }
  }

  function applyToAll() {
    document.querySelectorAll('video').forEach(applyToVideo);
  }

  function start(options = {}) {
    maxHeight = options.maxHeight || 480;
    applyToAll();

    if (observer) return;

    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.tagName === 'VIDEO') {
            applyToVideo(node);
          } else if (node.querySelectorAll) {
            node.querySelectorAll('video').forEach(applyToVideo);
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
