const TARGET_URLS = {
  xiaohongshu: 'https://creator.xiaohongshu.com/publish/publish?from=tab_switch&target=image',
  douyin: 'https://creator.douyin.com/creator-micro/content/upload?default-tab=3',
  x: 'https://x.com/compose/post',
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'AI_PULSE_OPEN_AND_AUTOFILL') return false;

  const payload = message.payload;
  if (
    !payload ||
    (payload.platform !== 'xiaohongshu' &&
      payload.platform !== 'douyin' &&
      payload.platform !== 'x')
  ) {
    sendResponse({ ok: false, error: '无效的发布平台参数' });
    return false;
  }

  const draft = {
    ...payload,
    createdAt: Date.now(),
  };

  chrome.storage.local.set({ aiPulsePendingDraft: draft }, () => {
    if (chrome.runtime.lastError) {
      sendResponse({ ok: false, error: chrome.runtime.lastError.message });
      return;
    }
    const url = TARGET_URLS[payload.platform];
    chrome.tabs.create({ url, active: true }, (tab) => {
      if (chrome.runtime.lastError) {
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      sendResponse({ ok: true, tabId: tab?.id ?? null });
    });
  });

  return true;
});
