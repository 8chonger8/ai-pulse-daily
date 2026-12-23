window.__AI_PULSE_AUTOFILL__ = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitFor(fn, timeoutMs = 15000, intervalMs = 300) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const res = fn();
      if (res) return res;
      await sleep(intervalMs);
    }
    return null;
  }

  function dataUrlToFile(dataUrl, filename) {
    const [meta, base64] = dataUrl.split(',');
    const mimeMatch = meta.match(/data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], filename, { type: mime, lastModified: Date.now() });
  }

  function setNativeInputValue(el, value) {
    if (!el) return false;
    el.focus();
    const proto =
      el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function setContentEditableText(el, text) {
    if (!el) return false;
    el.focus();

    // Select existing content & clear cleanly
    try {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand('delete', false);
    } catch {
      // ignore
    }

    // Preferred path: execCommand('insertText') triggers ProseMirror / TipTap / Quill / Slate listeners cleanly
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch {
      ok = false;
    }

    // Fallback 1: synthetic paste event (works for Draft.js / Lexical / Slate)
    if (!ok || !(el.textContent || '').trim()) {
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        const pasteEvt = new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        el.dispatchEvent(pasteEvt);
      } catch {
        // ignore
      }
    }

    // Fallback 2: direct paragraphs + input event
    if (!(el.textContent || '').trim()) {
      el.innerHTML = '';
      for (const line of text.split('\n')) {
        const p = document.createElement('p');
        p.textContent = line || '\u200B';
        el.appendChild(p);
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    }

    return Boolean((el.textContent || '').trim());
  }

  function injectImagesToInput(fileInput, images) {
    if (!fileInput || !Array.isArray(images) || images.length === 0) return false;
    const dt = new DataTransfer();
    for (const img of images) {
      if (!img?.dataUrl) continue;
      dt.items.add(dataUrlToFile(img.dataUrl, img.filename || 'ai-pulse-slide.png'));
    }
    if (dt.files.length === 0) return false;
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event('input', { bubbles: true }));
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function clickElementByText(patterns) {
    const candidates = Array.from(
      document.querySelectorAll('button, [role="tab"], a, span, div')
    );
    for (const pat of patterns) {
      const match = candidates.find((el) => {
        if (el.children.length > 2) return false;
        const txt = (el.textContent || '').trim();
        if (!txt || txt.length > 14) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        return typeof pat === 'string' ? txt === pat : pat.test(txt);
      });
      if (match) {
        match.click();
        return true;
      }
    }
    return false;
  }

  function findImageFileInput() {
    const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
    if (inputs.length === 0) return null;
    const imageAccept = inputs.find((inp) => {
      const acc = (inp.getAttribute('accept') || '').toLowerCase();
      return acc.includes('image') || acc.includes('png') || acc.includes('jpg') || acc.includes('jpeg');
    });
    if (imageAccept) return imageAccept;
    const nonVideo = inputs.find((inp) => {
      const acc = (inp.getAttribute('accept') || '').toLowerCase();
      return !acc.includes('video') && !acc.includes('mp4');
    });
    return nonVideo || inputs[0];
  }

  function createHud({ platformName, onRetry }) {
    const existing = document.getElementById('ai-pulse-autofill-hud');
    if (existing) existing.remove();

    const hud = document.createElement('div');
    hud.id = 'ai-pulse-autofill-hud';
    hud.style.cssText = [
      'position:fixed',
      'top:16px',
      'right:16px',
      'z-index:2147483647',
      'width:340px',
      'background:#111113',
      'color:#ffffff',
      'border:1px solid rgba(255,255,255,0.18)',
      'border-radius:14px',
      'padding:14px 16px',
      'box-shadow:0 16px 40px rgba(0,0,0,0.35)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC",sans-serif',
      'font-size:12.5px',
      'line-height:1.5',
    ].join(';');

    hud.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
        <div style="font-weight:700;display:flex;align-items:center;gap:6px;">
          <span style="color:#00dfd8;">▲</span>
          <span>AI Pulse · ${platformName}自动填稿</span>
        </div>
        <button id="ai-pulse-hud-close" style="background:none;border:none;color:#a1a1aa;cursor:pointer;font-size:16px;line-height:1;">×</button>
      </div>
      <div id="ai-pulse-hud-status" style="color:#e4e4e7;margin-bottom:10px;">正在准备自动上传图文与填充文案...</div>
      <div style="display:flex;gap:8px;">
        <button id="ai-pulse-hud-retry" style="flex:1;background:#0070f3;color:#fff;border:none;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:600;cursor:pointer;">重新自动填充</button>
      </div>
    `;

    document.body.appendChild(hud);
    hud.querySelector('#ai-pulse-hud-close')?.addEventListener('click', () => hud.remove());
    hud.querySelector('#ai-pulse-hud-retry')?.addEventListener('click', () => onRetry());

    return {
      setStatus(text, tone = 'info') {
        const el = hud.querySelector('#ai-pulse-hud-status');
        if (!el) return;
        el.textContent = text;
        el.style.color =
          tone === 'success' ? '#4ade80' : tone === 'warn' ? '#fbbf24' : '#e4e4e7';
      },
    };
  }

  return {
    sleep,
    waitFor,
    setNativeInputValue,
    setContentEditableText,
    injectImagesToInput,
    clickElementByText,
    findImageFileInput,
    createHud,
  };
})();
