(() => {
  const U = window.__AI_PULSE_AUTOFILL__;
  if (!U) return;

  let cachedDraft = null;
  let running = false;

  function findDouyinTitleInput() {
    const selectors = [
      'input[placeholder*="填写作品标题"]',
      'input[placeholder*="作品标题"]',
      'input[placeholder*="好的作品标题"]',
      'input[placeholder*="标题"]',
      '.semi-input[type="text"]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function findDouyinBodyEditor() {
    const selectors = [
      '.zone-container [contenteditable="true"]',
      '[data-slate-editor="true"]',
      '.DraftEditor-root [contenteditable="true"]',
      '.ace-line',
      '[contenteditable="true"][data-placeholder*="作品简介"]',
      '[contenteditable="true"]',
      'textarea[placeholder*="作品简介"]',
      'textarea',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) {
        return el.closest('[contenteditable="true"]') || el;
      }
    }
    return null;
  }

  async function runAutofill(draft, hud) {
    if (running || !draft) return;
    running = true;
    try {
      if (location.pathname.includes('login') || document.body.innerText.includes('扫码登录')) {
        hud.setStatus(
          '请先在抖音创作者服务平台扫码登录；登录后会自动继续填充，或点击下方「重新自动填充」。',
          'warn'
        );
        running = false;
        return;
      }

      hud.setStatus('1/3 正在切换到抖音「发布图文」模式...');
      await U.sleep(1100);
      U.clickElementByText(['发布图文', '图文']);
      await U.sleep(1000);

      // Step 2: Upload 4 HD PNG slides into Douyin Image Post uploader
      const images = Array.isArray(draft.images) ? draft.images : [];
      if (images.length > 0) {
        hud.setStatus(`2/3 正在自动上传 ${images.length} 张高清图文...`);
        const fileInput = await U.waitFor(() => U.findImageFileInput(), 12000, 350);
        if (fileInput) {
          U.injectImagesToInput(fileInput, images);
          await U.sleep(2800);
        } else {
          hud.setStatus('未检测到抖音图片上传框，请点「发布图文」后再点「重新自动填充」。', 'warn');
        }
      }

      // Step 3: Fill Title & Body + Hashtags
      hud.setStatus('3/3 正在自动填入抖音标题、正文与话题标签...');
      const titleInput = await U.waitFor(() => findDouyinTitleInput(), 16000, 400);
      const bodyEditor = await U.waitFor(() => findDouyinBodyEditor(), 10000, 400);

      const safeTitle = Array.from((draft.title || '').trim()).slice(0, 30).join('');
      const fullBody = [draft.body || '', draft.hashtags || ''].filter(Boolean).join('\n\n');

      let filledTitle = false;
      let filledBody = false;

      if (titleInput && safeTitle) {
        filledTitle = U.setNativeInputValue(titleInput, safeTitle);
      }

      if (bodyEditor && fullBody) {
        if (bodyEditor.tagName === 'TEXTAREA' || bodyEditor.tagName === 'INPUT') {
          filledBody = U.setNativeInputValue(bodyEditor, fullBody);
        } else {
          filledBody = U.setContentEditableText(bodyEditor, fullBody);
        }
      }

      if (filledTitle || filledBody) {
        hud.setStatus(
          `✅ 已自动填好抖音 ${images.length} 张图文 + 标题 + 正文！请审核内容与配乐，确认无误后直接点底部红色「发布」按钮即可。`,
          'success'
        );
        chrome.storage.local.remove('aiPulsePendingDraft');
      } else {
        hud.setStatus(
          '等待抖音图文编辑器加载完成后，点击下方「重新自动填充」即可一键填入标题与正文。',
          'warn'
        );
      }
    } catch (err) {
      hud.setStatus(`自动填稿异常：${err?.message || err}，可点击「重新自动填充」重试。`, 'warn');
    } finally {
      running = false;
    }
  }

  chrome.storage.local.get('aiPulsePendingDraft', (res) => {
    const draft = res?.aiPulsePendingDraft;
    if (!draft || draft.platform !== 'douyin') return;
    if (Date.now() - (draft.createdAt || 0) > 15 * 60 * 1000) return;

    cachedDraft = draft;
    const hud = U.createHud({
      platformName: '抖音',
      onRetry: () => void runAutofill(cachedDraft, hud),
    });
    void runAutofill(cachedDraft, hud);
  });
})();
