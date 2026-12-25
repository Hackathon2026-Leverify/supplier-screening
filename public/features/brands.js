import { html, $, api, toast, tag, plural, suppliers, wanted, refresh, ui, formData } from '../core.js';

// Option 2: add portfolio brands
let brandQ = '', importResult = null;
export const panel = () => { const list = wanted.filter(w => w.name.toLowerCase().includes(brandQ.toLowerCase())); return html`<div class="grid2"><form class="card stack" data-form="brands"><h2>Import wanted brands</h2><p class="mute">Paste or upload up to 1,000 brands. Every supplier already screened is re-matched at once, with no re-scan.</p>
    <label class="f">Brand list<textarea name="text" rows="7" placeholder="John Boos&#10;Petzl&#10;Marcato"></textarea></label>
    <div class="drop"><label class="f" for="file">Or choose a CSV or TXT file</label><input type="file" id="file" accept=".csv,.txt,text/csv,text/plain"></div>
    <div class="row"><label class="check"><input type="radio" name="mode" value="add" checked> Add to the list</label><label class="check"><input type="radio" name="mode" value="replace"> Replace the list</label></div>
    <p class="err" role="alert" hidden></p><button class="btn main">Import brands</button>
    ${importResult && html`<div class="note good"><strong>${plural(importResult.added, 'brand')} added</strong>, ${importResult.total} in total.${importResult.duplicates ? ` ${importResult.duplicates} already listed.` : ''}${importResult.skipped ? ` ${importResult.skipped} skipped: the limit is 1,000 per import.` : ''}
      ${importResult.matches.length ? html`<ul style="margin-top:8px">${importResult.matches.map(m => html`<li><a href="#/supplier/${m.id}/ok">${m.name}</a>: ${plural(m.matched, 'wanted brand')} (was ${m.before})</li>`)}</ul>` : html`<br>No screened supplier carries these brands yet.`}</div>`}</form>
    <section class="card stack"><div class="row between"><h2>Your brand database</h2><div class="row">${tag(plural(wanted.length, 'brand'), 'good')}<a class="btn sm" href="/api/wanted/export.csv">Export CSV</a></div></div><label class="f">Find a brand<input data-in="brandQ" value="${brandQ}" type="search"></label>
    <div class="chips">${list.slice(0, 400).map(w => html`<span class="chip" title="${w.source}">${w.name}<button type="button" data-act="unwant" data-name="${w.name}" aria-label="Remove ${w.name}">×</button></span>`)}${!list.length && html`<p class="mute">No brand matches that search.</p>`}</div>${list.length > 400 && html`<p class="small mute">Showing 400 of ${list.length}. Search to narrow the list.</p>`}
    <p class="small mute">A wanted brand is marked OK wherever it is found, but still judged on the same criteria, for example “OK brand, but networking spec issue”.</p></section></div>`; };
export const query = () => brandQ;
export const input = { brandQ: v => { brandQ = v; } };
export const submit = {
  brands: async f => { const file = $('#file').files[0], d = formData(f); if (file && file.size > 900000) throw new Error('That file is too large (limit 900 KB)'); const text = [d.text, file ? await file.text() : ''].filter(s => s.trim()); if (!text.length) throw new Error('Paste a list or choose a file first'); if (text.length > 1) throw new Error('Use either the text box or a file, not both'); importResult = await api('/wanted', 'POST', { text: text[0], mode: d.mode, source: file?.name || 'Pasted list' }); await refresh(); await ui.render(); toast('Brands imported and suppliers re-matched'); },
};
export const actions = {
  unwant: async d => { await api('/wanted/remove', 'POST', { name: d.name }); importResult = null; await refresh(); ui.render(); },
};
