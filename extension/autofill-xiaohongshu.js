(() => {
  const U = window.__AI_PULSE_AUTOFILL__;
  if (!U) return;

  let cachedDraft = null;
  let running = false;

  function findXhsTitleInput() {
    const selectors = [
      'input[placeholder*="填写标题"]',
      'input[placeholder*="标题"]',
      'input.d-text',
      'input.c-input_inner',
      'input[maxlength="20"]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function findXhsBodyEditor() {
    const selectors = [
      '.tiptap.ProseMirror[contenteditable="true"]',
      '.ProseMirror[contenteditable="true"]',
      '.ql-editor[contenteditable="true"]',
      '#post-textarea',
      '[contenteditable="true"][data-placeholder*="正文"]',
      '[contenteditable="true"]',
      'textarea[placeholder*="正文"]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  async function runAutofill(draft, hud) {
    if (running || !draft) return;
    running = true;
    try {
      // Check if user needs to sign in first
      if (location.pathname.includes('/login')) {
        hud.setStatus(
          '请先扫码登录小红书创作者平台；登录跳回发布页后会自动填充（或点击下方「重新自动填充」）。',
          'warn'
        );
        running = false;
        return;
      }

      hud.setStatus('1/3 正在切换到「上传图文」标签页...');
      await U.sleep(1000);
      U.clickElementByText(['上传图文', '图文']);
      await U.sleep(900);

      // Step 2: Upload 4 HD PNG slides
      const images = Array.isArray(draft.images) ? draft.images : [];
      if (images.length > 0) {
        hud.setStatus(`2/3 正在自动上传 ${images.length} 张高清图文封面...`);
        const fileInput = await U.waitFor(() => U.findImageFileInput(), 12000, 350);
        if (fileInput) {
          U.injectImagesToInput(fileInput, images);
          await U.sleep(2600);
        } else {
          hud.setStatus('未检测到图片上传框，请手动切到「上传图文」后点击「重新自动填充」。', 'warn');
        }
      }

      // Step 3: Fill Title (strictly <= 20 chars) & Body + Hashtags
      hud.setStatus('3/3 正在自动填入标题、正文与话题标签...');
      const titleInput = await U.waitFor(() => findXhsTitleInput(), 16000, 400);
      const bodyEditor = await U.waitFor(() => findXhsBodyEditor(), 10000, 400);

      const safeTitle = Array.from((draft.title || '').trim()).slice(0, 20).join('');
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
          `✅ 已自动填好 ${images.length} 张图文 + 标题 + 正文！请审核内容，确认无误后直接点击小红书红色「发布」按钮即可。`,
          'success'
        );
        chrome.storage.local.remove('aiPulsePendingDraft');
      } else {
        hud.setStatus(
          '页面编辑器仍在加载中，等待图片上传完成后请点下方「重新自动填充」一键填入标题与正文。',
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
    if (!draft || draft.platform !== 'xiaohongshu') return;
    if (Date.now() - (draft.createdAt || 0) > 15 * 60 * 1000) return;

    cachedDraft = draft;
    const hud = U.createHud({
      platformName: '小红书',
      onRetry: () => void runAutofill(cachedDraft, hud),
    });
    void runAutofill(cachedDraft, hud);
  });
})();
