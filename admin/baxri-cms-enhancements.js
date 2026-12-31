/* Baxri CMS safety and authoring enhancements. Browser-local backups never leave this device. */
(() => {
  'use strict';

  const BACKUP_KEY = 'baxri:cms:article-draft-backup:v2';
  const LEGACY_BACKUP_KEY = 'baxri:cms:article-draft-backup:v1';
  const SAVE_DELAY = 1400;
  let timer = 0;
  let lastSnapshot = '';
  let panel;
  let launcher;
  let initialized = false;

  const root = () => document.querySelector('#nc-root') || document.body;
  const fieldsRoot = () => root();
  const bodyTextareas = () => [...fieldsRoot().querySelectorAll('textarea')].filter(el => {
    const hint = `${el.name || ''} ${el.id || ''} ${el.getAttribute('aria-label') || ''} ${el.placeholder || ''}`;
    return /(^|[\s_-])body($|[\s_-])|article body|markdown/i.test(hint) || !!el.closest('[data-testid*="markdown"], [class*="Markdown"]');
  });
  const codeMirror = () => fieldsRoot().querySelector('.CodeMirror');
  const getBody = () => {
    const cm = codeMirror();
    if (cm?.CodeMirror && typeof cm.CodeMirror.getValue === 'function') return cm.CodeMirror.getValue();
    const areas = bodyTextareas();
    if (areas.length) return areas.sort((a, b) => (b.value || '').length - (a.value || '').length)[0].value || '';
    const editable = fieldsRoot().querySelector('[contenteditable="true"].cm-content, .cm-editor [contenteditable="true"]');
    return editable?.innerText || '';
  };
  const getFields = () => {
    const data = {};
    fieldsRoot().querySelectorAll('input, textarea, select').forEach((el, i) => {
      if (el.type === 'file' || el.type === 'password' || el.closest('[data-testid*="media"]')) return;
      const key = el.name || el.id || el.getAttribute('aria-label') || `field-${i}`;
      if (el.type === 'checkbox' || el.type === 'radio') data[key] = { type: el.type, checked: el.checked };
      else data[key] = { type: el.tagName.toLowerCase(), value: el.value };
    });
    return data;
  };
  const getIdentity = fields => {
    const title = Object.entries(fields).find(([key, item]) => /title|headline/i.test(key) && item?.value)?.[1]?.value;
    return String(title || 'Untitled article').slice(0, 120);
  };
  const updatePanelStatus = message => {
    const status = panel?.querySelector('[data-baxri-status]');
    if (status) status.textContent = message;
  };
  const snapshot = () => {
    const body = getBody();
    if (!body.trim()) return null;
    const fields = getFields();
    return { version: 2, savedAt: new Date().toISOString(), titleHint: getIdentity(fields), fields, body };
  };
  const readBackup = () => {
    try {
      const current = localStorage.getItem(BACKUP_KEY);
      if (current) return JSON.parse(current);
      const legacy = localStorage.getItem(LEGACY_BACKUP_KEY);
      if (!legacy) return null;
      const parsed = JSON.parse(legacy);
      if (parsed?.body) localStorage.setItem(BACKUP_KEY, JSON.stringify({ ...parsed, version: 2 }));
      return parsed;
    } catch { return null; }
  };
  const writeBackup = () => {
    try {
      const value = snapshot();
      if (!value) return false;
      const encoded = JSON.stringify(value);
      if (encoded !== lastSnapshot) localStorage.setItem(BACKUP_KEY, encoded);
      const stored = localStorage.getItem(BACKUP_KEY);
      if (!stored) throw new Error('Backup read-back failed');
      const verified = JSON.parse(stored);
      if (verified.version !== value.version || verified.body !== value.body ||
          verified.titleHint !== value.titleHint || JSON.stringify(verified.fields) !== JSON.stringify(value.fields)) {
        throw new Error('Backup verification failed');
      }
      lastSnapshot = stored;
      updatePanelStatus(`Backup saved and verified · ${new Date(value.savedAt).toLocaleTimeString()}`);
      return true;
    } catch {
      updatePanelStatus('Backup failed: browser storage may be unavailable or full. Copy your article text somewhere safe.');
      return false;
    }
  };
  const scheduleBackup = () => {
    clearTimeout(timer);
    timer = setTimeout(writeBackup, SAVE_DELAY);
  };
  const setNativeValue = (el, value) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, value ?? ''); else el.value = value ?? '';
  };
  const setField = (key, item) => {
    const candidates = [...fieldsRoot().querySelectorAll('input, textarea, select')];
    const el = candidates.find((node, i) => (node.name || node.id || node.getAttribute('aria-label') || `field-${i}`) === key);
    if (!el) return;
    if (item.type === 'checkbox' || item.type === 'radio') el.checked = !!item.checked;
    else setNativeValue(el, item.value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const applyBody = body => {
    // CodeMirror 5 (legacy Decap editor)
    const cm5 = codeMirror();
    if (cm5?.CodeMirror && typeof cm5.CodeMirror.setValue === 'function') {
      cm5.CodeMirror.setValue(body);
      cm5.CodeMirror.save?.();
      return true;
    }

    // CodeMirror 6 (Decap 3.x Markdown editor). Use the editable surface so
    // the editor receives a real input event and updates its internal state.
    const cm6 = fieldsRoot().querySelector('.cm-editor .cm-content[contenteditable="true"]');
    if (cm6) {
      cm6.focus();
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(cm6);
      selection?.removeAllRanges();
      selection?.addRange(range);
      let inserted = false;
      try { inserted = document.execCommand('insertText', false, body); } catch { inserted = false; }
      if (!inserted) {
        cm6.textContent = body;
        cm6.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: body }));
      }
      cm6.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    // Plain textarea fallback.
    const area = bodyTextareas().sort((a, b) => (b.value || '').length - (a.value || '').length)[0];
    if (area) {
      setNativeValue(area, body);
      area.dispatchEvent(new Event('input', { bubbles: true }));
      area.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    return false;
  };
  const restoreBackup = () => {
    const backup = readBackup();
    if (!backup?.body) {
      updatePanelStatus('No usable article backup was found in this browser.');
      return;
    }
    if (!confirm(`Restore the local Baxri article backup “${backup.titleHint || 'Untitled article'}” from ${new Date(backup.savedAt).toLocaleString()}? Current editor values may be replaced.`)) return;
    Object.entries(backup.fields || {}).forEach(([key, value]) => setField(key, value));
    const restored = applyBody(backup.body);
    if (!restored) {
      updatePanelStatus('Backup is available, but the article body editor is not ready. Open the article editor and try Restore again.');
      return;
    }
    setTimeout(() => {
      applyBody(backup.body);
      updatePanelStatus('Backup restored into the editor. Check the article, then use CMS Save to commit it to GitHub.');
    }, 350);
  };
  const removeBackup = () => {
    if (!confirm('Delete the browser-local article backup?')) return;
    localStorage.removeItem(BACKUP_KEY);
    localStorage.removeItem(LEGACY_BACKUP_KEY);
    lastSnapshot = '';
    updatePanelStatus('Local backup deleted.');
  };
  const setPanelOpen = open => {
    if (!panel || !launcher) return;
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    launcher.textContent = open ? 'Close draft safety' : 'Draft safety';
  };
  const mountPanel = () => {
    if (panel || !document.body) return;
    launcher = document.createElement('button');
    launcher.id = 'baxri-cms-safety-launcher';
    launcher.type = 'button';
    launcher.textContent = 'Draft safety';
    launcher.setAttribute('aria-controls', 'baxri-cms-safety-panel');
    launcher.setAttribute('aria-expanded', 'false');
    panel = document.createElement('aside');
    panel.id = 'baxri-cms-safety-panel';
    panel.hidden = true;
    panel.innerHTML = `<div class="baxri-cms-panel-heading"><strong class="baxri-cms-panel-title">Baxri Draft Safety</strong><button type="button" data-baxri-close aria-label="Close draft safety panel">×</button></div><div data-baxri-status aria-live="polite">Local backup activates after article text is entered.</div><div class="baxri-cms-panel-actions"><button type="button" data-baxri-restore>Restore backup</button><button type="button" data-baxri-backup>Backup now</button><button type="button" data-baxri-delete>Delete backup</button></div><small>Backup stays in this browser on this device. CMS Save is still required to commit.</small>`;
    document.body.append(launcher, panel);
    launcher.addEventListener('click', () => setPanelOpen(panel.hidden));
    panel.querySelector('[data-baxri-close]').addEventListener('click', () => setPanelOpen(false));
    panel.querySelector('[data-baxri-restore]').addEventListener('click', restoreBackup);
    panel.querySelector('[data-baxri-backup]').addEventListener('click', () => {
      if (!getBody().trim()) updatePanelStatus('Enter article text first; an empty backup will not replace your previous backup.');
      else if (writeBackup()) updatePanelStatus('Backup saved and verified.');
    });
    panel.querySelector('[data-baxri-delete]').addEventListener('click', removeBackup);
    const saved = readBackup();
    if (saved?.body) updatePanelStatus(`Backup found · ${new Date(saved.savedAt).toLocaleString()}`);
  };

  const registerColorComponent = () => {
    const CMS = window.CMS;
    if (!CMS || typeof CMS.registerEditorComponent !== 'function' || window.__baxriColorComponentRegistered) return;
    CMS.registerEditorComponent({
      id: 'baxri-text-color',
      label: 'Text colour',
      fields: [
        { name: 'text', label: 'Text', widget: 'string' },
        { name: 'color', label: 'Colour', widget: 'color', default: '#8db5ff' }
      ],
      pattern: /^\[\[color=(#[0-9a-fA-F]{6})\]\]([\s\S]+?)\[\[\/color\]\]$/,
      fromBlock: match => ({ color: match[1], text: match[2] }),
      toBlock: obj => `[[color=${/^#[0-9a-fA-F]{6}$/.test(obj.color || '') ? obj.color : '#8db5ff'}]]${obj.text || ''}[[/color]]`,
      toPreview: obj => `<span style="color:${/^#[0-9a-fA-F]{6}$/.test(obj.color || '') ? obj.color : '#8db5ff'}">${String(obj.text || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</span>`
    });
    window.__baxriColorComponentRegistered = true;
  };

  const boot = () => {
    if (initialized) return;
    initialized = true;
    registerColorComponent();
    // Decap is deliberately initialized only after custom editor components are registered.
    if (window.CMS && typeof window.CMS.init === 'function' && !window.__baxriCMSInitialized) {
      window.__baxriCMSInitialized = true;
      window.CMS.init();
    }
    mountPanel();
    document.addEventListener('input', scheduleBackup, true);
    document.addEventListener('change', scheduleBackup, true);
    document.addEventListener('paste', () => setTimeout(scheduleBackup, 250), true);
    window.addEventListener('beforeunload', () => { if (getBody().trim()) writeBackup(); });
    const observer = new MutationObserver(() => { mountPanel(); });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setInterval(() => { if (getBody().trim()) writeBackup(); }, 15000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
