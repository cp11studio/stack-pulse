/* Applies the shared homepage sponsor configuration after the homepage catalogue script has initialized. */
(async () => {
  try {
    const response = await fetch('/data/advertising.json', { cache: 'no-store' });
    if (!response.ok) return;
    const config = await response.json();
    const byId = config.homepage || {};
    if (typeof SPONSOR_CONFIG !== 'undefined' && Array.isArray(SPONSOR_CONFIG.slots)) {
      SPONSOR_CONFIG.slots.forEach(slot => {
        const item = byId[slot.id];
        if (!item) return;
        for (const [target, source] of [['image','image'],['href','link'],['brand','brand'],['label','label'],['eyebrow','eyebrow'],['headline','headline'],['body','body'],['cta','cta']]) {
          if (typeof item[source] === 'string') slot[target] = item[source];
        }
      });
      if (typeof renderSponsorSlots === 'function') renderSponsorSlots();
    }
  } catch (_) { /* Preserve the built-in sponsor fallback if the JSON file is unavailable. */ }
})();
