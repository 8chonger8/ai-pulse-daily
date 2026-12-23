(() => {
  const EXT_VERSION = '1.0.0';

  // Expose presence marker to the AI Pulse web page
  document.documentElement.dataset.aiPulseExtension = EXT_VERSION;
  window.postMessage({ type: 'AI_PULSE_EXT_READY', version: EXT_VERSION }, '*');

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') return;

    if (event.data.type === 'AI_PULSE_EXT_PING') {
      document.documentElement.dataset.aiPulseExtension = EXT_VERSION;
      window.postMessage({ type: 'AI_PULSE_EXT_READY', version: EXT_VERSION }, '*');
      return;
    }

    if (event.data.type === 'AI_PULSE_PUBLISH_DRAFT') {
      const requestId = event.data.requestId;
      chrome.runtime.sendMessage(
        { type: 'AI_PULSE_OPEN_AND_AUTOFILL', payload: event.data.payload },
        (response) => {
          const err = chrome.runtime.lastError?.message;
          window.postMessage(
            {
              type: 'AI_PULSE_PUBLISH_ACK',
              requestId,
              ok: Boolean(response?.ok && !err),
              error: err || response?.error || '',
            },
            '*'
          );
        }
      );
    }
  });
})();
