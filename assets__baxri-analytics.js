/* Baxri privacy-first Google Analytics 4 loader.
   Analytics starts only after the visitor explicitly accepts analytics. */
(() => {
  const GA_ID = "G-1BHLRQDCJ3";
  const STORAGE_KEY = "baxri_analytics_consent";
  const existing = (() => {
    try { return localStorage.getItem(STORAGE_KEY); } catch (_) { return null; }
  })();

  function loadAnalytics() {
    if (window.__baxriGaLoaded) return;
    window.__baxriGaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    function gtag(){ window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    gtag('js', new Date());
    gtag('config', GA_ID, {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.appendChild(script);
  }

  function saveChoice(choice) {
    try { localStorage.setItem(STORAGE_KEY, choice); } catch (_) {}
    if (choice === 'accepted') loadAnalytics();
    const banner = document.getElementById('baxri-analytics-consent');
    if (banner) banner.remove();
  }

  if (existing === 'accepted') {
    loadAnalytics();
    return;
  }
  if (existing === 'declined') return;

  function showBanner() {
    if (document.getElementById('baxri-analytics-consent')) return;
    const banner = document.createElement('section');
    banner.id = 'baxri-analytics-consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Analytics preferences');
    banner.innerHTML = `
      <div class="baxri-consent-copy">
        <strong>Help improve Baxri</strong>
        <p>With your permission, we use Google Analytics to understand visits and improve the website. Analytics is optional. You can continue using Baxri if you decline.</p>
        <a href="/privacy/">Privacy Policy</a>
      </div>
      <div class="baxri-consent-actions">
        <button type="button" data-choice="declined">Decline</button>
        <button type="button" data-choice="accepted">Accept analytics</button>
      </div>`;
    banner.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-choice]');
      if (button) saveChoice(button.dataset.choice);
    });
    document.body.appendChild(banner);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showBanner, { once: true });
  } else {
    showBanner();
  }
})();
