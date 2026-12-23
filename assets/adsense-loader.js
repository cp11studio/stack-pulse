/* Baxri AdSense: consent-gated, configuration-driven. Inert until real IDs, slots and consent are explicitly configured. */
(async()=>{
 'use strict';
 try{
  const response=await fetch('/data/monetization.json',{cache:'no-store'});
  if(!response.ok)return;
  const config=await response.json(),ads=config.adsense||{};
  if(ads.enabled!==true||ads.consentGranted!==true)return;
  if(!/^pub-[0-9]{10,}$/.test(String(ads.publisherId||'')))return;
  const slots=ads.adSlots||{},placements=ads.placements||{};
  const pending=[];
  for(const [page,items] of Object.entries(placements)){
   if(!Array.isArray(items))continue;
   for(const item of items){
    if(!item||typeof item.selector!=='string'||!/^\d{6,}$/.test(String(item.slotId||'')))continue;
    document.querySelectorAll(item.selector).forEach(target=>{
     if(target.querySelector('.adsbygoogle'))return;
     const ins=document.createElement('ins');
     ins.className='adsbygoogle';
     ins.style.display='block';
     if(item.minHeight)ins.style.minHeight=`${Math.max(50,Math.min(600,Number(item.minHeight)||250))}px`;
     ins.setAttribute('data-ad-client',ads.publisherId);
     ins.setAttribute('data-ad-slot',String(item.slotId));
     if(item.format)ins.setAttribute('data-ad-format',item.format);
     if(item.fullWidthResponsive!==false)ins.setAttribute('data-full-width-responsive','true');
     target.appendChild(ins);
     pending.push(ins);
    });
   }
  }
  if(!pending.length)return;
  if(!document.documentElement.dataset.baxriAdSenseLoaded){
   const script=document.createElement('script');
   script.async=true;script.crossOrigin='anonymous';
   script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+encodeURIComponent(ads.publisherId);
   document.head.appendChild(script);
   document.documentElement.dataset.baxriAdSenseLoaded='1';
  }
  const push=()=>{if(!window.adsbygoogle)return;pending.forEach(()=>{try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}catch(_){}});};
  const wait=()=>{if(window.adsbygoogle){push();return;}setTimeout(wait,150);};
  wait();
 }catch(_){/* Fail closed: no ads without valid configuration and consent. */}
})();
