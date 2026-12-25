// =====================================
//  QUESTION BUILDER (Settings)
// =====================================
let cqBuilder = null;   // { editIdx: number|null, q: builder-state }
let cqPreviewEl = null; // preview box of the builder currently on screen

function cqNewBQ()   { return { text: '', type: 'text', unit: '', min: '', max: '', step: '', optionsText: '', subs: [], days: [] }; }
function cqNewBSub() { return { label: '', type: 'text', unit: '', min: '', max: '', step: '', optionsText: '', days: [], children: [] }; }
function cqNewBChild(parent) { return { label: '', type: 'text', unit: '', min: '', max: '', step: '', optionsText: '', days: [], cond: cqDefaultCond(parent) }; }

// ---- Condition helpers (sub-question ka sub-question tab dikhe jab condition poori ho) ----
function cqParentOptions(p) {
  if (p.type === 'yesno') return ['Yes', 'No'];
  return (p.optionsText || '').split('\n').map(x => x.trim()).filter(Boolean);
}
function cqDefaultCond(p) {
  const t = p.type || 'text';
  if (t === 'yesno') return { op: 'eq', value: 'Yes' };
  if (t === 'choice') return { op: 'eq', value: cqParentOptions(p)[0] || '' };
  if (t === 'multi') return { op: 'has', value: cqParentOptions(p)[0] || '' };
  if (t === 'number' || t === 'slider') return { op: 'gte', value: '' };
  return { op: 'filled', value: '' };
}
function cqCondOpOk(type, op) {
  if (type === 'yesno' || type === 'choice') return op === 'eq';
  if (type === 'multi') return op === 'has';
  if (type === 'number' || type === 'slider') return ['eq', 'gt', 'gte', 'lt', 'lte'].includes(op);
  return op === 'filled';
}
// runtime: kya condition poori ho rahi hai? (f = parent ka widget)
function cqCondMet(cond, parentSpec, f) {
  if (!cond) return true;
  const raw = f.get();
  const t = parentSpec.type || 'text';
  if (cond.op === 'filled') return !!f.text();
  if (cond.op === 'has') return Array.isArray(raw) && raw.includes(cond.value);
  if (t === 'number' || t === 'slider') {
    if (raw === '' || raw === null || raw === undefined) return false;
    const a = parseFloat(raw), b = parseFloat(cond.value);
    if (isNaN(a) || isNaN(b)) return false;
    return cond.op === 'eq' ? a === b : cond.op === 'gt' ? a > b : cond.op === 'gte' ? a >= b : cond.op === 'lt' ? a < b : a <= b;
  }
  return raw === cond.value;
}

// saved question -> builder state
function cqToBuilder(q) {
  const o = qObj(q);
  const base = s => ({
    type: s.type || 'text',
    unit: s.unit || '',
    min:  s.min  == null ? '' : String(s.min),
    max:  s.max  == null ? '' : String(s.max),
    step: s.step == null ? '' : String(s.step),
    optionsText: (s.options || []).join('\n'),
    repeat: !!s.repeat,
    showMax: !!s.showMax,
    bdCat: s.bdCat || '',
    bdScope: s.bdScope || 'today',
    bdWin: !!s.bdWin, bdFrom: s.bdFrom, bdTo: s.bdTo,
    stDay: s.stDay, stFrom: s.stFrom, stTo: s.stTo,
    bdFilter: s.bdFilter ? bdQFilter(s.bdFilter) : null,
    fields: (s.fields || []).map(function fb(fl) {
      return {
        bdCat: fl.bdCat || '', bdScope: fl.bdScope || 'today',
        bdWin: !!fl.bdWin, bdFrom: fl.bdFrom, bdTo: fl.bdTo,
        stDay: fl.stDay, stFrom: fl.stFrom, stTo: fl.stTo,
        bdFilter: fl.bdFilter ? bdQFilter(fl.bdFilter) : null,
        label: fl.label || '', type: fl.type || 'text', unit: fl.unit || '',
        min: fl.min == null ? '' : String(fl.min), max: fl.max == null ? '' : String(fl.max),
        step: fl.step == null ? '' : String(fl.step), optionsText: (fl.options || []).join('\n'),
        repeat: !!fl.repeat, showMax: !!fl.showMax, fields: (fl.fields || []).map(fb)
      };
    })
  });
  // sub-question / condition sub-question (kisi bhi depth ka)
  const node = (s, withCond) => {
    if (s.type === 'note') return { type: 'note', text: s.text || '', days: Array.isArray(s.days) ? [...s.days] : [], children: [] };
    const n = Object.assign({ label: s.label || '', days: Array.isArray(s.days) ? [...s.days] : [] }, base(s), {
      children: (s.children || []).map(c => node(c, true))
    });
    if (withCond) n.cond = Object.assign({ op: 'eq', value: '' }, s.cond || {});
    return n;
  };
  return Object.assign({ text: o.text || '', days: Array.isArray(o.days) ? [...o.days] : [] }, base(o), {
    subs: (o.subs || []).map(s => node(s, false))
  });
}

// builder state -> clean saved spec (or an error message)
function cqCleanField(s, isSub) {
  if (isSub && s.type === 'note') {
    const text = (s.text || '').trim();
    if (!text) return { err: 'Note khali hai. Likho ya hata do.' };
    const no = { type: 'note', text: text };
    if (s.days && s.days.length && s.days.length < 7) no.days = [...s.days].sort((a, b) => a - b);
    return { spec: no };
  }
  const type = s.type || 'text';
  const o = { type: type };
  if (isSub) {
    const label = (s.label || '').trim();
    if (!label) return { err: 'Give every sub-question a name.' };
    o.label = label;
    if (s.days && s.days.length && s.days.length < 7) o.days = [...s.days].sort((a, b) => a - b);
  }
  if (type === 'number' || type === 'slider') {
    const unit = (s.unit || '').trim();
    if (unit) o.unit = unit;
    ['min', 'max', 'step'].forEach(k => { const v = parseFloat(s[k]); if (!isNaN(v)) o[k] = v; });
    if (type === 'slider') {
      if (o.min === undefined) o.min = 0;
      if (o.max === undefined) o.max = 10;
      if (o.step === undefined) o.step = 1;
    }
    if (type === 'slider' && s.showMax) o.showMax = true;
    if (o.min !== undefined && o.max !== undefined && o.min >= o.max) return { err: 'Min must be smaller than max.' };
    if (o.step !== undefined && !(o.step > 0)) return { err: 'Step must be greater than 0.' };
  }
  if (type === 'group') {
    const fs = Array.isArray(s.fields) ? s.fields : [];
    if (fs.length < 2) return { err: 'Multiple fields me kam se kam 2 fields chahiye.' };
    const out = [];
    for (const fl of fs) {
      const label = (fl.label || '').trim();
      if (!label) return { err: 'Har field ko ek naam do (jaise Exercise, Reps, Sets).' };
      const r = cqCleanField(fl, false);
      if (r.err) return { err: label + ': ' + r.err };
      r.spec.label = label;
      out.push(r.spec);
    }
    o.fields = out;
    if (s.repeat) o.repeat = true;
  }
  if (type === 'screentime') Object.assign(o, stQSpec(s));
  if (type === 'bdtasks' || type === 'bdprogress') {
    o.bdCat = String(s.bdCat || '');
    o.bdScope = BD_Q_SCOPES.some(c => c.v === s.bdScope) ? s.bdScope : 'today';
    if (o.bdScope === 'custom') o.bdFilter = bdQFilter(s.bdFilter);
    if (type === 'bdprogress' && s.bdWin) Object.assign(o, bdWinSpec(s));
  }
  if (type === 'choice' || type === 'multi') {
    const options = (s.optionsText || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (options.length < 2) return { err: 'Add at least 2 options (one per line).' };
    o.options = options;
  }
  // condition sub-questions: kisi bhi depth tak recursive
  if (isSub && s.children && s.children.length) {
    const kids = [];
    const popts = cqParentOptions(s);
    for (const c of s.children) {
      const r = cqCleanField(c, true);
      if (r.err) return r;
      if (c.type === 'note') { kids.push(r.spec); continue; }
      const cd = c.cond || cqDefaultCond(s);
      const pt = s.type || 'text';
      if (!cqCondOpOk(pt, cd.op)) return { err: 'Condition galat hai: "' + r.spec.label + '".' };
      if (pt === 'yesno' || pt === 'choice' || pt === 'multi') {
        if (!popts.includes(cd.value)) return { err: '"' + r.spec.label + '" ki condition ka option "' + o.label + '" me nahi mila.' };
      } else if (pt === 'number' || pt === 'slider') {
        if (isNaN(parseFloat(cd.value))) return { err: '"' + r.spec.label + '" ki condition me number daalo.' };
      }
      r.spec.cond = { op: cd.op, value: (pt === 'number' || pt === 'slider') ? parseFloat(cd.value) : (cd.value || '') };
      kids.push(r.spec);
    }
    o.children = kids;
  }
  return { spec: o };
}

function cqBuildFinal(bq) {
  const text = (bq.text || '').trim();
  if (!text) return { err: 'Write the question first.' };
  const realSubs = bq.subs.filter(s => s.type !== 'note');
  if (realSubs.length) {
    const subs = [];
    for (const s of bq.subs) {
      const r = cqCleanField(s, true);
      if (r.err) return r;
      subs.push(r.spec);
    }
    const qq = { text: text, type: 'text', subs: subs };
    if (bq.days && bq.days.length && bq.days.length < 7) qq.days = [...bq.days].sort((a, b) => a - b);
    return { q: qq };
  }
  const r = cqCleanField(bq, false);
  if (r.err) return r;
  const noteSpecs = [];
  for (const s of bq.subs) {
    const nr = cqCleanField(s, true);
    if (nr.err) return nr;
    noteSpecs.push(nr.spec);
  }
  const _days = (bq.days && bq.days.length && bq.days.length < 7) ? [...bq.days].sort((a, b) => a - b) : null;
  if (r.spec.type === 'text' && !_days && !noteSpecs.length) return { q: text };          // plain text question stays a plain string
  const out = Object.assign({ text: text }, r.spec);
  if (_days) out.days = _days;
  if (noteSpecs.length) out.subs = noteSpecs;
  return { q: out };
}

// small grey line shown under a question in the settings list
function cqMetaLine(q) {
  const dl = _daysLabel(qObj(q).days);
  const base = _cqMetaCore(q);
  const dayPart = dl ? '📅 ' + dl : '';
  return [base, dayPart].filter(Boolean).join('  ·  ');
}
function cqCountKids(s) { return (s.children || []).reduce((n, c) => n + 1 + cqCountKids(c), 0); }
function _cqMetaCore(q) {
  const o = qObj(q);
  let m = '';
  const _real = (o.subs || []).filter(s => s.type !== 'note');
  const _notes = (o.subs || []).length - _real.length;
  const _noteTxt = _notes ? '📝 ' + _notes + ' note' + (_notes > 1 ? 's' : '') : '';
  if (_real.length) {
    m = _real.length + ' sub-question' + (_real.length > 1 ? 's' : '') + ': ' +
        _real.map(s => (s.label || '') + ' (' + cqTypeLabel(s.type) + ')' + (s.days && s.days.length ? ' 📅' + _daysLabel(s.days) : '') + (s.children && s.children.length ? ' ↳' + cqCountKids(s) : '')).join(', ') + (_noteTxt ? ' · ' + _noteTxt : '');
  } else {
    const t = o.type || 'text';
    if (t === 'text') return _noteTxt;
    m = cqTypeLabel(t);
    if (t === 'screentime') m += ': ' + stQLabel(o);
    if (t === 'bdtasks' || t === 'bdprogress') m += ': ' + bdSpecCatLabel(o) + ' · ' + bdSpecScopeLabel(o);
    if (t === 'slider' || t === 'number') {
      if (o.min !== undefined || o.max !== undefined) m += ' ' + (o.min !== undefined ? o.min : '') + '–' + (o.max !== undefined ? o.max : '');
      if (o.unit) m += ' ' + o.unit;
    }
    if (t === 'choice' || t === 'multi') m += ': ' + (o.options || []).join(', ');
    if (_noteTxt) m += ' · ' + _noteTxt;
  }
  return m.length > 160 ? m.slice(0, 157) + '…' : m;
}

// Format guide: AI ko entries ka answer format samjhane ke liye (Settings -> Copy format)
const CQ_FORMAT_GUIDE = [
  'JOURNAL ANSWER FORMAT GUIDE (read this before analysing my entries)',
  '',
  'Each custom question in an entry is stored as "Q: <question>" and "A: <answer line>". How to read the answer line:',
  '- "Label: value" = one sub-question and my answer to it. Sub-questions on the same level are separated by " | ".',
  '- "X: answer -> ( ... )" = everything inside the brackets are follow-up questions that belong to X. They were asked only because of my answer to X.',
  '- "Y [if X = Yes]" = the condition on X that made Y appear. Operators: =, >, >=, <, <=, "includes" (a multi-select contains that option), "is answered".',
  '- "{Field: value; Field: value}" = one combined answer with several fields, e.g. {Exercise: Push-ups; Reps: 20; Sets: 3}.',
  '- "#1 {...} #2 {...}" = the same combined answer repeated, one {...} per row (e.g. several exercises in one entry).',
  '- "[Note: ...]" = a fixed note I wrote for you about that exact question or block. It is context for you, not my answer.',
  '- A number or slider value is just the number I entered. "(out of N)" appears only on rating scales, and then N is the scale maximum. A unit (km, reps, hrs) is written after the number.',
  '- "Brain dump [Category] 3/5 complete. Done: A; B; C. Pending: D; E." = filled automatically from my Brain Dump task list when I saved the entry (day review). "Brain dump [Category] 4 task(s): A; B (done); ..." = my planned tasks fetched from the Brain Dump ("(done)" = already completed).',
  '- "Screen time [24 Dec, 12 AM – 12 PM] total 2h 5m. Apps: A 1h 2m; B 20m." = filled automatically from my phone usage for that date and time window.',
  '- Inside a Brain dump task, "[due 25 Dec]" = that task\'s deadline date (only present if the task has a deadline). "[date ...]" = the date the task is planned for, "[priority ...]" and "[category ...]" = its priority and category. Subtasks are listed with ✓ (done) or ✗ (pending). "{subtasks 2/4 50%}" = that task\'s own subtasks: how many of its subtasks are done out of total, and the percentage. Both are optional — a task without a deadline/subtasks simply has neither.',
  '- Questions or follow-ups that I did not answer, or that were hidden (weekday filter or condition not met), are not saved. A missing item means "not asked / not answered", not zero.',
  '',
  'Example answer line:',
  '[Note: Warmup count nahi hota] | Exercise?: Yes -> (Kya? [if Exercise? = Yes]: Run -> (Km [if Kya? = Run]: 6 km -> (Pace [if Km >= 5]: fast))) | Mood: 7 (out of 10)',
  'Reading: a note about warmup; I did exercise today; the type was Run (asked because Exercise = Yes); distance 6 km (asked because type = Run); pace was fast (asked because km >= 5); mood 7 on a scale of 10.'
].join('\n');
function cqCopyFormat() {
  const done = () => showToast('✅ Format copied! Ab AI me paste kar do');
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = CQ_FORMAT_GUIDE;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    if (ok) done(); else showToast('⚠️ Copy nahi hua. "Kya copy hoga" kholkar text select karke copy karo');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(CQ_FORMAT_GUIDE).then(done, fallback);
  } else fallback();
}
(function () {
  const fill = () => {
    const el = document.getElementById('cq-format-preview'); if (el) el.textContent = CQ_FORMAT_GUIDE;
    const pe = document.getElementById('cq-ai-prompt-preview'); if (pe && typeof CQ_AI_PROMPT !== 'undefined') pe.textContent = CQ_AI_PROMPT;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
})();


