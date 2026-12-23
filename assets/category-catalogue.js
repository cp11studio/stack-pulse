/* Shared category renderer: catalogue.json is the single source of truth. */
(async()=>{
 const root=document.querySelector('.tool-grid'); if(!root)return;
 const slug=(location.pathname.match(/\/category\/([^/]+)/)||[])[1]; if(!slug)return;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 try{
  const r=await fetch('/data/catalogue.json',{cache:'no-store'}); if(!r.ok)return;
  const data=await r.json(),tools=data.categories?.[slug]?.tools; if(!Array.isArray(tools))return;
  const ads=[...root.querySelectorAll('.baxri-category-ad')]; root.replaceChildren();
  const card=t=>{const aff=t.affiliateEnabled===true&&/^https:\/\//i.test(t.affiliateUrl||''),dest=aff?t.affiliateUrl:t.url,rel=aff?'sponsored nofollow noopener noreferrer':'noopener noreferrer';
   const logo=t.logo?`<img src="${esc(t.logo)}" alt="" loading="lazy" width="36" height="36" style="width:36px;height:36px;object-fit:contain;border-radius:8px" onerror="this.style.display='none'">`:'';
   return `<article class="tool"><div class="tool-head"><div style="display:flex;align-items:center;gap:10px">${logo}<h3>${esc(t.name)}</h3></div><span class="pill">${esc(t.type||'Research listing')}</span></div><p><strong>Best for:</strong> ${esc(t.bestFor||'See the official product page for details.')}</p>${t.free?`<p><strong>Free plan:</strong> ${esc(t.free)}</p>`:''}${t.cost?`<p><strong>Cost snapshot:</strong> ${esc(t.cost)}</p>`:''}<div class="links"><a href="${esc(dest)}" target="_blank" rel="${rel}">${aff?'Visit partner site ↗':'Visit official website ↗'}</a>${t.source?`<a href="${esc(t.source)}" target="_blank" rel="noopener noreferrer">${esc(t.sourceLabel||'Official source')} ↗</a>`:''}</div>${aff?'<p class="muted">Affiliate link · Baxri may earn a commission.</p>':''}</article>`;
  };
  tools.forEach((t,i)=>{root.insertAdjacentHTML('beforeend',card(t));if([3,7,11].includes(i)&&ads.length){const ad=ads.shift();root.appendChild(ad);}});
  ads.forEach(a=>root.appendChild(a));
  const count=document.querySelector('.section-head .muted');if(count)count.textContent=`${tools.length} catalogue listings`;
 }catch(_){/* Keep static fallback cards if fetch fails. */}
})();
