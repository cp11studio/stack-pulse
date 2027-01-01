import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';

const root = process.cwd();
const articlesDir = path.join(root, 'content', 'articles');
const outDir = path.join(root, 'insights');
const site = 'https://baxri.com';
const now = new Date();
fs.mkdirSync(outDir, { recursive: true });

const esc = (v = '') => String(v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const jsonForHtml = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
const slugify = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cleanText = value => String(value || '').replace(/[`*_>#\[\]()!~]/g, '').replace(/\s+/g, ' ').trim();
const dateOnly = value => {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};
const prettyDate = value => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('en', { day:'numeric', month:'long', year:'numeric', timeZone:'UTC' }).format(d) : '';
};
const wordCount = text => (String(text).match(/[\p{L}\p{N}]+/gu) || []).length;
const readingTime = text => Math.max(1, Math.ceil(wordCount(text) / 220));
const absolute = value => {
  if (!value) return '';
  const s = String(value).trim();
  if (/^https:\/\//i.test(s)) return s;
  return `${site}/${s.replace(/^\/+/, '')}`;
};
const publicAsset = value => {
  if (!value) return '';
  const s = String(value).trim();
  if (/^https:\/\//i.test(s)) return s;
  if (/^(?:data:|javascript:|\\\\|\/\/)/i.test(s)) return '';
  return `/${s.replace(/^\/+/, '')}`;
};
const safeColor = (value, fallback) => /^#[0-9a-fA-F]{6}$/.test(String(value || '')) ? value : fallback;
const RICH_PREFIX = '<!--BAXRI-RICH-HTML:v1-->\n';
const allowedTags = new Set(['p','br','div','span','strong','b','em','i','u','s','del','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','pre','code','a','img','figure','figcaption','table','thead','tbody','tr','th','td','hr','sub','sup']);
const voidTags = new Set(['br','img','hr']);
const safeRichUrl = value => /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(String(value || '').trim()) && !/^\/\//.test(String(value || '').trim());
function sanitizeRichHtml(input) {
  let html = String(input || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  html = html.replace(/<![^>]*>/g, '');
  return html.replace(/<\/?([a-z0-9-]+)\b([^>]*)>/gi, (whole, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase(); if (!allowedTags.has(tag)) return '';
    const closing = /^<\//.test(whole); if (closing) return voidTags.has(tag) ? '' : `</${tag}>`;
    const attrs = []; const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g; let m;
    while ((m = re.exec(rawAttrs))) {
      const key = m[1].toLowerCase(); const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
      if (key.startsWith('on') || key === 'srcdoc' || key === 'contenteditable') continue;
      if (key === 'id' && /^[-a-z0-9_]{1,100}$/i.test(val) && /^h[1-6]$/.test(tag)) attrs.push(`id="${esc(val)}"`);
      else if (key === 'href' && tag === 'a' && safeRichUrl(val)) attrs.push(`href="${esc(val)}" rel="noopener noreferrer"`);
      else if (key === 'src' && tag === 'img' && safeRichUrl(val)) attrs.push(`src="${esc(val)}" loading="lazy" decoding="async"`);
      else if (key === 'alt' && tag === 'img') attrs.push(`alt="${esc(val)}"`);
      else if (['width','height','colspan','rowspan'].includes(key) && /^(?:[1-9][0-9]{0,3})$/.test(val)) attrs.push(`${key}="${val}"`);
      else if (key === 'style') {
        const styles=[]; for (const part of val.split(';')) { const i=part.indexOf(':'); if(i<0) continue; const k=part.slice(0,i).trim().toLowerCase(),v=part.slice(i+1).trim();
          if (['color','background-color'].includes(k) && /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([0-9.,% ]+\))$/i.test(v)) styles.push(`${k}:${v}`);
          if (k==='font-size' && /^(?:[8-9]|[1-7][0-9])(?:\.\d+)?(?:px|pt|em|rem|%)$/i.test(v)) styles.push(`${k}:${v}`);
          if (k==='font-family' && /^[a-z0-9 ,"'-]{1,80}$/i.test(v)) styles.push(`${k}:${v}`);
          if (k==='text-align' && /^(left|right|center|justify)$/i.test(v)) styles.push(`${k}:${v}`);
          if (k==='font-weight' && /^(normal|bold|bolder|lighter|[1-9]00)$/i.test(v)) styles.push(`${k}:${v}`);
          if (k==='font-style' && /^(normal|italic|oblique)$/i.test(v)) styles.push(`${k}:${v}`);
          if (k==='text-decoration' && /^(none|underline|line-through|overline)(\s+(underline|line-through|overline))*$/i.test(v)) styles.push(`${k}:${v}`);
          if (k==='line-height' && /^(?:[0-3](?:\.[0-9]+)?|[0-9]+(?:px|em|%))$/i.test(v)) styles.push(`${k}:${v}`);
        } if(styles.length) attrs.push(`style="${esc(styles.join(';'))}"`);
      }
    }
    return `<${tag}${attrs.length?' '+attrs.join(' '):''}${voidTags.has(tag)?' />':'>'}`;
  });
}
const isRichHtml = content => String(content || '').startsWith(RICH_PREFIX);


// Do not allow raw HTML authored in Markdown to inject scripts or arbitrary markup.
const renderer = new marked.Renderer();
renderer.html = token => esc(token.text || '');
const safeMarkdownHref = href => {
  const value = String(href || '').trim();
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(value) && !/^\/\//.test(value)) return value;
  return '';
};
renderer.link = function(token) {
  const href = safeMarkdownHref(token.href);
  const title = token.title ? ` title=\"${esc(token.title)}\"` : '';
  const body = this.parser.parseInline(token.tokens);
  return href ? `<a href=\"${esc(href)}\"${title} rel=\"noopener noreferrer\">${body}</a>` : body;
};
renderer.image = function(token) {
  const href = safeMarkdownHref(token.href);
  if (!href) return '';
  return `<img src=\"${esc(href)}\" alt=\"${esc(token.text || '')}\"${token.title ? ` title=\"${esc(token.title)}\"` : ''} loading=\"lazy\" decoding=\"async\">`;
};
renderer.heading = function(token) {
  const text = cleanText(token.text || '');
  const id = slugify(text);
  const level = Math.min(6, Math.max(1, token.depth || 2));
  return `<h${level} id="${esc(id)}">${this.parser.parseInline(token.tokens)}</h${level}>\n`;
};
// Baxri inline text-colour syntax: [[color=#8db5ff]]important text[[/color]].
// Only a validated six-digit hex colour is emitted; text is HTML-escaped.
const baxriColorExtension = {
  name: 'baxriColor',
  level: 'inline',
  start(src) { return src.indexOf('[[color='); },
  tokenizer(src) {
    const match = /^\[\[color=(#[0-9a-fA-F]{6})\]\]([\s\S]+?)\[\[\/color\]\]/.exec(src);
    if (!match) return;
    return { type: 'baxriColor', raw: match[0], color: match[1], text: match[2] };
  },
  renderer(token) {
    return `<span style=\"color:${token.color}\">${esc(token.text)}</span>`;
  }
};
marked.use({ extensions: [baxriColorExtension] });
const markdownOptions = { gfm: true, breaks: false, headerIds: false, mangle: false, renderer };

function parseHeadings(markdown) {
  const rows = [];
  for (const line of String(markdown).split(/\r?\n/)) {
    const match = line.match(/^#{2,3}\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const title = cleanText(match[1]);
    if (!title) continue;
    rows.push({ title, id: slugify(title), level: line.match(/^#+/)[0].length });
  }
  return rows;
}

const sourceFiles = fs.existsSync(articlesDir)
  ? fs.readdirSync(articlesDir).filter(file => file.toLowerCase().endsWith('.md') && file.toLowerCase() !== 'readme.md').sort()
  : [];
const articles = [];
const seen = new Set();
// Remove only pages previously generated by this script; never delete hand-authored Insights content.
if (fs.existsSync(outDir)) {
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const generatedPage = path.join(outDir, entry.name, 'index.html');
    if (fs.existsSync(generatedPage) && fs.readFileSync(generatedPage, 'utf8').includes('<!-- BAXRI-GENERATED-ARTICLE -->')) {
      fs.rmSync(path.join(outDir, entry.name), { recursive: true, force: true });
    }
  }
}

for (const file of sourceFiles) {
  const raw = fs.readFileSync(path.join(articlesDir, file), 'utf8');
  const parsed = matter(raw);
  const d = parsed.data || {};
  const slug = String(d.slug || path.basename(file, '.md')).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`Invalid article slug in ${file}: ${slug}`);
  if (seen.has(slug)) throw new Error(`Duplicate article slug: ${slug}`);
  seen.add(slug);
  if (d.draft === true || d.published === false) continue;
  for (const key of ['title', 'excerpt', 'seo_title', 'seo_description', 'date']) {
    if (!String(d[key] || '').trim()) throw new Error(`Missing required field "${key}" in ${file}`);
  }
  if (!parsed.content.trim()) throw new Error(`Article body is empty: ${file}`);

  const title = String(d.title).trim();
  const excerpt = String(d.excerpt).trim();
  const seoTitle = String(d.seo_title).trim();
  const seoDescription = String(d.seo_description).trim();
  const published = dateOnly(d.date);
  if (!published) throw new Error(`Invalid publication date in ${file}: ${d.date}`);
  const modified = dateOnly(d.last_modified_at || d.updated || d.date || now);
  const author = String(d.author || 'Baxri Editorial Team').trim();
  const category = String(d.category || 'Insights').trim();
  const tags = Array.isArray(d.tags) ? d.tags.map(x => String(x).trim()).filter(Boolean).slice(0, 12) : [];
  const image = d.featured_image ? String(d.featured_image).trim() : '';
  const imageUrl = image ? absolute(image) : '';
  const imageAlt = String(d.featured_image_alt || title).trim();
  const richBody = isRichHtml(parsed.content);
  const bodySource = richBody ? parsed.content.slice(RICH_PREFIX.length) : parsed.content;
  const headings = richBody
    ? [...bodySource.matchAll(/<h([23])\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].map(m => ({ level:Number(m[1]), title:cleanText(m[2].replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ')), id:slugify(cleanText(m[2].replace(/<[^>]*>/g,''))) })).filter(x=>x.title)
    : parseHeadings(bodySource);
  const richWithHeadingIds = richBody ? bodySource.replace(/<h([23])\b([^>]*)>([\s\S]*?)<\/h[23]>/gi, (m,l,a,t) => { const id=slugify(cleanText(t.replace(/<[^>]*>/g,''))); return `<h${l}${/\bid=/.test(a)?a:`${a} id=\"${esc(id)}\"`}>${t}</h${l}>`; }) : bodySource;
  const bodyHtml = richBody ? sanitizeRichHtml(richWithHeadingIds) : marked.parse(bodySource, markdownOptions);
  const toc = headings.length >= 3 ? `<nav class="article-toc" aria-label="On this page"><p>On this page</p><ol>${headings.map(h => `<li class="toc-level-${h.level}"><a href="#${esc(h.id)}">${esc(h.title)}</a></li>`).join('')}</ol></nav>` : '';
  const accent = safeColor(d.accent_color, '#8db5ff');
  const bg = safeColor(d.background_color, '#0b1020');
  const fg = safeColor(d.text_color, '#e5edf8');
  const layoutClass = ({ 'Soft gradient':'layout-gradient', 'Editorial':'layout-editorial' })[d.layout_style] || 'layout-clean';
  const canonical = `${site}/insights/${slug}/`;
  const logo = d.logo ? `<img class="article-logo" src="/${esc(String(d.logo).replace(/^\/+/,''))}" alt="Baxri">` : '';
  const hero = image ? `<figure class="article-hero-wrap"><img class="article-hero" src="${esc(publicAsset(image))}" alt="${esc(imageAlt)}" width="1200" height="675" fetchpriority="high"><figcaption>${esc(d.featured_image_caption || '')}</figcaption></figure>` : '';
  const schema = {
    '@context':'https://schema.org', '@type':'Article', mainEntityOfPage:{'@type':'WebPage','@id':canonical},
    headline:title, description:seoDescription, datePublished:published, dateModified:modified,
    author:{'@type':'Organization',name:author}, publisher:{'@type':'Organization',name:'Baxri',url:site,logo:{'@type':'ImageObject',url:`${site}/assets/baxri-logo.webp`}},
    image:imageUrl ? [imageUrl] : undefined, articleSection:category, keywords:tags.join(', '), inLanguage:'en'
  };
  const breadcrumb = {'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':[
    {'@type':'ListItem',position:1,name:'Home',item:`${site}/`},
    {'@type':'ListItem',position:2,name:'Insights',item:`${site}/insights/`},
    {'@type':'ListItem',position:3,name:title,item:canonical}
  ]};
  const html = `<!doctype html>
<!-- BAXRI-GENERATED-ARTICLE -->
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(seoTitle)}</title><meta name="description" content="${esc(seoDescription)}"><meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${canonical}"><meta name="author" content="${esc(author)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Baxri"><meta property="og:title" content="${esc(seoTitle)}"><meta property="og:description" content="${esc(seoDescription)}"><meta property="og:url" content="${canonical}">${imageUrl ? `<meta property="og:image" content="${esc(imageUrl)}"><meta property="og:image:alt" content="${esc(imageAlt)}">` : ''}
<meta name="twitter:card" content="${imageUrl ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${esc(seoTitle)}"><meta name="twitter:description" content="${esc(seoDescription)}">${imageUrl ? `<meta name="twitter:image" content="${esc(imageUrl)}">` : ''}
<meta property="article:published_time" content="${published}"><meta property="article:modified_time" content="${modified}">
<link rel="stylesheet" href="/assets/baxri.css"><link rel="stylesheet" href="/assets/responsive-overrides.css"><link rel="stylesheet" href="/assets/insights-article.css"><script>try{const t=localStorage.getItem('baxri-theme');document.documentElement.classList.toggle('dark',t!=='light')}catch{document.documentElement.classList.add('dark')}</script>
<script type="application/ld+json">${jsonForHtml(schema)}</script><script type="application/ld+json">${jsonForHtml(breadcrumb)}</script>
<style>:root{--article-accent:#f97316}</style>
</head><body>
<header class="sticky top-0 z-40 backdrop-blur bg-white/85 dark:bg-slate-950/85 border-b border-slate-200 dark:border-slate-800"><div class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between"><a href="/" aria-label="Baxri home"><img src="/assets/baxri-logo.webp" alt="Baxri" style="width:82px;height:auto"></a><nav class="flex gap-4 text-sm"><a href="/insights/">Insights</a><a href="/#directory">AI Tools</a><a href="/contact/">Contact</a><button id="themeBtn" class="insights-theme-toggle" type="button" aria-label="Toggle colour theme">Theme</button></nav></div></header>
<main class="baxri-article ${layoutClass}"><nav class="article-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/insights/">Insights</a><span>/</span><span aria-current="page">${esc(title)}</span></nav>
<header class="article-header"><p class="article-category">${esc(category)}</p>${logo}<h1>${esc(title)}</h1><p class="article-deck">${esc(excerpt)}</p><div class="article-byline"><span>By ${esc(author)}</span><span>Published ${esc(prettyDate(published))}</span>${modified !== published ? `<span>Updated ${esc(prettyDate(modified))}</span>` : ''}<span>${readingTime(parsed.content)} min read</span></div></header>
${hero}<div class="article-layout">${toc}<article class="article-body">${bodyHtml}</article></div>
${tags.length ? `<ul class="article-tags" aria-label="Article topics">${tags.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
<footer class="article-end"><p>Explore more practical AI guides and comparisons on Baxri.</p><a href="/insights/">← Back to Baxri Insights</a></footer></main>
<footer class="border-t py-6 px-4 text-xs"><div class="max-w-7xl mx-auto flex flex-wrap gap-4"><a href="/">Baxri home</a><a href="/contact/">Contact</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></div></footer>
<script>(()=>{const b=document.getElementById('themeBtn');const apply=t=>{const d=t!=='light';document.documentElement.classList.toggle('dark',d);if(b){b.textContent=d?'☀ Light':'☾ Dark';b.setAttribute('aria-pressed',String(d));}};let t='dark';try{t=localStorage.getItem('baxri-theme')||'dark'}catch{}apply(t);b?.addEventListener('click',()=>{t=document.documentElement.classList.contains('dark')?'light':'dark';apply(t);try{localStorage.setItem('baxri-theme',t)}catch{}});window.addEventListener('storage',e=>{if(e.key==='baxri-theme')apply(e.newValue||'dark')});})();</script>
</body></html>`;
  const dir = path.join(outDir, slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  articles.push({ slug, title, excerpt, category, image, imageAlt, published, modified, author, tags, pinned: d.pinned === true, readingTime:readingTime(richBody ? bodySource.replace(/<[^>]*>/g,' ') : bodySource) });
}

const pinnedArticles = articles.filter(a => a.pinned);
if (pinnedArticles.length > 2) throw new Error(`Only two articles can be pinned. Currently pinned: ${pinnedArticles.map(a => a.slug).join(', ')}`);
articles.sort((a,b) => Number(b.pinned) - Number(a.pinned) || (b.published || '').localeCompare(a.published || '') || a.title.localeCompare(b.title));
const cards = articles.map(a => `<article class="insight-card${a.pinned ? ' is-pinned' : ''}" data-pinned="${a.pinned ? 'true' : 'false'}" data-category="${esc(a.category.toLowerCase())}" data-search="${esc([a.title,a.excerpt,a.category,...a.tags].join(' ').toLowerCase())}">${a.pinned ? '<span class="insight-pin-label">Pinned</span>' : ''}${a.image ? `<a href="/insights/${a.slug}/" class="insight-image-link"><img src="${esc(publicAsset(a.image))}" alt="${esc(a.imageAlt)}" width="640" height="360" loading="lazy" decoding="async"></a>` : ''}<div class="insight-card-content"><span class="insight-category">${esc(a.category)}</span><h2><a href="/insights/${a.slug}/">${esc(a.title)}</a></h2><p>${esc(a.excerpt)}</p><div class="insight-card-meta">${esc(prettyDate(a.published))} · ${a.readingTime} min read</div><a class="insight-read" href="/insights/${a.slug}/">Read article →</a></div></article>`).join('');
const categories = [...new Set(articles.map(a => a.category))].sort();
const indexHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Insights, Guides & Comparisons | Baxri</title><meta name="description" content="Practical AI tool guides, comparisons, research and workflows from Baxri."><meta name="robots" content="index,follow"><link rel="canonical" href="${site}/insights/"><link rel="alternate" type="application/rss+xml" title="Baxri Insights RSS" href="${site}/insights/feed.xml"><meta property="og:type" content="website"><meta property="og:title" content="Baxri Insights — AI Tools, Guides & Comparisons"><meta property="og:description" content="Clear comparisons, useful tutorials and research to help you choose and use AI tools."><link rel="stylesheet" href="/assets/baxri.css"><link rel="stylesheet" href="/assets/responsive-overrides.css"><link rel="stylesheet" href="/assets/insights-article.css"><script>try{const t=localStorage.getItem('baxri-theme');document.documentElement.classList.toggle('dark',t!=='light')}catch{document.documentElement.classList.add('dark')}</script></head><body>
<header class="sticky top-0 z-40 backdrop-blur bg-white/85 dark:bg-slate-950/85 border-b border-slate-200 dark:border-slate-800"><div class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between"><a href="/" aria-label="Baxri home"><img src="/assets/baxri-logo.webp" alt="Baxri" style="width:82px;height:auto"></a><nav class="flex gap-4 text-sm"><a href="/">Home</a><a href="/#directory">AI Tools</a><a href="/contact/">Contact</a><a href="/insights/" aria-current="page">Insights</a><button id="themeBtn" class="insights-theme-toggle" type="button" aria-label="Toggle colour theme">Theme</button></nav></div></header>
<main class="insights-wrap"><p class="insights-eyebrow">BAXRI INSIGHTS</p>
${articles.length ? `<div class="insights-controls"><label class="sr-only" for="insightsSearch">Search articles</label><input id="insightsSearch" type="search" placeholder="Search insights…"><label class="sr-only" for="insightsCategory">Filter by category</label><select id="insightsCategory"><option value="all">All categories</option>${categories.map(c => `<option value="${esc(c.toLowerCase())}">${esc(c)}</option>`).join('')}</select></div><p id="insightsCount" class="insights-count">${articles.length} ${articles.length === 1 ? 'article' : 'articles'}</p><section id="insightsArticles" class="insights-grid">${cards}</section><p id="insightsNoResults" class="insights-empty" hidden>No articles match your search.</p>` : `<section class="insights-empty">New articles will appear here as they are published.</section>`}
</main><footer class="border-t py-6 px-4 text-xs"><div class="max-w-7xl mx-auto flex flex-wrap gap-4"><a href="/">Baxri home</a><a href="/contact/">Contact</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="/suggest-correction/">Suggest a correction</a></div></footer>
${articles.length ? `<script>(()=>{const q=document.getElementById('insightsSearch'),c=document.getElementById('insightsCategory'),cards=[...document.querySelectorAll('.insight-card')],grid=document.getElementById('insightsArticles'),count=document.getElementById('insightsCount'),empty=document.getElementById('insightsNoResults');function sizeMobileRail(){if(!grid)return;if(!window.matchMedia('(max-width:760px)').matches){grid.style.height='';return;}const visible=cards.filter(card=>!card.hidden);if(!visible.length){grid.style.height='0px';return;}const first=visible[0],second=visible[1];const firstHeight=first.getBoundingClientRect().height;const gap=parseFloat(getComputedStyle(grid).rowGap)||12;const preview=second?second.getBoundingClientRect().height*.30:0;grid.style.height=Math.ceil(firstHeight+(second?gap+preview:10))+'px';}function filter(){const term=q.value.trim().toLowerCase(),cat=c.value;let shown=0;for(const card of cards){const ok=(cat==='all'||card.dataset.category===cat)&&card.dataset.search.includes(term);card.hidden=!ok;if(ok)shown++;}count.textContent=shown+' '+(shown===1?'article':'articles');empty.hidden=shown!==0;requestAnimationFrame(sizeMobileRail);}q.addEventListener('input',filter);c.addEventListener('change',filter);cards.forEach(card=>card.querySelectorAll('img').forEach(img=>img.addEventListener('load',sizeMobileRail,{once:true})));window.addEventListener('resize',sizeMobileRail);if('ResizeObserver'in window){const observer=new ResizeObserver(sizeMobileRail);cards.forEach(card=>observer.observe(card));}requestAnimationFrame(sizeMobileRail);})();</script>` : ''}
<script>(()=>{const b=document.getElementById('themeBtn');const apply=t=>{const d=t!=='light';document.documentElement.classList.toggle('dark',d);if(b){b.textContent=d?'☀ Light':'☾ Dark';b.setAttribute('aria-pressed',String(d));}};let t='dark';try{t=localStorage.getItem('baxri-theme')||'dark'}catch{}apply(t);b?.addEventListener('click',()=>{t=document.documentElement.classList.contains('dark')?'light':'dark';apply(t);try{localStorage.setItem('baxri-theme',t)}catch{}});window.addEventListener('storage',e=>{if(e.key==='baxri-theme')apply(e.newValue||'dark')});})();</script>
</body></html>`;
fs.writeFileSync(path.join(outDir, 'index.html'), indexHtml);

const feedItems = articles.slice(0, 30).map(a => `<item><title>${esc(a.title)}</title><link>${site}/insights/${a.slug}/</link><guid isPermaLink="true">${site}/insights/${a.slug}/</guid><description>${esc(a.excerpt)}</description><pubDate>${new Date(`${a.published}T00:00:00Z`).toUTCString()}</pubDate><category>${esc(a.category)}</category></item>`).join('');
fs.writeFileSync(path.join(outDir, 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Baxri Insights</title><link>${site}/insights/</link><description>Practical AI tool guides, comparisons and research from Baxri.</description><language>en</language>${feedItems}</channel></rss>`);

const sitemapPath = path.join(root, 'sitemap.xml');
let sitemap = fs.existsSync(sitemapPath) ? fs.readFileSync(sitemapPath, 'utf8') : '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>';
sitemap = sitemap.replace(/<url>\s*<loc>https:\/\/baxri\.com\/insights\/[^<]*<\/loc>[\s\S]*?<\/url>/g, '');
const sitemapUrls = [`<url><loc>${site}/insights/</loc><lastmod>${now.toISOString().slice(0,10)}</lastmod></url>`, ...articles.map(a => `<url><loc>${site}/insights/${a.slug}/</loc><lastmod>${a.modified || a.published}</lastmod></url>`)].join('');
sitemap = sitemap.replace('</urlset>', `${sitemapUrls}</urlset>`);
fs.writeFileSync(sitemapPath, sitemap);
console.log(`Generated Insights index, RSS feed and ${articles.length} article pages.`);
