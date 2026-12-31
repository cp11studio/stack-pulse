/* Baxri CMS safety and authoring enhancements. Browser-local backups never leave this device. */
(() => {
  'use strict';
  const BACKUP_KEY = 'baxri:cms:article-draft-backup:v1';
  const SAVE_DELAY = 1800;
  let timer = 0;
  let lastSnapshot = '';
  let panel;

  const root = () => document.querySelector('#nc-root') || document.body;
  const editor = () => root().querySelector('.CodeMirror');
  const getBody = () => {
    const rich = root().querySelector('.baxri-rt-editor');
    if (rich) return '<!--BAXRI-RICH-HTML:v1-->\n' + rich.innerHTML;
    const cm = editor();
    if (cm && cm.CodeMirror) return cm.CodeMirror.getValue();
    const textareas = [...root().querySelectorAll('textarea')];
    const candidate = textareas.find(el => /article body|body/i.test(`${el.name} ${el.getAttribute('aria-label') || ''} ${el.placeholder || ''}`));
    return candidate ? candidate.value : '';
  };
  const getFields = () => {
    const data = {};
    root().querySelectorAll('input, textarea, select').forEach((el, i) => {
      if (el.type === 'file' || el.type === 'password' || el.closest('[data-testid*="media"]')) return;
      const key = el.name || el.id || el.getAttribute('aria-label') || `field-${i}`;
      if (el.type === 'checkbox' || el.type === 'radio') data[key] = { type: el.type, checked: el.checked };
      else data[key] = { type: el.tagName.toLowerCase(), value: el.value };
    });
    return data;
  };
  const getIdentity = fields => {
    const values = Object.values(fields).map(x => x && x.value).filter(Boolean);
    const title = values.find(v => typeof v === 'string' && v.length > 12) || 'Untitled article';
    return String(title).slice(0, 120);
  };
  const snapshot = () => {
    const fields = getFields();
    const body = getBody();
    if (!body.trim()) return null;
    return { version: 1, savedAt: new Date().toISOString(), titleHint: getIdentity(fields), fields, body };
  };
  const writeBackup = () => {
    try {
      const value = snapshot();
      if (!value) {
        updatePanelStatus('No article body detected yet. Enter article content before creating a backup.');
        return false;
      }
      const encoded = JSON.stringify(value);
      if (encoded !== lastSnapshot) {
        localStorage.setItem(BACKUP_KEY, encoded);
        lastSnapshot = encoded;
      }
      // Verify the value can be read back; do not report success on a failed write.
      const stored = localStorage.getItem(BACKUP_KEY);
      if (stored !== encoded) {
        updatePanelStatus('Backup could not be verified. Keep this editor open and copy your article text somewhere safe.');
        return false;
      }
      updatePanelStatus(`Backup saved and verified · ${new Date(value.savedAt).toLocaleTimeString()}`);
      return true;
    } catch (err) {
      updatePanelStatus('Backup failed: browser storage is unavailable or full. Keep this editor open and copy your article text somewhere safe.');
      return false;
    }
  };
  const scheduleBackup = () => {
    clearTimeout(timer);
    timer = setTimeout(writeBackup, SAVE_DELAY);
  };
  const updatePanelStatus = message => {
    const status = panel && panel.querySelector('[data-baxri-status]');
    if (status) status.textContent = message;
  };
  const readBackup = () => {
    try { return JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null'); } catch { return null; }
  };
  const setField = (key, item) => {
    const candidates = [...root().querySelectorAll('input, textarea, select')];
    const el = candidates.find((node, i) => (node.name || node.id || node.getAttribute('aria-label') || `field-${i}`) === key);
    if (!el) return;
    if (item.type === 'checkbox' || item.type === 'radio') el.checked = !!item.checked;
    else {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
      if (setter) setter.call(el, item.value ?? ''); else el.value = item.value ?? '';
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const restoreBackup = () => {
    const backup = readBackup();
    if (!backup || !backup.body) return;
    if (!confirm(`Restore the local Baxri article backup from ${new Date(backup.savedAt).toLocaleString()}? Current editor values may be replaced.`)) return;
    Object.entries(backup.fields || {}).forEach(([key, value]) => setField(key, value));
    const applyBody = () => {
      const rich = root().querySelector('.baxri-rt-editor');
      if (rich && String(backup.body).startsWith('<!--BAXRI-RICH-HTML:v1-->\n')) {
        rich.innerHTML = String(backup.body).slice('<!--BAXRI-RICH-HTML:v1-->\n'.length);
        rich.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const cm = editor();
      if (cm && cm.CodeMirror) {
        cm.CodeMirror.setValue(backup.body);
        cm.CodeMirror.save?.();
      } else {
        const area = [...root().querySelectorAll('textarea')].find(el => /article body|body/i.test(`${el.name} ${el.getAttribute('aria-label') || ''} ${el.placeholder || ''}`));
        if (area) { area.value = backup.body; area.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      updatePanelStatus('Backup restored. Save the article in CMS to commit it to the repository.');
    };
    applyBody();
    setTimeout(applyBody, 500);
  };
  const removeBackup = () => {
    if (!confirm('Delete the browser-local article backup?')) return;
    localStorage.removeItem(BACKUP_KEY);
    lastSnapshot = '';
    updatePanelStatus('Local backup deleted.');
  };
  const mountPanel = () => {
    if (panel || !document.body) return;
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.id = 'baxri-cms-safety-toggle'; toggle.textContent = 'Draft Safety';
    toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-controls', 'baxri-cms-safety-panel');
    document.body.appendChild(toggle);
    panel = document.createElement('aside');
    panel.id = 'baxri-cms-safety-panel'; panel.hidden = true;
    panel.innerHTML = `<div class="baxri-cms-panel-head"><div class="baxri-cms-panel-title">Baxri Draft Safety</div><button type="button" data-baxri-close aria-label="Close backup panel">Close</button></div><div data-baxri-status aria-live="polite">Local backup activates when you start writing.</div><div class="baxri-cms-panel-actions"><button type="button" data-baxri-restore>Restore backup</button><button type="button" data-baxri-backup>Backup now</button><button type="button" data-baxri-delete>Delete backup</button></div><small>Backup stays in this browser on this device. CMS Save is still required to publish or commit.</small>`;
    document.body.appendChild(panel);
    toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); });
    panel.querySelector('[data-baxri-close]').addEventListener('click', () => { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); });
    panel.querySelector('[data-baxri-restore]').addEventListener('click', restoreBackup);
    panel.querySelector('[data-baxri-backup]').addEventListener('click', () => { writeBackup(); });
    panel.querySelector('[data-baxri-delete]').addEventListener('click', removeBackup);
    const saved = readBackup();
    if (saved) updatePanelStatus(`Backup found · ${new Date(saved.savedAt).toLocaleString()}`);
  };

  const registerColorComponent = () => {
    const CMS = window.CMS;
    if (!CMS || typeof CMS.registerEditorComponent !== 'function' || window.__baxriColorComponentRegistered) return;
    window.__baxriColorComponentRegistered = true;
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
  };

  const boot = () => {
    mountPanel();
    registerColorComponent();
    document.addEventListener('input', scheduleBackup, true);
    document.addEventListener('change', scheduleBackup, true);
    document.addEventListener('paste', () => setTimeout(scheduleBackup, 250), true);
    window.addEventListener('beforeunload', writeBackup);
    const observer = new MutationObserver(() => { mountPanel(); registerColorComponent(); });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setInterval(() => { if (getBody().trim()) writeBackup(); }, 12000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
