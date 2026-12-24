(() => {
  const U = window.__AI_PULSE_AUTOFILL__;
  if (!U) return;

  let cachedDraft = null;
  let running = false;

  function findTweetEditable(index) {
    const host = document.querySelector(`[data-testid="tweetTextarea_${index}"]`);
    if (!host) return null;
    if (host.getAttribute('contenteditable') === 'true') return host;
    return host.querySelector('[contenteditable="true"]') || host;
  }

  function findXFileInput() {
    return (
      document.querySelector('input[data-testid="fileInput"]') ||
      document.querySelector('input[type="file"][accept*="image"]') ||
      U.findImageFileInput()
    );
  }

  async function fillDraftJsEditor(editable, text) {
    if (!editable || !text) return false;
    editable.click();
    editable.focus();
    await U.sleep(160);

    // Clear existing text if re-running
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editable);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('delete', false);
    } catch {
      // ignore
    }

    // Draft.js handles synthetic ClipboardEvent('paste') most reliably without losing newlines
    let pasted = false;
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const evt = new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      });
      editable.dispatchEvent(evt);
      await U.sleep(180);
      pasted = (editable.textContent || '').trim().length >= Math.min(8, text.trim().length);
    } catch {
      pasted = false;
    }

    if (!pasted) {
      U.setContentEditableText(editable, text);
      await U.sleep(180);
    }

    return (editable.textContent || '').trim().length > 0;
  }

  async function runAutofill(draft, hud) {
    if (running || !draft) return;
    running = true;
    try {
      if (location.pathname.includes('/login') || location.pathname.includes('/i/flow/login')) {
        hud.setStatus(
          '请先登录你的 X (Twitter) 账号；登录跳转后若未自动开始，请点击下方「重新自动填充」。',
          'warn'
        );
        running = false;
        return;
      }

      hud.setStatus('1/3 正在等待 X 发推编辑器加载...');
      const firstBox = await U.waitFor(() => findTweetEditable(0), 16000, 350);
      if (!firstBox) {
        hud.setStatus(
          '未检测到 X 发推输入框，请先确认已登录 X 并打开发帖框，然后点击「重新自动填充」。',
          'warn'
        );
        running = false;
        return;
      }

      // Step 2: Upload 16:9 HD Infographic Card(s) to Tweet 1
      const images = Array.isArray(draft.images) ? draft.images : [];
      if (images.length > 0) {
        hud.setStatus(`2/3 正在自动上传 ${images.length} 张 16:9 高清深度信息图...`);
        const fileInput = await U.waitFor(() => findXFileInput(), 8000, 300);
        if (fileInput) {
          U.injectImagesToInput(fileInput, images);
          await U.sleep(1600);
        }
      }

      // Step 3: Fill Single Post OR 4-Tweet Thread
      const isThread =
        draft.xMode === 'thread' &&
        Array.isArray(draft.threadTweets) &&
        draft.threadTweets.length > 1;

      if (isThread) {
        hud.setStatus(`3/3 正在自动填充 ${draft.threadTweets.length} 连推 Thread...`);
        let filledCount = 0;

        for (let i = 0; i < draft.threadTweets.length; i++) {
          if (i > 0) {
            const addBtn = await U.waitFor(
              () => document.querySelector('[data-testid="addButton"]'),
              6000,
              250
            );
            if (!addBtn) break;
            addBtn.click();
            await U.sleep(450);
          }

          const box = await U.waitFor(() => findTweetEditable(i), 8000, 250);
          if (!box) break;
          const ok = await fillDraftJsEditor(box, draft.threadTweets[i]);
          if (ok) filledCount += 1;
          await U.sleep(300);
        }

        if (filledCount > 0) {
          hud.setStatus(
            `✅ 已自动填好 ${filledCount}/${draft.threadTweets.length} 条连推 Thread + ${images.length} 张 16:9 配图！请审核无误后点击蓝色「发帖 / Post」按钮即可。`,
            'success'
          );
          chrome.storage.local.remove('aiPulsePendingDraft');
        } else {
          hud.setStatus('未能写入 Thread 文本框，请点击页面输入框后点「重新自动填充」。', 'warn');
        }
      } else {
        hud.setStatus('3/3 正在自动填入 X 深度推文...');
        const ok = await fillDraftJsEditor(firstBox, draft.body || '');
        if (ok) {
          hud.setStatus(
            `✅ 已自动填好 X 深度推文 + ${images.length} 张 16:9 配图！请审核内容，确认无误后点击蓝色「发帖 / Post」按钮即可。`,
            'success'
          );
          chrome.storage.local.remove('aiPulsePendingDraft');
        } else {
          hud.setStatus('未能写入 X 输入框，请先点一下输入框再点击「重新自动填充」。', 'warn');
        }
      }
    } catch (err) {
      hud.setStatus(`自动填稿异常：${err?.message || err}，可点击「重新自动填充」重试。`, 'warn');
    } finally {
      running = false;
    }
  }

  chrome.storage.local.get('aiPulsePendingDraft', (res) => {
    const draft = res?.aiPulsePendingDraft;
    if (!draft || draft.platform !== 'x') return;
    if (Date.now() - (draft.createdAt || 0) > 15 * 60 * 1000) return;

    cachedDraft = draft;
    const hud = U.createHud({
      platformName: 'X (Twitter)',
      onRetry: () => void runAutofill(cachedDraft, hud),
    });
    void runAutofill(cachedDraft, hud);
  });
})();
