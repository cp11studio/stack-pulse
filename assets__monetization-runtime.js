/* Optional revenue configuration. Affiliate URLs are never guessed or auto-created. */
(async () => {
  try {
    const r = await fetch('/data/monetization.json', { cache: 'no-store' });
    if (!r.ok) return;
    const cfg = await r.json();
    if (Array.isArray(cfg.featuredTools) && typeof FEATURED_TOOL_NAMES !== 'undefined') {
      FEATURED_TOOL_NAMES = cfg.featuredTools.filter(x => typeof x === 'string').slice(0,4);
      if (typeof renderDiscoveryHub === 'function') renderDiscoveryHub();
    }
    if (cfg.affiliateLinks && typeof TOOLS !== 'undefined' && Array.isArray(TOOLS)) {
      for (const tool of TOOLS) {
        const entry = cfg.affiliateLinks[String(tool.name || '').toLowerCase()];
        if (!entry || entry.enabled !== true || typeof entry.url !== 'string') continue;
        let u; try { u = new URL(entry.url); } catch { continue; }
        if (u.protocol !== 'https:') continue;
        tool.url = u.href; tool.affiliate = true;
      }
    }
  } catch (_) { /* Keep original official links and built-in featured list. */ }
})();
