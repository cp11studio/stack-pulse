/* Baxri Rich Text widget for Decap CMS. Native contenteditable keeps the bundle light and clipboard HTML intact. */
(function () {
  'use strict';
  if (window.__baxriRichTextRegistered) return;
  const CMS = window.CMS;
  // Decap CMS 3.x exposes createClass and h as globals, not as CMS.createClass/CMS.h.
  // This file must run after the Decap bundle has loaded and before CMS.init().
  const createClass = window.createClass;
  const h = window.h || (window.React && window.React.createElement);
  if (!CMS || typeof CMS.registerWidget !== 'function' || typeof createClass !== 'function' || typeof h !== 'function') {
    window.__baxriRichTextRegistrationError = 'Decap CMS widget API is unavailable. Check script order and CMS_MANUAL_INIT.';
    console.error('[Baxri Rich Text] Registration skipped:', window.__baxriRichTextRegistrationError);
    return;
  }
  const PREFIX = '<!--BAXRI-RICH-HTML:v1-->\n';
  const unwrap = value => String(value || '').startsWith(PREFIX) ? String(value).slice(PREFIX.length) : String(value || '');
  const wrap = html => PREFIX + html;
  const cleanHtml = html => {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const allowed = new Set(['P','BR','DIV','SPAN','STRONG','B','EM','I','U','S','DEL','H1','H2','H3','H4','H5','H6','UL','OL','LI','BLOCKQUOTE','PRE','CODE','A','IMG','FIGURE','FIGCAPTION','TABLE','THEAD','TBODY','TR','TH','TD','HR','SUB','SUP']);
    const safeUrl = v => /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(v || '') && !/^\/\//.test(v || '');
    const walk = node => {
      [...node.childNodes].forEach(child => {
        if (child.nodeType === 1) {
          if (!allowed.has(child.tagName)) { if (['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','FORM'].includes(child.tagName)) child.remove(); else { child.replaceWith(...child.childNodes); } return; }
          [...child.attributes].forEach(a => {
            const k=a.name.toLowerCase(), v=a.value;
            if (k.startsWith('on') || k==='srcdoc' || k==='contenteditable') child.removeAttribute(a.name);
            else if (k==='href' && child.tagName==='A' && !safeUrl(v)) child.removeAttribute(a.name);
            else if (k==='src' && child.tagName==='IMG' && !safeUrl(v)) child.removeAttribute(a.name);
            else if (!['href','src','alt','title','colspan','rowspan','width','height','style'].includes(k)) child.removeAttribute(a.name);
          });
          if (child.hasAttribute('style')) {
            const keep=[]; for(const part of child.getAttribute('style').split(';')) { const i=part.indexOf(':'); if(i<0)continue; const k=part.slice(0,i).trim().toLowerCase(),v=part.slice(i+1).trim(); if(['color','background-color','font-size','font-family','text-align','line-height','font-weight','font-style','text-decoration'].includes(k) && !/url\s*\(|expression|javascript/i.test(v) && v.length<100)keep.push(k+':'+v); }
            if(keep.length)child.setAttribute('style',keep.join(';'));else child.removeAttribute('style');
          }
          walk(child);
        }
      });
    };
    walk(doc.body); return doc.body.innerHTML;
  };
  const tools = [
    ['bold','Bold','B'],['italic','Italic','I'],['underline','Underline','U'],['strikeThrough','Strike','S'],
    ['formatBlock','Heading 2','H2','<h2>'],['formatBlock','Heading 3','H3','<h3>'],['formatBlock','Paragraph','¶','<p>'],
    ['insertUnorderedList','Bulleted list','•'],['insertOrderedList','Numbered list','1.'],
    ['justifyLeft','Align left','⇤'],['justifyCenter','Centre','≡'],['justifyRight','Align right','⇥'],
    ['outdent','Outdent','←'],['indent','Indent','→'],['undo','Undo','↶'],['redo','Redo','↷']
  ];
  const Widget = createClass({
    displayName: 'BaxriRichText',
    getInitialState() { return { html: unwrap(this.props.value), font: 'Arial', size: '16px' }; },
    componentDidMount() { this.syncEditor(); },
    componentDidUpdate() { this.syncEditor(); },
    syncEditor() {
      const el = this.editor;
      if (!el) return;
      const incoming = unwrap(this.props.value);
      if (incoming !== this.lastEmitted && incoming !== el.innerHTML) el.innerHTML = incoming;
    },
    emit() {
      if (!this.editor) return;
      const html = cleanHtml(this.editor.innerHTML);
      this.lastEmitted = html;
      this.props.onChange(wrap(html));
    },
    saveSelection() {
      const sel = window.getSelection();
      if (sel && sel.rangeCount && this.editor && this.editor.contains(sel.anchorNode)) this.savedRange = sel.getRangeAt(0).cloneRange();
    },
    restoreSelection() {
      if (!this.editor || !this.savedRange) return;
      this.editor.focus();
      const sel = window.getSelection();
      try { sel.removeAllRanges(); sel.addRange(this.savedRange); } catch (_) {}
    },
    command(cmd, value) {
      if (!this.editor) return;
      this.restoreSelection();
      this.editor.focus();
      try { document.execCommand(cmd, false, value || null); } catch (e) { console.warn('Baxri editor command failed', cmd, e); }
      this.emit();
    },
    wrapSelection(style) {
      const el = this.editor; if (!el) return;
      this.restoreSelection(); el.focus(); const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return;
      const range = sel.getRangeAt(0); if (range.collapsed) return;
      const span = document.createElement('span'); Object.assign(span.style, style);
      try { span.appendChild(range.extractContents()); range.insertNode(span); sel.removeAllRanges(); const r=document.createRange(); r.selectNodeContents(span); sel.addRange(r); this.emit(); } catch(e) { console.warn('Baxri formatting failed', e); }
    },
    insertTable() {
      const rows = Math.max(1, Math.min(12, Number(prompt('Number of rows?', '3')) || 3));
      const cols = Math.max(1, Math.min(8, Number(prompt('Number of columns?', '3')) || 3));
      let html='<table><tbody>';
      for(let r=0;r<rows;r++){html+='<tr>';for(let c=0;c<cols;c++)html+=r===0?'<th><br></th>':'<td><br></td>';html+='</tr>';}
      html+='</tbody></table><p><br></p>'; this.command('insertHTML',html);
    },
    render() {
      const btn=(label,title,fn)=>h('button',{type:'button',title,onMouseDown:e=>{this.saveSelection();e.preventDefault();},onClick:fn},label);
      const groups = tools.map((t,i)=>btn(t[2],t[1],()=>this.command(t[0],t[3])));
      const colour = (label,prop)=>h('label',{className:'baxri-rt-color',title:label},label,h('input',{type:'color',defaultValue:prop==='color'?'#202124':'#fff2a8',onMouseDown:()=>this.saveSelection(),onChange:e=>{this.restoreSelection();this.wrapSelection({[prop]:e.target.value});}}));
      const size = h('select',{'aria-label':'Font size',defaultValue:'16px',onMouseDown:()=>this.saveSelection(),onChange:e=>{this.restoreSelection();this.wrapSelection({fontSize:e.target.value});}},['12px','14px','16px','18px','20px','24px','28px','32px','40px'].map(v=>h('option',{key:v,value:v},v)));
      const font = h('select',{'aria-label':'Font family',defaultValue:'Arial',onMouseDown:()=>this.saveSelection(),onChange:e=>{this.restoreSelection();this.wrapSelection({fontFamily:e.target.value});}},['Arial','Georgia','Verdana','Tahoma','Trebuchet MS','Times New Roman','Courier New'].map(v=>h('option',{key:v,value:v},v)));
      const extra = [colour('Text colour','color'),colour('Highlight','backgroundColor'),size,font,
        btn('Link','Insert link',()=>{const u=prompt('Paste link URL');if(u&&/^(https?:|mailto:|tel:)/i.test(u))this.command('createLink',u);}),
        btn('Image URL','Insert image',()=>{const u=prompt('Image URL (or uploaded media URL)');if(u&&/^(https?:\/\/|\/)/i.test(u))this.command('insertImage',u);}),
        btn('Table','Insert table',()=>this.insertTable()),
        btn('HR','Horizontal line',()=>this.command('insertHorizontalRule')),
        btn('Clear','Clear formatting',()=>this.command('removeFormat')),
        btn('Find / Replace','Find and replace',()=>{const a=prompt('Find text');if(a===null||!a)return;const b=prompt('Replace with','');if(b===null)return;const walker=document.createTreeWalker(this.editor,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);for(const n of nodes){if(n.nodeValue.includes(a))n.nodeValue=n.nodeValue.split(a).join(b);}this.emit();})];
      return h('div',{className:'baxri-richtext-widget'},
        h('div',{className:'baxri-rt-toolbar','aria-label':'Article formatting toolbar'},groups,extra),
        h('div',{className:'baxri-rt-hint'},'Paste from Word or Google Docs. Supported formatting, colours, headings, links, lists and tables are retained.'),
        h('div',{className:'baxri-rt-editor',contentEditable:true,suppressContentEditableWarning:true,role:'textbox','aria-multiline':'true','aria-label':'Article body',ref:el=>{this.editor=el;},onInput:()=>{this.saveSelection();this.emit();},onKeyUp:()=>this.saveSelection(),onMouseUp:()=>this.saveSelection(),onBlur:()=>this.emit(),onPaste:()=>setTimeout(()=>{this.saveSelection();this.emit();},0)}),
        h('div',{className:'baxri-rt-footer'},'Rich text · HTML is stored in the article source and rendered on the published page.'));
    }
  });
  CMS.registerWidget('baxri-richtext', Widget, function Preview(props){return h('div',{dangerouslySetInnerHTML:{__html:cleanHtml(unwrap(props.value))}});});
  window.__baxriRichTextRegistered = true;
  window.__baxriRichTextRegistrationError = null;
  console.info('[Baxri Rich Text] Widget registered successfully.');
})();
