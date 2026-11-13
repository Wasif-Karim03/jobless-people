// Read a form page into a flat list of its controls (form.mjs page, and what fill sets and reads back).
// `scanForm` runs inside the page (page.evaluate), so it stays self-contained: no imports, no closures.
// It reads; it never sets, clicks or submits anything. The agent decides every value.
//
// Each control gets a `data-apply-id` on its element (or group container) so fill can find it again
// without re-deriving selectors; the tag goes stale when the site redraws the form, so fill rescans.
//
// Control shape: { id, kind, label, name, required, options?, value, multiple?, error? }
// kinds: text email tel url number date textarea select radio checkbox checkboxes combobox file buttons
//
// Given { root, view: true } (form.mjs page), it returns { fields, view }: the page around the controls too.

export function scanForm(arg) {
  const { root: rootSelector, view: withView } = arg && typeof arg === 'object' ? arg : { root: arg, view: false };
  const root = (rootSelector && document.querySelector(rootSelector)) || document;
  const clean = (s) => (s || '').replace(/\s+/g, ' ').replace(/\s*[*✱]\s*$/, '').trim();
  const visible = (el) => {
    if (!el) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  };
  // Shadow DOM (Salesforce LWC and other web-component forms): step from a shadow root to
  // its host, and walk open shadow roots, so controls and labels across components count.
  const up = (el) => el.parentElement || (el.getRootNode && el.getRootNode().host) || null;
  const deepAll = (start, sel) => {
    const out = new Set();
    const walk = (r) => { for (const el of r.querySelectorAll('*')) { if (el.matches(sel)) out.add(el); if (el.shadowRoot) walk(el.shadowRoot); } };
    if (start.matches && start.matches(sel)) out.add(start);
    walk(start.shadowRoot || start);
    if (start.shadowRoot) walk(start);
    return [...out];
  };
  const deepContains = (node, el) => { for (let n = el; n; n = up(n)) if (n === node) return true; return false; };
  const inShadow = (el) => !!(el.getRootNode && el.getRootNode().host);
  // A hidden native input behind a styled control counts when its wrapper is visible.
  const shown = (el) => visible(el) || visible(up(el)) || visible(el.closest('label'));
  let seq = Number(document.body.dataset.applySeq || 0);
  const tag = (el) => {
    if (!el.dataset.applyId) { el.dataset.applyId = `f${++seq}`; document.body.dataset.applySeq = String(seq); }
    return el.dataset.applyId;
  };
  const textOf = (el) => clean(el ? (el.innerText || el.textContent) : '');
  // Widget names some ATSs put in aria-label ("Select", "Search") say nothing about the question.
  // Workday's questionnaire dropdowns say only "Select One Required".
  const GENERIC = /^(select( one)?|select\.\.\.|search|choose|choose\.\.\.|textbox|combobox|dropdown|-+)( required)?$/i;
  // A filled one is named by its own value, "Yes Required" (#828): the value, not the question.
  const ariaLabel = (el) => {
    const t = clean(el.getAttribute('aria-label'));
    const own = clean(el.innerText || el.textContent || el.value);
    return GENERIC.test(t) || (own && t.replace(/\s+required$/i, '').toLowerCase() === own.toLowerCase()) ? '' : t;
  };
  // An id resolves in the element's own shadow root first, then each enclosing one.
  const getById = (id, from) => {
    for (let r = from && from.getRootNode(); r && r.host; r = r.host.getRootNode()) {
      // Synthetic shadow roots (LWC) throw on getElementById; querySelector works on both kinds.
      const hit = r.querySelector(`[id="${CSS.escape(id)}"]`);
      if (hit) return hit;
    }
    return document.getElementById(id);
  };
  const byIds = (ids, from) => clean((ids || '').split(/\s+/).map(id => textOf(getById(id, from))).join(' '));
  const optionText = (input) => {
    const lab = input.labels && input.labels[0];
    if (lab) return textOf(lab);
    if (input.getAttribute('aria-labelledby')) { const t = byIds(input.getAttribute('aria-labelledby'), input); if (t) return t; }
    if (input.getAttribute('aria-label')) return clean(input.getAttribute('aria-label'));
    const wrap = input.closest('label');
    if (wrap) return textOf(wrap);
    const sib = input.nextElementSibling;
    return sib ? textOf(sib) : clean(input.value);
  };
  // Unlabelled control: the text just before it (a <p> question above a styled widget).
  // Stops at a sibling that holds another control: that text belongs to the previous field.
  const CTL = 'input:not([type="hidden"]), select, textarea, [role="combobox"]';
  const nearText = (el) => {
    let node = el;
    for (let depth = 0; up(node) && depth < 9; depth++, node = up(node)) {
      for (let sib = node.previousSibling; sib; sib = sib.previousSibling) {
        // Bare text before a control ("Phone Type <span>*</span> <menu>") is its label too.
        if (sib.nodeType === Node.TEXT_NODE) { const t = clean(sib.nodeValue); if (t) return t.length < 600 ? t : ''; continue; }
        if (sib.nodeType !== Node.ELEMENT_NODE || !visible(sib)) continue;
        if (sib.querySelector(CTL) || deepAll(sib, CTL).length) return '';
        const t = textOf(sib);
        if (t) return t.length < 600 ? t : '';
      }
    }
    return '';
  };
  const labelFor = (el) => {
    if (el.getAttribute('aria-labelledby')) {
      const t = byIds(el.getAttribute('aria-labelledby'), el);
      if (t) return t;
    }
    if (el.labels && el.labels.length) {
      // A <label> that wraps its control would read the control's options too; drop them.
      const lab = el.labels[0];
      let t = textOf(lab);
      if (lab.contains(el)) {
        const copy = lab.cloneNode(true);
        copy.querySelectorAll('select, textarea, input, [role="listbox"]').forEach(n => n.remove());
        t = clean(copy.textContent);
      }
      if (t) return t;
    }
    if (ariaLabel(el)) return ariaLabel(el);
    const fs = el.closest('fieldset');
    if (fs) {
      const lg = fs.querySelector('legend');
      if (lg && textOf(lg)) return textOf(lg);
    }
    const near = nearText(el);
    if (near) return near;
    // Nearest ancestor holding a label-like element before this control.
    let node = up(el);
    for (let depth = 0; node && depth < 6; depth++, node = up(node)) {
      const cand = node.querySelector('label, legend, [class*="label" i], [class*="question" i], [class*="title" i]');
      if (cand && !deepContains(cand, el) && (cand.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) {
        const t = textOf(cand);
        if (t && t.length < 600) return t;
      }
    }
    return clean(el.getAttribute('placeholder') || el.name || el.id || '');
  };
  // The label element as rendered, asterisk included (labelFor's text has it stripped).
  const labelEl = (el) => {
    if (el.getAttribute('aria-labelledby')) return getById(el.getAttribute('aria-labelledby').split(/\s+/)[0], el);
    if (el.labels && el.labels.length) return el.labels[0];
    const fs = el.closest('fieldset');
    if (fs && fs.querySelector('legend')) return fs.querySelector('legend');
    let node = up(el);
    for (let depth = 0; node && depth < 6; depth++, node = up(node)) {
      const cand = node.querySelector('label, legend, [class*="label" i], [class*="question" i], [class*="title" i]');
      if (cand && !deepContains(cand, el) && (cand.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) return cand;
    }
    return null;
  };
  const STAR = /[*✱]\s*$/;
  const requiredOf = (el, label, container) => {
    if (el.required || el.getAttribute('aria-required') === 'true') return true;
    // A bare "*" element just before the control or one of its two wrappers (Salesforce menus).
    for (let n = el, d = 0; n && d < 3; n = up(n), d++) {
      const prev = n.previousElementSibling;
      if (prev && /^[*✱]$/.test((prev.textContent || '').trim())) return true;
    }
    if (container && container.querySelector('[aria-required="true"], [required]')) return true;
    const lab = labelEl(el);
    // A "required" class marks the field only on a mark ("*", "Required"), not on a wrapper
    // holding the label's own words (SmartRecruiters' "label-required-group", #842).
    const mark = (m) => !/[a-z]{3,}/i.test((m.textContent || '').replace(/required/gi, ''));
    if (lab && (STAR.test((lab.innerText || '').trim()) || /required/i.test(lab.className || '') || [...lab.querySelectorAll('[class*="required" i]')].some(mark))) return true;
    const raw = (container && (container.innerText || '')) || '';
    return STAR.test(label || '') || /^[^\n]*[*✱]/.test(raw.split('\n')[0] || '');
  };
  // A group's question label (not an option label) marked required by class or asterisk.
  const questionRequired = (container, group) => {
    if (!container) return false;
    const optionLabels = new Set(group.flatMap(g => [...(g.labels || [])]));
    return [...container.querySelectorAll('label, legend')].some(l => !optionLabels.has(l) && (/required/i.test(l.className || '') || STAR.test((l.innerText || '').trim())));
  };
  // Question text for a radio/checkbox group: the group container's own text minus its options.
  const groupLabel = (inputs, start) => {
    const first = inputs[0];
    const rg = first.closest('[role="radiogroup"], [role="group"], fieldset');
    if (rg) {
      if (rg.getAttribute('aria-labelledby')) { const t = byIds(rg.getAttribute('aria-labelledby'), rg); if (t) return { label: t, container: rg }; }
      if (rg.getAttribute('aria-label')) return { label: clean(rg.getAttribute('aria-label')), container: rg };
      const lg = rg.querySelector('legend');
      if (lg && textOf(lg)) return { label: textOf(lg), container: rg };
    }
    let node = start || up(first);
    while (node && !inputs.every(i => deepContains(node, i))) node = up(node);
    for (let depth = 0; node && depth < 4; depth++, node = up(node)) {
      // A box holding another question's control is no box of this group: its first line would be that question.
      if (deepAll(node, CTL).some(c => !inputs.includes(c))) break;
      const opts = new Set(inputs.map(optionText));
      const row = inputs.map(optionText).join(' '); // options side by side read as one line
      const lines = (node.innerText || '').split('\n').map(clean).filter(Boolean).filter(l => !opts.has(l) && l !== row);
      if (lines.length) return { label: lines[0], container: node };
    }
    // No question text of its own (military-status boxes): the text above the group, else the inputs'
    // name, else its options.
    const container = rg || first.parentElement;
    const above = nearText(container) || nearText(first);
    return { label: above || clean(first.name) || inputs.slice(0, 2).map(optionText).join(' / '), container };
  };

  // Workday's widgets (fill picks a Workday list by type-ahead, never an option click).
  const workday = (el) => /workday/i.test(location.hostname) || !!el.closest('[data-automation-id^="formField-"]');
  const fields = [];
  const seenGroups = new Set();
  // Div comboboxes (Rippling and others) have no input inside; they are fields too.
  // Salesforce picklists are lightning-button-menu buttons whose items are role=menuitem.
  const isMenu = (el) => el.getAttribute('aria-haspopup') === 'listbox'
    || (el.getAttribute('aria-haspopup') === 'true' && /^LIGHTNING-BUTTON-MENU$/.test((el.getRootNode().host || {}).tagName || ''));
  const controls = deepAll(root, 'input, textarea, select, [role="combobox"]:not(input):not(:has(input)), button[aria-haspopup="listbox"], button[aria-haspopup="true"]');
  for (const el of controls) {
    const type = (el.getAttribute('type') || el.tagName).toLowerCase();
    if (el.tagName === 'BUTTON' && !isMenu(el)) continue;
    if (['hidden', 'submit', 'button', 'image', 'reset', 'search'].includes(type) && !isMenu(el)) continue;
    if (type === 'password') continue; // accounts are the user's (scripts/apply/account.mjs)
    if (/captcha/i.test(el.name || el.id || '')) continue;
    // Workday's date is two or three boxes (month, day, year) in one field: the month box stands for the field,
    // and fill types the digits into it (#832, October 30: 062026 into the Month box, slowly).
    const wdDate = el.getAttribute('data-automation-id') || '';
    if (/^dateSection(Month|Day|Year)/i.test(wdDate)) {
      if (!/Month/i.test(wdDate)) continue;
      const box = el.closest('[data-automation-id^="formField-"]') || up(up(up(el))) || up(el);
      const lab = box && box.querySelector('label, legend');
      const label = (lab && textOf(lab)) || labelFor(el);
      const parts = box ? [...box.querySelectorAll('input[data-automation-id^="dateSection"]')] : [el];
      fields.push({ id: tag(el), kind: 'date', label, name: el.id, required: requiredOf(el, label, box), value: parts.map(p => p.value).filter(Boolean).join('/'), workday: true, parts: parts.length });
      continue;
    }
    // Honeypots: fields only bots fill. Filling one flags the application as spam.
    if (/beecatcher|honey[_-]?pot|hp[_-]?field|bot[_-]?trap/i.test(`${el.name} ${el.id} ${el.dataset.automationId || ''}`)) continue;
    if (/robots only|for robots|do not (fill|enter|complete)|leave (this|it) (field )?(blank|empty)|if you are (a )?human/i.test(labelFor(el))) continue;
    if (el.closest('[aria-hidden="true"]') && type !== 'file') continue;
    // The site's own header and menus are not the form: Workday's language and settings buttons, read as
    // fields, made a page still loading look ready (October 28, #834).
    if (el.closest('header, nav, [role="banner"], [role="navigation"]')) continue;
    // Workday's dropdown keeps its value in a text box right after the button: the button is the field.
    if (el.tagName === 'INPUT' && type === 'text' && el.previousElementSibling && el.previousElementSibling.matches('button[aria-haspopup="listbox"]')) continue;
    if (type === 'file') {
      // File inputs are usually hidden behind an "Attach" button; keep them regardless.
      // Their own label is often just "Attach", so prefer the section's group label.
      const BLURB = /^(click (here )?to )?(attach|upload|browse|choose (a )?file|drop|drag)/i;
      // A blurb says nothing, unless it names the document ("Upload Your Resume").
      const names = (t) => t && (!BLURB.test(t) || /resume|r[ée]sum[ée]|\bcv\b|cover letter|transcript|portfolio/i.test(t));
      const own = (texts) => clean(texts.filter(names).join(' '));
      // The input's own aria-labelledby or <label> names it first (Workable: "Resume" plus its "Choose file"),
      // before an icon's label up the page reads as its SVG fallback text.
      let box = up(el), label = own((el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(id => textOf(getById(id, el))))
        || own([...(el.labels || [])].map(textOf));
      for (let depth = 0; box && depth < 8 && !label; depth++, box = up(box)) {
        // Workday's drop zone points at "Upload a file (5MB max)"; its Resume/CV group is further up.
        if (box.getAttribute('aria-labelledby')) { const named = byIds(box.getAttribute('aria-labelledby'), box); if (names(named)) label = named; }
        // SmartRecruiters titles its "Resume *" section with a component, not a heading (#842).
        const lab = !label && box.querySelector('label, [class*="label" i], [id$="-label"], h2, h3, h4, h5, [data-test*="title" i]');
        if (lab && names(textOf(lab))) label = textOf(lab);
      }
      box = box || up(el);
      // The input's own label is often the drop-zone blurb; the section heading above says what it is.
      if (!label) { const own = labelFor(el); label = (BLURB.test(own) && nearText(el)) || own; }
      label = clean(label.replace(/total \d+ files? selected|drop or select.*$|drag (and|&) drop.*$/gi, ''));
      // Required and the uploaded file's name are read in the file's own box, never from the whole form the
      // label walk above can reach (another field's "required", another upload's name). The name may sit a few
      // levels up from the input (Workday's Autofill with Resume page lists the upload beside the drop zone):
      // the walk stops at a box holding another file input, and at the form.
      const scope = el.closest('[data-automation-id^="formField-"], fieldset, [class*="field" i], [class*="question" i], [class*="upload" i], [class*="attach" i]')
        || (up(el) && !/^(FORM|BODY|MAIN|HTML)$/.test(up(el).tagName) ? up(el) : null);
      const FILE = /[^\s/\\]+\.(pdf|docx?)\b/i, FILE_WORDS = /[\w()-]+(?: [\w()-]+){0,4}\.(pdf|docx?)\b/i;
      let value = el.files && el.files.length ? el.files[0].name : '';
      for (let node = scope || up(el), depth = 0; !value && node && depth < 5 && !/^(FORM|BODY|MAIN|HTML)$/.test(node.tagName); node = up(node), depth++) {
        if (deepAll(node, 'input[type="file"]').some(other => other !== el)) break;
        const text = textOf(node);
        value = (text.match(FILE) || text.match(FILE_WORDS) || [''])[0];
      }
      fields.push({ id: tag(el), kind: 'file', label, name: el.name || el.id, required: requiredOf(el, label, scope), value });
      continue;
    }
    // TinyMCE hides its textarea and draws its editor, a frame, right after it (November 1): the editor is the field.
    const mce = el.tagName === 'TEXTAREA' && el.nextElementSibling && el.nextElementSibling.matches('.tox-tinymce, .mce-tinymce') ? el.nextElementSibling : null;
    if (mce && visible(mce)) {
      const body = mce.querySelector('iframe')?.contentDocument?.body;
      const label = labelFor(el);
      fields.push({ id: tag(mce), kind: 'textarea', label, name: el.name || el.id, required: requiredOf(el, label, null), value: clean(body ? body.innerText : el.value), rich: true });
      continue;
    }
    if (!shown(el)) continue;
    if (type === 'radio' || type === 'checkbox') {
      // Hidden backing input of a Yes/No button pair: the buttons are the field.
      if (el.parentElement && el.parentElement.querySelectorAll(':scope > button').length >= 2) continue;
      // Checkbox groups whose boxes each carry their own name are grouped by fieldset.
      const fs = type === 'checkbox' ? el.closest('fieldset') : null;
      const fsBoxes = fs ? [...fs.querySelectorAll('input[type="checkbox"]')].filter(shown) : [];
      const byFieldset = fsBoxes.length > 1;
      // Inside a shadow root each option often sits in its own component with no shared
      // name: the group is the nearest ancestor holding two or more such options.
      let box = null, boxed = [];
      if (!byFieldset && inShadow(el)) {
        const sel = `input[type="${type}"]${el.name ? `[name="${CSS.escape(el.name)}"]` : ''}`;
        for (let n = up(el), d = 0; n && d < 8 && !box; n = up(n), d++) {
          const found = deepAll(n, sel).filter(shown);
          if (found.length > 1) { box = n; boxed = found; }
        }
      }
      const key = byFieldset ? `fs:${tag(fs)}` : box ? `box:${tag(box)}` : `${type}:${el.name || el.id}`;
      if (seenGroups.has(key)) continue;
      const named = el.name && !inShadow(el) ? [...root.querySelectorAll(`input[type="${type}"][name="${CSS.escape(el.name)}"]`)].filter(shown) : [];
      const group = byFieldset ? fsBoxes : box ? boxed : named.length ? named : [el];
      seenGroups.add(key);
      if (type === 'checkbox' && group.length === 1) {
        const label = optionText(el) || labelFor(el);
        const container = el.closest('div') || el.parentElement;
        fields.push({ id: tag(el), kind: 'checkbox', label, name: el.name, required: requiredOf(el, label, null), value: el.checked });
        continue;
      }
      const { label, container } = groupLabel(group, box);
      const id = tag(container);
      group.forEach((g, i) => { g.dataset.applyOpt = `${id}:${i}`; });
      fields.push({ id, kind: type === 'radio' ? 'radio' : 'checkboxes', label, name: el.name,
        required: group.some(g => g.required) || requiredOf(el, label, container) || questionRequired(container, group),
        options: group.map(optionText), value: group.filter(g => g.checked).map(optionText).join('; ') });
      continue;
    }
    // A native list stays one, whatever role it carries (iCIMS marks its selects combobox: read as one, their
    // options ran together and fill found no list to open, October 31).
    if (el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && (el.getAttribute('role') === 'combobox' || isMenu(el))) {
      const label = labelFor(el);
      const copy = el.cloneNode(true);
      copy.querySelectorAll('[class*="assistive" i]').forEach(n => n.remove());
      const shownText = clean(copy.textContent);
      const f = { id: tag(el), kind: 'combobox', label, name: el.id, required: requiredOf(el, label, null), typeable: false,
        value: /^((please )?(select|choose)\b.*|--.*)$/i.test(shownText) ? '' : shownText, multiple: false };
      if (el.getAttribute('aria-haspopup') === 'true') f.menu = true;
      if (workday(el)) f.workday = true;
      fields.push(f);
      continue;
    }
    // Workday's search prompt: typed text is cleared on blur, only a picked option sticks,
    // and the picked ones show as pills beside the box.
    const prompt = el.tagName === 'INPUT' && el.closest('[data-automation-id="multiSelectContainer"]');
    if (prompt) {
      const label = labelFor(el);
      const pills = [...prompt.querySelectorAll('[data-automation-id="selectedItem"]')].map(textOf).filter(Boolean);
      fields.push({ id: tag(el), kind: 'combobox', label, name: el.name || el.id, required: requiredOf(el, label, null),
        value: pills.join('; '), multiple: true, prompt: true, workday: true });
      continue;
    }
    if (el.tagName !== 'SELECT' && (el.getAttribute('role') === 'combobox' || el.closest('[role="combobox"]'))) {
      const label = labelFor(el);
      const ctl = el.closest('[class*="control" i]') || el.parentElement;
      const single = ctl && ctl.querySelector('[class*="single-value" i], [class*="singleValue" i]');
      const multi = ctl ? [...ctl.querySelectorAll('[class*="multi-value__label" i], [class*="multiValue" i] > div:first-child')].map(textOf) : [];
      fields.push({ id: tag(el), kind: 'combobox', label, name: el.name || el.id, required: requiredOf(el, label, null),
        value: single ? textOf(single) : (multi.join('; ') || el.value || ''), multiple: multi.length > 0 || !!(ctl && /multi/i.test(ctl.className)), ...(workday(el) ? { workday: true } : {}) });
      continue;
    }
    const label = labelFor(el);
    if (el.tagName === 'SELECT') {
      // A placeholder (an option with no value) is no choice; fill.mjs picks by label, so the index need not line up.
      const opts = [...el.options].filter(o => o.value !== '').map(o => clean(o.textContent));
      const sel = el.options[el.selectedIndex];
      fields.push({ id: tag(el), kind: 'select', label, name: el.name || el.id, required: requiredOf(el, label, null),
        options: opts, value: sel && sel.value ? clean(sel.textContent) : '', multiple: el.multiple });
      continue;
    }
    const kind = el.tagName === 'TEXTAREA' ? 'textarea' : (['email', 'tel', 'url', 'number', 'date'].includes(type) ? type : type === 'month' ? 'date' : 'text');
    const f = { id: tag(el), kind, label, name: el.name || el.id, required: requiredOf(el, label, null), value: el.value || '' };
    if (el.maxLength > 0 && el.maxLength < 100000) f.maxLength = el.maxLength;
    fields.push(f);
  }
  // Yes/No button pairs (Ashby and similar) — no input element behind them.
  for (const grp of root.querySelectorAll('div, span')) {
    const btns = [...grp.children].filter(ch => ch.tagName === 'BUTTON' && visible(ch));
    if (btns.length < 2 || btns.length > 5) continue;
    const texts = btns.map(textOf);
    if (!texts.some(t => /^yes$/i.test(t)) || texts.some(t => t.length > 40)) continue;
    const label = labelFor(btns[0]) || '';
    const id = tag(grp);
    btns.forEach((b, i) => { b.dataset.applyOpt = `${id}:${i}`; });
    const picked = btns.find(b => /active|selected|checked|pressed/i.test(b.className) || b.getAttribute('aria-pressed') === 'true');
    fields.push({ id, kind: 'buttons', label, name: '', required: requiredOf(btns[0], label, grp.parentElement), options: texts, value: picked ? textOf(picked) : '' });
  }
  // The site's complaint about a control, when it shows one: an invalid control's description, or an error
  // line in its box (Workday's errorMessage, a role=alert). Help text is not an error.
  const GOOD = /success|uploaded|saved|complete|added/i;
  const errorOf = (el, label) => {
    const invalid = el.getAttribute('aria-invalid') === 'true';
    const ids = el.getAttribute('aria-errormessage') || (invalid ? el.getAttribute('aria-describedby') : '');
    let t = ids ? byIds(ids, el) : '';
    if (!t) {
      const box = el.closest('[data-automation-id^="formField-"]') || up(up(el)) || up(el);
      // A live region that says the upload went well, or only repeats the label, is no complaint.
      const e = box && [...box.querySelectorAll('[data-automation-id="errorMessage"], [role="alert"], [aria-live="assertive"]')].find(x => visible(x) && clean(x.innerText) && !GOOD.test(x.innerText) && clean(x.innerText).toLowerCase() !== (label || '').toLowerCase());
      t = e ? clean(e.innerText) : '';
    }
    if (!t && invalid) t = 'the site marks it invalid';
    return t && t.length < 200 ? t : '';
  };
  for (const f of fields) {
    const el = deepAll(document, `[data-apply-id="${f.id}"]`)[0];
    const err = el && errorOf(el, f.label);
    if (err) f.error = err;
  }
  // The page around the controls, which the agents grepped saved snapshots for (November 1: 309 reads in a day,
  // for open lists' options, buttons, headings, errors and steps): the step it's on, its headings, the site's
  // alerts, an open dialog or list, its buttons, and its words when it has no controls (a thank-you page). Buttons
  // and options are tagged like the controls, so the agent clicks one by its id, without a snapshot.
  const viewOf = () => {
    const chrome = (el) => !!el.closest('header, nav, footer, [role="banner"], [role="navigation"], [role="contentinfo"]');
    const short = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
    // Workday's "current step 4 of 6", iCIMS' "(Current Step)", or a step marked aria-current.
    let step = '';
    for (const el of deepAll(root, 'li, [role="listitem"], [role="tab"], [aria-current]')) {
      const cur = el.getAttribute('aria-current');
      const marked = /current step/i.test(`${textOf(el)} ${el.getAttribute('aria-label') || ''}`) || cur === 'step'
        || (cur && cur !== 'false' && el.closest('[class*="step" i], [class*="progress" i], [aria-label*="progress" i], [aria-label*="step" i]'));
      if (!marked || !visible(el)) continue;
      step = clean(textOf(el).replace(/\(\s*current step\s*\)/gi, ' ').replace(/\bcurrent step\b/gi, 'step'));
      step = short(step.charAt(0).toUpperCase() + step.slice(1), 120);
      break;
    }
    // Else a line that says "Step 2 of 5".
    const walk = document.createTreeWalker(root === document ? document.body : root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n && !step; n = walk.nextNode()) {
      if (/^\s*step \d+ (of|\/) \d+\b/i.test(n.nodeValue) && visible(n.parentElement)) step = short(textOf(n.parentElement), 120);
    }
    const headings = [...new Set(deepAll(root, 'h1, h2, h3, [role="heading"]')
      .filter(el => !(Number(el.getAttribute('aria-level')) > 3) && !chrome(el) && visible(el)).map(textOf).filter(t => t && t.length <= 120))].slice(0, 6);
    const said = new Set(fields.flatMap(f => [f.error, f.label]).filter(Boolean));
    const alerts = [...new Set(deepAll(root, '[role="alert"], [role="alertdialog"], [aria-live="assertive"]').filter(visible).map(el => short(textOf(el), 300))
      .filter(t => t && !said.has(t) && !GOOD.test(t)))].slice(0, 4);
    const words = (el) => short(clean(el.innerText || el.value || '') || clean(el.getAttribute('aria-label') || el.title || ''), 60);
    const press = (el) => ({ id: tag(el), words: words(el), ...(el.disabled || el.getAttribute('aria-disabled') === 'true' ? { disabled: true } : {}) });
    const fieldIds = new Set(fields.map(f => f.id));
    const all = deepAll(root, 'button, [role="button"], input[type="submit"], input[type="button"], a[class*="btn" i], a[class*="button" i]')
      .filter(el => !el.dataset.applyOpt && !fieldIds.has(el.dataset.applyId) && !isMenu(el) && !chrome(el) && !el.closest('[role="listbox"], [role="menu"]') && visible(el) && words(el));
    const pressable = all.filter(el => !all.some(o => o !== el && el.contains(o)));
    // A dialog's buttons are said with it (a cookie banner is one too, so the page's own stay listed).
    const dlg = deepAll(root, '[role="dialog"], [role="alertdialog"], dialog[open], [aria-modal="true"]').filter(visible).pop();
    const dialog = dlg && { name: short(clean(dlg.getAttribute('aria-label') || '') || byIds(dlg.getAttribute('aria-labelledby'), dlg) || textOf(dlg.querySelector('h1, h2, h3, [role="heading"]')), 100),
      text: short(textOf(dlg), 300), buttons: pressable.filter(el => dlg.contains(el)).map(press) };
    const buttons = pressable.filter(el => !dlg || !dlg.contains(el)).map(press);
    // An open list (a Workday prompt, a menu), the last opened, and the box it belongs to. Workday's picked
    // pills are a listbox too ("items selected"): no open list.
    let list = null;
    for (const l of deepAll(root, '[role="listbox"], [role="menu"]')) {
      if (/\bselected\b/i.test(l.getAttribute('aria-label') || '') || !visible(l)) continue;
      const opts = deepAll(l, '[role="option"], [role="menuitem"], [role="menuitemradio"], [role="treeitem"]').filter(visible);
      if (opts.length) list = { l, opts };
    }
    if (list) {
      const owner = (list.l.id && deepAll(root, `[aria-controls~="${CSS.escape(list.l.id)}"], [aria-owns~="${CSS.escape(list.l.id)}"]`)[0])
        || deepAll(root, '[aria-expanded="true"]').find(e => e.matches('input, button, [role="combobox"]') && !chrome(e));
      const field = owner && fields.find(f => f.id === owner.dataset.applyId);
      list = { label: short((field && field.label) || (owner && labelFor(owner)) || '', 120), total: list.opts.length, options: list.opts.slice(0, 40).map(o => ({ id: tag(o), words: short(textOf(o), 80) })) };
    }
    // Two controls under one label (Workday's Work Experience 1 and 2) are told apart by the heading above each.
    const count = {};
    for (const f of fields) count[f.label] = (count[f.label] || 0) + 1;
    const heads = deepAll(root, 'h1, h2, h3, h4, h5, h6, [role="heading"], legend').filter(visible);
    const tagged = new Map(deepAll(document, '[data-apply-id]').map(e => [e.dataset.applyId, e]));
    const sections = {};
    for (const f of fields.filter(x => count[x.label] > 1)) {
      const el = tagged.get(f.id);
      const h = el && heads.filter(x => x.getRootNode() === el.getRootNode() && (x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)).pop();
      if (h && textOf(h)) sections[f.id] = short(textOf(h), 80);
    }
    const main = deepAll(root, 'main, [role="main"]').find(visible) || (root === document ? document.body : root);
    return { step, headings, alerts, dialog, list, buttons, sections, text: fields.length ? '' : short(clean(main.innerText || ''), 600) };
  };
  const view = withView ? viewOf() : null;
  document.body.dataset.applySeq = String(seq);
  return withView ? { fields, view } : fields;
}

// A control's name as Playwright reads it, the name the agent's snapshot shows ('- combobox "What school…"').
export async function accessibleName(loc) {
  const line = (await loc.ariaSnapshot({ timeout: 2000 }).catch(() => '')).split('\n')[0].replace(/^- /, '').replace(/^'(.*)'$/, (_, q) => q.replace(/''/g, "'"));
  const m = line.match(/^[\w-]+ ("(?:[^"\\]|\\.)*")/);
  try { return m ? JSON.parse(m[1]).replace(/\s+/g, ' ').trim() : ''; } catch { return ''; }
}

// A label that is only an id ("question_f61076c8-eb93-…").
const ID_LIKE = (s) => /^\S{12,}$/.test(s || '') && /\d/.test(s) && /[_-]/.test(s);

// Radio groups the page draws with roles and no inputs, which the scan above cannot see: each tagged like the
// scan's own groups, so fill clicks its options by their words.
async function roleGroups(frame, root) {
  const scope = root ? frame.locator(root) : frame;
  const out = [];
  for (const g of await scope.getByRole('radiogroup').all().catch(() => [])) {
    const radios = await g.getByRole('radio').all().catch(() => []);
    if (radios.length < 2 || (await radios[0].evaluate(e => e.tagName === 'INPUT' && !!e.dataset.applyOpt).catch(() => true))) continue;
    const id = await g.evaluate((e) => {
      if (!e.dataset.applyId) { const seq = Number(document.body.dataset.applySeq || 0) + 1; e.dataset.applyId = `f${seq}`; document.body.dataset.applySeq = String(seq); }
      return e.dataset.applyId;
    });
    const options = [], picked = [];
    for (const [i, r] of radios.entries()) {
      await r.evaluate((e, v) => { e.dataset.applyOpt = v; }, `${id}:${i}`);
      const name = await accessibleName(r);
      options.push(name);
      if (await r.isChecked().catch(() => false)) picked.push(name);
    }
    const required = await g.evaluate(e => e.getAttribute('aria-required') === 'true').catch(() => false);
    out.push({ id, kind: 'radio', label: await accessibleName(g), name: '', required, options, value: picked.join('; ') });
  }
  return out;
}

// The page's controls, from the frame that holds the form (an iCIMS or PCRecruiter iframe, else the page). A
// control named only by an id takes the name Playwright reads for it, and radio groups drawn with roles are
// added: SmartRecruiters' screening page listed its questions as question_<uuid> and had no Yes/No questions at
// all (October 31), while the agent's snapshot named every one.
export async function scanPage(frame, root = null) {
  return (await readPage(frame, root, false)).fields;
}

// scanPage, and with `view` the page around the controls too (form.mjs page): { fields, view }.
export async function readPage(frame, root = null, view = true) {
  const out = await frame.evaluate(scanForm, view ? { root, view } : root);
  const fields = view ? out.fields : out;
  for (const f of fields) {
    if (!ID_LIKE(f.label)) continue;
    const name = await accessibleName(frame.locator(`[data-apply-id="${f.id}"]`).first());
    if (name && !ID_LIKE(name)) f.label = name;
  }
  return { fields: fields.concat(await roleGroups(frame, root)), view: view ? out.view : null };
}

// A click target's lead-in for the frame that holds the form ('' for the page itself): the browser tools take a
// selector as a click's target, and it enters an iframe this way (iCIMS).
export async function frameTarget(frame) {
  let lead = '';
  for (let f = frame; f.parentFrame(); f = f.parentFrame()) {
    const el = await f.frameElement();
    const sel = await el.evaluate((e) => (e.id ? `iframe#${CSS.escape(e.id)}` : e.name ? `iframe[name=${JSON.stringify(e.name)}]`
      : e.getAttribute('src') ? `iframe[src=${JSON.stringify(e.getAttribute('src'))}]` : 'iframe'));
    lead = `${sel} >> internal:control=enter-frame >> ${lead}`;
  }
  return lead;
}
