// =====================================
//  AI se questions: prompt copy + JSON import
// =====================================
const CQ_AI_PROMPT = [
  'You are helping me design custom questions for my journaling app. Reply with ONE valid JSON code block (an array of questions). My app imports it directly, so follow the format below EXACTLY.',
  '',
  'MY REQUEST:',
  '<<< Write here what questions you want (e.g. "Study tracker for my exam: subject-wise hours, mock test log, mistakes, sleep") >>>',
  '(If my request is unclear, first ask me up to 3 short questions, then give the JSON.)',
  '',
  'STRUCTURE',
  '- The JSON is an array. Each item is a question: {"text": "...", "subs": [ ... ]}. A question can also be a single question: {"text": "...", "type": "number"} (only when it has no "subs").',
  '- "subs" = sub-questions (several answers inside one question). If "subs" has at least one real sub-question, the question\'s own "type" is ignored; if "subs" holds only notes, the question keeps its own "type" and settings.',
  '- Each sub-question: {"label": "...", "type": "...", "children": [ ... ]}.',
  '- "days" (optional, on a question, sub-question, child or note) = show only on these weekdays, names from: Sun Mon Tue Wed Thu Fri Sat. Leave it out for every day. Add it only if I asked for it.',
  '',
  'ANSWER TYPES ("type")',
  '- "text": free text.',
  '- "number": optional "unit", "min", "max", "step".',
  '- "slider": optional "min", "max", "step", "unit" (defaults 0, 10, 1). Add "showMax": true ONLY for rating scales (like mood 1 to 10) where the maximum matters; leave it out for counts like reps or hours.',
  '- "choice": pick ONE. Needs "options": ["A","B"] (at least 2).',
  '- "multi": pick several. Needs "options" (at least 2).',
  '- "yesno": Yes / No buttons.',
  '- "group": several fields inside one answer: "fields": [{"label":"Subject","type":"choice","options":["A","B"]},{"label":"Hours","type":"number"}] (at least 2 fields; a field can be any type, even another group). Add "repeat": true so I can add the same set of fields again and again (rows), good for logs.',
  '- "screentime": saves my per-app phone screen time for a time window. Optional "stDay" = "today" (default) | "yesterday", "stFrom" = start hour 0-23.5 (default 0), "stTo" = end hour 0.5-24 (default 24); half hours are written as .5 (13.5 = 1:30 PM). Example for 12 AM to 12 PM: "stFrom": 0, "stTo": 12.',
  '- "bdprogress": at save time it writes a live snapshot of the tasks in my Brain Dump (Thought Capture): how many are complete (like 3/5) plus the names of done and pending tasks. Optional "bdCat" = Brain Dump category name (leave out = all categories) and "bdScope" = "today" (tasks dated for today, default) | "today_nodate" (today + tasks without a date) | "all" (all pending). Optional "bdFrom" (0-23.5) and "bdTo" (0.5-24), hours with half hours as .5: only tasks completed today inside this window count as done. The saved answer looks like: "Brain dump [Category] 3/5 complete. Done: A [due 25 Dec] {subtasks 2/4 50%}; B. Pending: C [due 22 Dec] {subtasks 1/3 33%}; D." Here "[due ...]" is that task\'s deadline (if set) and "{subtasks X/Y Z%}" is that task\'s own subtask progress (if the task has subtasks). Use it for a night review question.',
  '- If existing questions use "bdScope": "custom" with a "bdFilter" object, or type "bdtasks", copy them exactly as they are. Do not create new ones.',
  '',
  'FOLLOW-UPS ("children") - conditional sub-questions, unlimited depth',
  'A child is shown only when its parent\'s answer matches "cond". A child can have its own "children", and so on.',
  '{"label":"Which one?","type":"choice","options":["A","B"],"cond":{"op":"eq","value":"Yes"},"children":[]}',
  '"cond" depends on the PARENT\'s type:',
  '- parent yesno: {"op":"eq","value":"Yes"} or {"op":"eq","value":"No"}',
  '- parent choice: {"op":"eq","value":"<exact text of one of the parent\'s options>"}',
  '- parent multi: {"op":"has","value":"<exact text of one of the parent\'s options>"}',
  '- parent number or slider: {"op":"gte","value":5}. Allowed ops: eq, gt, gte, lt, lte. The value is a number.',
  '- parent text or group: {"op":"filled"} (shown once the parent has any answer)',
  '',
  'NOTES (read-only text shown to me while writing and saved with the entry, so the AI that analyses my journal gets context)',
  '{"type":"note","text":"..."} can be placed inside "subs" or inside any "children". A note has no "cond" and no "children".',
  '',
  'RULES',
  '- Valid JSON only: double quotes, no comments, no trailing commas.',
  '- Every sub-question, child and field needs a "label". Every note needs "text". Every question needs "text".',
  '- Keep labels short (they show on a phone screen). Write labels in the language of my request.',
  '- Use "group" with "repeat": true for logs (study sessions, exercises, mock tests). Use yesno or choice parents with children for "if yes, ask more".',
  '- Do not invent fields that are not described here.',
  '- After the JSON block, add 1 or 2 lines (in my language) saying what you made.',
  '',
  'EXAMPLE',
  '```json',
  '[',
  '  {',
  '    "text": "Study session",',
  '    "days": ["Mon","Tue","Wed","Thu","Fri","Sat"],',
  '    "subs": [',
  '      {"type": "note", "text": "Exam on 15 March. Weak subjects: Polity, Maths."},',
  '      {"label": "Studied today?", "type": "yesno", "children": [',
  '        {"label": "Sessions", "type": "group", "repeat": true, "cond": {"op": "eq", "value": "Yes"},',
  '         "fields": [',
  '           {"label": "Subject", "type": "choice", "options": ["Maths","Polity","History"]},',
  '           {"label": "Hours", "type": "number", "unit": "hrs"},',
  '           {"label": "Focus", "type": "slider", "min": 1, "max": 10, "showMax": true}',
  '         ]},',
  '        {"label": "Why not?", "type": "multi", "options": ["Tired","Phone","Outing"], "cond": {"op": "eq", "value": "No"}}',
  '      ]},',
  '      {"label": "Mood", "type": "slider", "min": 1, "max": 10, "showMax": true, "children": [',
  '        {"label": "What pulled it down?", "type": "text", "cond": {"op": "lte", "value": 4}}',
  '      ]}',
  '    ]',
  '  }',
  ']',
  '```'
].join('\n');

function cqCopyToClipboard(text, okMsg) {
  const done = () => showToast(okMsg);
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    if (ok) done(); else showToast('⚠️ Copy nahi hua. "Kya copy hoga" kholkar text select karke copy karo');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
  else fallback();
}
// Saved question -> import-format JSON (days numbers -> names, taaki AI ke format se match kare)
function cqExportQ(q) {
  const o = JSON.parse(JSON.stringify(qObj(q)));
  if (!o.type) o.type = 'text';
  const fix = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n.days)) n.days = n.days.map(d => DAY_NAMES[d]).filter(Boolean);
    ['children', 'subs', 'fields'].forEach(k => { if (Array.isArray(n[k])) n[k].forEach(fix); });
  };
  fix(o);
  return o;
}
function cqCopyEditPrompt() {
  if (!activeCQCat) { showToast('⚠️ Pehle category chuno'); return; }
  const qs = (state.settings.categoryQuestions && state.settings.categoryQuestions[activeCQCat]) || [];
  if (!qs.length) { showToast('⚠️ "' + activeCQCat + '" me abhi koi question nahi hai'); return; }
  const json = JSON.stringify(qs.map(cqExportQ), null, 2);
  const fmt = CQ_AI_PROMPT.slice(CQ_AI_PROMPT.indexOf('STRUCTURE'));
  const text = [
    'You are helping me EDIT the custom questions of my journaling app (category "' + activeCQCat + '"). Below are my CURRENT questions as JSON, then the format rules. Reply with ONE valid JSON code block that my app imports directly.',
    '',
    'WHAT I WANT CHANGED:',
    '<<< Write here what to change (e.g. "add a Revision hours field to the study log", "make Mood a 1-5 slider", "remove the sleep question") >>>',
    '(If my request is unclear, first ask me up to 3 short questions.)',
    '',
    'EDITING RULES',
    '- Return the COMPLETE updated array: every question, including the ones I did not ask to change, copied exactly as they are. My app will REPLACE all questions of this category with your array.',
    '- Keep every question "text" and every sub-question/child/field "label" EXACTLY the same unless I ask to rename it (my old journal entries are matched by that text).',
    '- Change only what I asked for. Do not delete anything unless I asked.',
    '- If I add a child under a parent, its "cond" must follow the parent\'s type (see the rules below).',
    '- After the JSON block, add 1 or 2 lines (in my language) saying what you changed.',
    '',
    'CURRENT QUESTIONS:',
    '```json',
    json,
    '```',
    '',
    'FORMAT RULES',
    fmt
  ].join('\n');
  cqCopyToClipboard(text, '✅ "' + activeCQCat + '" ke ' + qs.length + ' question(s) + edit prompt copied! AI me paste karo');
}
// Selected category ke saare questions ko import-format JSON file me export karo (Flask se /sdcard/Download me save)
async function cqExportCategoryJSON() {
  if (!activeCQCat) { showToast('⚠️ Pehle category chuno'); return; }
  const qs = (state.settings.categoryQuestions && state.settings.categoryQuestions[activeCQCat]) || [];
  if (!qs.length) { showToast('⚠️ "' + activeCQCat + '" me abhi koi question nahi hai'); return; }
  const text = JSON.stringify(qs.map(cqExportQ), null, 2);
  const slug = String(activeCQCat).replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'category';
  const filename = 'questions_' + slug + '_' + new Date().toISOString().slice(0,10) + '.json';
  const btn = document.getElementById('cq-export-json-btn');
  if (btn) btn.disabled = true;
  try {
    const r = await fetch(`${FLASK_API}/export_questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, content: text })
    });
    const d = await r.json();
    if (d.status !== 'ok') throw new Error(d.error || 'unknown');
    showToast('✅ ' + qs.length + ' question(s) saved: ' + (d.path || filename));
    cqImportSetStatus('✅ File saved:\n' + (d.path || filename), true);
  } catch (e) {
    // Backend se save nahi hua -> JSON clipboard me de do, jhooti success mat dikhao
    cqCopyToClipboard(text, '⚠️ File save nahi hui (' + (e.message || e) + '). JSON clipboard me copy ho gaya, kahin paste karke save karo');
    cqImportSetStatus('⚠️ File save nahi hui: ' + (e.message || e) + '\nJSON clipboard me copy kar diya.', false);
  }
  if (btn) btn.disabled = false;
}
function cqCopyAIPrompt() { cqCopyToClipboard(CQ_AI_PROMPT, '✅ Prompt copied! AI me paste karke apni request likho'); }

function cqImportSetStatus(msg, ok) {
  const el = document.getElementById('cq-import-status');
  if (!el) return;
  el.textContent = msg || '';
  el.style.color = ok === true ? 'var(--accent)' : ok === false ? '#e0675a' : 'var(--text2)';
}
// ---- Badi JSON file se import (textarea me paste kiye bina) ----
let cqImportFileRaw = '', cqImportFileName = '';
function cqImportClearFile() {
  cqImportFileRaw = ''; cqImportFileName = '';
  const inp = document.getElementById('cq-import-file'); if (inp) inp.value = '';
  const info = document.getElementById('cq-import-file-info');
  if (info) { info.style.display = 'none'; info.textContent = ''; }
}
function cqImportPickFile(ev) {
  const f = ev.target.files && ev.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    cqImportFileRaw = String(reader.result || '');
    cqImportFileName = f.name;
    const info = document.getElementById('cq-import-file-info');
    if (info) {
      info.style.display = 'block';
      info.textContent = '📄 ' + f.name + ' (' + (f.size / 1024).toFixed(1) + ' KB) ready — ab "Add" ya "Replace" dabao  ';
      const x = document.createElement('a');
      x.textContent = '✕ hatao'; x.href = '#'; x.style.color = '#e0675a';
      x.onclick = (e) => { e.preventDefault(); cqImportClearFile(); };
      info.appendChild(x);
    }
    cqImportSetStatus('');
  };
  reader.onerror = () => cqImportSetStatus('❌ File padh nahi paya.', false);
  reader.readAsText(f);
}
function cqImportRefreshLabel() {
  const b = document.getElementById('cq-import-btn');
  if (b) b.textContent = activeCQCat ? '➕ Add to "' + activeCQCat + '"' : '➕ Add to selected category';
  const rb = document.getElementById('cq-replace-btn');
  if (rb) rb.textContent = activeCQCat ? '🔁 Replace all in "' + activeCQCat + '"' : '🔁 Replace all in category';
}

// ---- AI JSON ko app ke format me normalise karna (AI thodi galti kare to bhi chale) ----
const CQ_KNOWN_TYPES = ['text', 'number', 'slider', 'choice', 'multi', 'yesno', 'group', 'note', 'bdtasks', 'bdprogress', 'screentime'];
const CQ_TYPE_ALIAS = {
  'screen time': 'screentime', screen_time: 'screentime',
  string: 'text', textarea: 'text', paragraph: 'text', 'long text': 'text', 'short text': 'text', input: 'text',
  numeric: 'number', integer: 'number', int: 'number', float: 'number', count: 'number',
  range: 'slider', scale: 'slider', rating: 'slider',
  select: 'choice', single: 'choice', radio: 'choice', 'single choice': 'choice', dropdown: 'choice', 'single-select': 'choice', 'pick one': 'choice',
  multiselect: 'multi', 'multi-select': 'multi', 'multi select': 'multi', multiple: 'multi', checkbox: 'multi', checkboxes: 'multi', 'multiple choice': 'multi',
  'yes/no': 'yesno', yes_no: 'yesno', 'yes-no': 'yesno', 'yes no': 'yesno', boolean: 'yesno', bool: 'yesno', toggle: 'yesno',
  combo: 'group', composite: 'group', fieldset: 'group',
  info: 'note', comment: 'note',
  'brain dump progress': 'bdprogress', braindump_progress: 'bdprogress', bd_progress: 'bdprogress', 'task progress': 'bdprogress', progress: 'bdprogress'
};
const CQ_OP_ALIAS = {
  '=': 'eq', '==': 'eq', '===': 'eq', equals: 'eq', equal: 'eq', is: 'eq',
  '>': 'gt', '>=': 'gte', '≥': 'gte', '<': 'lt', '<=': 'lte', '≤': 'lte',
  answered: 'filled', not_empty: 'filled', notempty: 'filled', filled: 'filled', exists: 'filled',
  includes: 'has', contains: 'has', has: 'has', in: 'has'
};
const CQ_DAY_ALIAS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
function cqImpDays(d) {
  if (d == null) return undefined;
  if (typeof d === 'string') {
    const s = d.trim().toLowerCase();
    if (s === 'weekdays') d = ['mon', 'tue', 'wed', 'thu', 'fri'];
    else if (s === 'weekends' || s === 'weekend') d = ['sat', 'sun'];
    else if (s === 'daily' || s === 'everyday' || s === 'all') return undefined;
    else d = s.split(/[\s,;/]+/);
  }
  if (!Array.isArray(d)) return undefined;
  const out = [];
  d.forEach(x => {
    let n = null;
    if (typeof x === 'number') n = x === 7 ? 0 : x;
    else {
      const k = String(x).trim().toLowerCase().slice(0, 3);
      if (k in CQ_DAY_ALIAS) n = CQ_DAY_ALIAS[k];
      else if (/^[0-7]$/.test(String(x).trim())) n = Number(x) === 7 ? 0 : Number(x);
    }
    if (n !== null && n >= 0 && n <= 6 && !out.includes(n)) out.push(n);
  });
  return out.length ? out : undefined;
}
function cqImpOptions(o) {
  if (typeof o === 'string') o = o.split(/\n|,|;|\|/);
  if (!Array.isArray(o)) return [];
  return o.map(x => (x && typeof x === 'object') ? (x.label || x.text || x.value || '') : x).map(x => String(x).trim()).filter(Boolean);
}
function cqImpPick() { for (const v of arguments) { if (v != null && String(v).trim() !== '') return String(v).trim(); } return ''; }
function cqImpCond(c, p) {
  c = (c && typeof c === 'object') ? c : {};
  const pt = p.type || 'text';
  const opts = p.options || [];
  let op = String(c.op == null ? '' : c.op).trim().toLowerCase();
  op = CQ_OP_ALIAS[op] || op;
  let v = c.value !== undefined ? c.value : (c.equals !== undefined ? c.equals : c.val);
  const matchOpt = (x) => {
    if (x === undefined || x === null || String(x).trim() === '') return opts[0] || '';
    const hit = opts.find(o => o.toLowerCase() === String(x).trim().toLowerCase());
    return hit !== undefined ? hit : String(x).trim();
  };
  if (pt === 'yesno') {
    op = 'eq';
    if (v === true || /^(y|yes|true|haan|ha|1)$/i.test(String(v).trim())) v = 'Yes';
    else if (v === false || /^(n|no|false|nahi|nhi|0)$/i.test(String(v).trim())) v = 'No';
    else if (v === undefined || v === null || v === '') v = 'Yes';
  } else if (pt === 'choice') { op = 'eq'; v = matchOpt(v); }
  else if (pt === 'multi') { op = 'has'; v = matchOpt(v); }
  else if (pt === 'number' || pt === 'slider') {
    if (!['eq', 'gt', 'gte', 'lt', 'lte'].includes(op)) op = 'gte';
    if (v !== undefined && v !== null && v !== '' && !isNaN(Number(v))) v = Number(v);
  } else { op = 'filled'; v = ''; }
  return { op: op, value: v === undefined ? '' : v };
}
// kind: 'question' | 'sub' | 'child' | 'field'
function cqImpNorm(s, kind, parent) {
  if (s == null || typeof s !== 'object') s = (kind === 'question') ? { text: String(s == null ? '' : s) } : { label: String(s == null ? '' : s) };
  let type = String(s.type == null ? 'text' : s.type).trim().toLowerCase();
  type = CQ_TYPE_ALIAS[type] || type;
  if (!CQ_KNOWN_TYPES.includes(type)) type = 'text';
  const days = cqImpDays(s.days !== undefined ? s.days : (s.weekdays !== undefined ? s.weekdays : s.day));
  if (type === 'note' && (kind === 'question' || kind === 'field')) type = 'text';
  if (type === 'note') {
    const n = { type: 'note', text: cqImpPick(s.text, s.note, s.label, s.content, s.message) };
    if (days) n.days = days;
    return n;
  }
  const out = { type: type };
  if (kind === 'question') out.text = cqImpPick(s.text, s.question, s.label, s.title, s.name);
  else out.label = cqImpPick(s.label, s.text, s.question, s.title, s.name);
  const opts = cqImpOptions(s.options !== undefined ? s.options : (s.choices !== undefined ? s.choices : s.values));
  if (opts.length) out.options = opts;
  ['unit', 'min', 'max', 'step'].forEach(k => { if (s[k] !== undefined && s[k] !== null && s[k] !== '') out[k] = s[k]; });
  if (s.showMax || s.show_max) out.showMax = true;
  if (type === 'bdtasks' || type === 'bdprogress') {
    out.bdCat = bdResolveCatId(s.bdCat !== undefined ? s.bdCat : (s.bdCategory !== undefined ? s.bdCategory : (s.braindumpCategory !== undefined ? s.braindumpCategory : s.category)));
    out.bdScope = bdNormScope(s.bdScope !== undefined ? s.bdScope : s.scope);
    if (s.bdFilter) out.bdFilter = bdQFilter(s.bdFilter);
    if (type === 'bdprogress' && (s.bdWin || s.bdFrom !== undefined || s.bdTo !== undefined)) Object.assign(out, bdWinSpec(s));
  }
  if (type === 'screentime') Object.assign(out, stQSpec(s));
  if (s.repeat || s.repeatable) out.repeat = true;
  if (days) out.days = days;
  if (type === 'group') {
    const fl = Array.isArray(s.fields) ? s.fields : [];
    out.fields = fl.map(f => cqImpNorm(f, 'field', out));
  }
  if (kind === 'question') {
    const sr = s.subs !== undefined ? s.subs : (s.sub_questions !== undefined ? s.sub_questions : (s.subQuestions !== undefined ? s.subQuestions : s.questions));
    if (Array.isArray(sr) && sr.length) out.subs = sr.map(c => cqImpNorm(c, 'sub', out));
  } else if (kind === 'sub' || kind === 'child') {
    const cr = s.children !== undefined ? s.children : (s.followups !== undefined ? s.followups : (s.follow_ups !== undefined ? s.follow_ups : (s.followUps !== undefined ? s.followUps : s.subs)));
    if (Array.isArray(cr) && cr.length) out.children = cr.map(c => cqImpNorm(c, 'child', out));
    if (kind === 'child') out.cond = cqImpCond(s.cond !== undefined ? s.cond : (s.condition !== undefined ? s.condition : (s.when !== undefined ? s.when : s.show_if)), parent);
  }
  return out;
}
function cqImpFixChildCond(spec, parent) {
  // note ke alawa saare children par parent ke hisaab se cond (children me notes ko cond nahi chahiye)
  return spec;
}
function cqImpParse(raw) {
  let t = String(raw).trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const tryParse = (x) => JSON.parse(x);
  try { return tryParse(t); } catch (e1) {}
  const cut = (x) => {
    const a = x.search(/[\[{]/);
    if (a < 0) throw new Error('JSON nahi mila');
    const close = x[a] === '[' ? ']' : '}';
    const b = x.lastIndexOf(close);
    if (b <= a) throw new Error('JSON adhura hai');
    return x.slice(a, b + 1);
  };
  const body = cut(t);
  try { return tryParse(body); } catch (e2) {}
  // retry: smart quotes + trailing commas
  const fixed = body.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/,(\s*[}\]])/g, '$1');
  return tryParse(fixed);
}

function cqImportFromAI(mode) {
  mode = mode === 'replace' ? 'replace' : 'add';
  const ta = document.getElementById('cq-import-text');
  if (!ta) return;
  if (!activeCQCat) { cqImportSetStatus('Pehle ek category banao / chuno.', false); showToast('⚠️ Pehle category chuno'); return; }
  const raw = (cqImportFileRaw || ta.value).trim();
  if (!raw) { cqImportSetStatus('Pehle AI ka JSON paste karo ya file choose karo.', false); return; }
  let data;
  try { data = cqImpParse(raw); }
  catch (e) { cqImportSetStatus('❌ JSON samajh nahi aaya (' + e.message + ').\nAI se kaho: "Sirf valid JSON code block do, double quotes ke saath, bina comments ke".', false); return; }
  let list = Array.isArray(data) ? data : (data && Array.isArray(data.questions) ? data.questions : (data && typeof data === 'object' ? [data] : []));
  if (!list.length) { cqImportSetStatus('❌ Koi question nahi mila.', false); return; }

  const good = [], errors = [];
  list.forEach((rq, i) => {
    try {
      const spec = cqImpNorm(rq, 'question');
      const r = cqBuildFinal(cqToBuilder(spec));
      if (r.err) errors.push('Question ' + (i + 1) + (spec.text ? ' ("' + spec.text.slice(0, 40) + '")' : '') + ': ' + r.err);
      else good.push(r.q);
    } catch (e) {
      errors.push('Question ' + (i + 1) + ': ' + e.message);
    }
  });
  if (errors.length) {
    cqImportSetStatus('❌ Kuch add nahi hua. Ye theek karwao:\n• ' + errors.join('\n• '), false);
    return;
  }
  if (!state.settings.categoryQuestions) state.settings.categoryQuestions = {};
  if (!state.settings.categoryQuestions[activeCQCat]) state.settings.categoryQuestions[activeCQCat] = [];
  if (mode === 'replace') {
    const oldN = state.settings.categoryQuestions[activeCQCat].length;
    const seenR = new Set(), uniq = [];
    good.forEach(q => { const t = qText(q); if (!seenR.has(t)) { seenR.add(t); uniq.push(q); } });
    if (!confirm('"' + activeCQCat + '" ke ' + oldN + ' purane question(s) hatake ' + uniq.length + ' naye question(s) lag jayenge.\n\nPurani entries me save hue jawab nahi badlenge. Continue?')) {
      cqImportSetStatus('Replace cancel kiya. Kuch nahi badla.', null);
      return;
    }
    state.settings.categoryQuestions[activeCQCat] = uniq;
    cqBuilder = null; cqBuilderPreviewMode = false;
    saveState(); renderSettingsCQCats(); cqRefreshForm(); ta.value = ''; cqImportClearFile();
    cqImportSetStatus('✅ "' + activeCQCat + '" ke questions replace ho gaye (' + oldN + ' → ' + uniq.length + '):\n' + uniq.map(q => '• ' + qText(q) + (cqMetaLine(q) ? '  (' + cqMetaLine(q) + ')' : '')).join('\n'), true);
    showToast('✅ ' + uniq.length + ' question(s) replaced');
    return;
  }
  const qs = state.settings.categoryQuestions[activeCQCat];
  const seen = new Set(qs.map(q => qText(q)));
  const added = [], skipped = [];
  good.forEach(q => {
    const t = qText(q);
    if (seen.has(t)) { skipped.push(t); return; }
    seen.add(t); qs.push(q); added.push(q);
  });
  if (added.length) { saveState(); renderSettingsCQCats(); cqRefreshForm(); ta.value = ''; cqImportClearFile(); }
  let msg = added.length ? '✅ ' + added.length + ' question' + (added.length > 1 ? 's' : '') + ' "' + activeCQCat + '" me add hue:\n' + added.map(q => '• ' + qText(q) + (cqMetaLine(q) ? '  (' + cqMetaLine(q) + ')' : '')).join('\n') : '';
  if (skipped.length) msg += (msg ? '\n\n' : '') + '⏭ Skip (is category me pehle se hain): ' + skipped.join(', ');
  cqImportSetStatus(msg, added.length ? true : false);
  if (added.length) showToast('✅ ' + added.length + ' question(s) added!');
}

function cqRefreshForm() {
  if (document.getElementById('entry-category')?.value === activeCQCat) renderCustomQuestionsForm();
}

function cqEdit(i) {
  const qs = state.settings.categoryQuestions?.[activeCQCat];
  if (!qs || qs[i] === undefined) return;
  cqBuilder = { editIdx: i, q: cqToBuilder(qs[i]) };
  cqBuilderPreviewMode = false;
  renderSettingsCQCats();
  setTimeout(() => document.getElementById('qb-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
}

function cqDuplicate(i) {
  const qs = state.settings.categoryQuestions?.[activeCQCat];
  if (!qs || qs[i] === undefined) return;
  const copy = JSON.parse(JSON.stringify(qObj(qs[i])));
  copy.text = copy.text + ' (copy)';
  qs.splice(i + 1, 0, (typeof qs[i] === 'string') ? copy.text : copy);
  saveState();
  cqRefreshForm();
  cqEdit(i + 1);       // open it straight away so you can rename it
}

function cqApplySubsToAll(i) {
  const qs = state.settings.categoryQuestions?.[activeCQCat];
  if (!qs || qs[i] === undefined) return;
  const src = qObj(qs[i]);
  if (!src.subs || !src.subs.length) return;
  if (!confirm('Copy these sub-questions to ALL other questions in "' + activeCQCat + '"?\nTheir own answer types will be replaced.')) return;
  qs.forEach((q, j) => {
    if (j === i) return;
    const o = JSON.parse(JSON.stringify(qObj(q)));
    o.type = 'text';
    o.subs = JSON.parse(JSON.stringify(src.subs));
    qs[j] = o;
  });
  saveState(); renderSettingsCQCats(); cqRefreshForm();
  showToast('✅ Sub-questions copied to all questions');
}

function cqBuilderSave() {
  if (!cqBuilder || !activeCQCat) return;
  const r = cqBuildFinal(cqBuilder.q);
  if (r.err) { showToast('⚠️ ' + r.err); return; }
  if (!state.settings.categoryQuestions) state.settings.categoryQuestions = {};
  if (!state.settings.categoryQuestions[activeCQCat]) state.settings.categoryQuestions[activeCQCat] = [];
  const qs = state.settings.categoryQuestions[activeCQCat];
  const newText = qText(r.q);
  const oldText = (cqBuilder.editIdx !== null && qs[cqBuilder.editIdx]) ? qText(qs[cqBuilder.editIdx]) : null;
  if (qs.some((q, j) => j !== cqBuilder.editIdx && qText(q) === newText)) {
    showToast('⚠️ Another question in this category has the exact same text. Change it a little.');
    return;
  }
  if (cqBuilder.editIdx !== null && cqBuilder.editIdx < qs.length) {
    qs[cqBuilder.editIdx] = r.q;
    _cqScrollToIdx = cqBuilder.editIdx;   // save ke baad usi card pe wapas
    showToast('✅ Question updated!');
  } else {
    qs.push(r.q);
    _cqScrollToIdx = qs.length - 1;       // naye question pe scroll
    showToast('✅ Question added to "' + activeCQCat + '"!');
  }
  // Question ka text badla to uska reminder saath le jao
  const rem = state.settings.reminders || {};
  const oldKey = _remKey(activeCQCat, oldText);
  if (oldText !== null && oldText !== newText && rem[oldKey]) {
    rem[_remKey(activeCQCat, newText)] = rem[oldKey];
    delete rem[oldKey];
  }
  cqBuilder = null;
  cqBuilderPreviewMode = false;
  saveState(); renderSettingsCQCats(); cqRefreshForm(); renderNotifSettings();
}

function cqBuilderCancel() { cqBuilder = null; cqBuilderPreviewMode = false; renderSettingsCQCats(); }

function cqPreview() {
  const el = cqPreviewEl;
  if (!el || !cqBuilder) return;
  el.innerHTML = '';
  const r = cqBuildFinal(cqBuilder.q);
  if (r.err) { el.innerHTML = '<span class="qb-hint">' + _qfEsc(r.err) + '</span>'; return; }
  const qo = qObj(r.q);
  const h = document.createElement('div');
  h.className = 'q-text';
  h.style.marginBottom = '10px';
  h.textContent = qo.text;
  el.appendChild(h);
  el.appendChild(buildQuestionWidget(qo, 'pv', function () {}, { noDayFilter: true }).el);
}

// type dropdown + the settings that belong to that type
function cqNewBField(type) { return { label: '', type: type || 'text', unit: '', min: '', max: '', step: '', optionsText: '', repeat: false, fields: [] }; }
function cqTypeRow(spec, labelTxt) {
  const wrap = document.createElement('div');
  const lab = document.createElement('label');
  lab.className = 'qb-lab';
  lab.textContent = labelTxt;
  const sel = document.createElement('select');
  CQ_TYPES.forEach(t => {
    const o = document.createElement('option');
    o.value = t.v; o.textContent = t.label;
    sel.appendChild(o);
  });
  sel.value = spec.type || 'text';
  sel.addEventListener('change', () => {
    spec.type = sel.value;
    if (spec.type === 'group' && (!Array.isArray(spec.fields) || !spec.fields.length)) {
      spec.fields = [cqNewBField('choice'), cqNewBField('slider')];
    }
    if (Array.isArray(spec.children)) spec.children.forEach(c => { if (c.type !== 'note') c.cond = cqDefaultCond(spec); });
    renderSettingsCQCats();
  });
  wrap.appendChild(lab);
  wrap.appendChild(sel);
  wrap.appendChild(cqCfgEl(spec));
  return wrap;
}

function cqCfgEl(spec) {
  const wrap = document.createElement('div');
  wrap.className = 'qb-cfg';
  const t = spec.type;
  const field = (key, label, ph) => {
    const d = document.createElement('div');
    d.innerHTML = '<label class="qb-lab2">' + label + '</label>';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = ph || '';
    inp.value = spec[key] || '';
    inp.addEventListener('input', () => { spec[key] = inp.value; cqPreview(); });
    d.appendChild(inp);
    return d;
  };
  if (t === 'number' || t === 'slider') {
    const grid = document.createElement('div');
    grid.className = 'qb-grid';
    grid.appendChild(field('min', 'Min', t === 'slider' ? '0' : 'optional'));
    grid.appendChild(field('max', 'Max', t === 'slider' ? '10' : 'optional'));
    grid.appendChild(field('step', t === 'slider' ? 'Step' : '+/− step', '1'));
    grid.appendChild(field('unit', 'Unit', 'hrs, %, Qs…'));
    wrap.appendChild(grid);
    if (t === 'slider') {
      const ml = document.createElement('label');
      ml.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:8px;font-size:0.82rem;cursor:pointer;';
      const mc = document.createElement('input');
      mc.type = 'checkbox'; mc.checked = !!spec.showMax; mc.style.width = 'auto';
      mc.addEventListener('change', () => { spec.showMax = mc.checked; cqPreview(); });
      ml.appendChild(mc);
      ml.appendChild(document.createTextNode('Save "(out of max)" with the value'));
      wrap.appendChild(ml);
      const mh = document.createElement('span');
      mh.className = 'qb-hint';
      mh.textContent = 'OFF = sirf number jayega (reps jaisi cheez ke liye). ON = rating scale ke liye, jaise 7 (out of 10).';
      wrap.appendChild(mh);
    }
  } else if (t === 'choice' || t === 'multi') {
    const d = document.createElement('div');
    d.innerHTML = '<label class="qb-lab2">Options (one per line)</label>';
    const ta = document.createElement('textarea');
    ta.rows = 4;
    ta.style.cssText = 'min-height:unset;line-height:1.5;';
    ta.placeholder = 'Low\nMedium\nHigh';
    ta.value = spec.optionsText || '';
    ta.addEventListener('input', () => { spec.optionsText = ta.value; cqPreview(); });
    ta.addEventListener('change', () => {
      if (spec.children && spec.children.length) {
        const o = cqParentOptions(spec);
        spec.children.forEach(c => { if (c.type !== 'note' && (!c.cond || !o.includes(c.cond.value))) c.cond = cqDefaultCond(spec); });
        renderSettingsCQCats();
      }
    });
    d.appendChild(ta);
    wrap.appendChild(d);
  } else if (t === 'bdtasks' || t === 'bdprogress') {
    const hint = document.createElement('span');
    hint.className = 'qb-hint';
    hint.textContent = t === 'bdtasks'
      ? 'Brain Dump ki chuni category ke tasks yahan dikhte hain (read-only). Entry save hote waqt task ke naam answer me save hote hain. Subah ke slot ke liye.'
      : 'Brain Dump ki chuni category me kitne tasks complete hue (X / Y) aur kaun kaun se, ye entry save hote waqt apne aap answer me save hota hai. Raat ke slot ke liye.';
    wrap.appendChild(hint);
    const mkSel = (labelTxt, key, opts) => {
      const d = document.createElement('div');
      d.innerHTML = '<label class="qb-lab2">' + labelTxt + '</label>';
      const sel = document.createElement('select');
      sel.style.cssText = 'width:100%;box-sizing:border-box;';
      opts.forEach(([v, l]) => { const op = document.createElement('option'); op.value = v; op.textContent = l; sel.appendChild(op); });
      const cur = spec[key] || opts[0][0];
      if (!opts.some(o => o[0] === cur)) { const op = document.createElement('option'); op.value = cur; op.textContent = cur; sel.appendChild(op); }
      sel.value = cur;
      sel.addEventListener('change', () => { spec[key] = sel.value; cqPreview(); });
      d.appendChild(sel);
      return d;
    };
    if (!spec.bdScope) spec.bdScope = 'today';
    const catBox = mkSel('Brain Dump category', 'bdCat', [['', 'Saari categories']].concat(getBDCategories().map(c => [c.id, c.label])));
    const scopeBox = mkSel('Kaun se tasks', 'bdScope', BD_Q_SCOPES.map(c => [c.v, c.label]));
    const fBtn = document.createElement('button');
    fBtn.type = 'button';
    fBtn.className = 'btn btn-outline btn-sm';
    fBtn.style.marginTop = '8px';
    const sync = () => {
      const custom = spec.bdScope === 'custom';
      catBox.style.display = custom ? 'none' : '';
      fBtn.style.display = custom ? '' : 'none';
      if (custom) fBtn.textContent = '🔍 ' + bdSpecCatLabel(spec) + ' · ' + bdSpecScopeLabel(spec);
    };
    let winBox = null;
    const open = () => bdOpenQFilter(spec, () => { sync(); if (winBox) winBox.repaint(); cqPreview(); });
    fBtn.addEventListener('click', open);
    scopeBox.querySelector('select').addEventListener('change', () => { sync(); if (spec.bdScope === 'custom') open(); });
    wrap.appendChild(catBox);
    wrap.appendChild(scopeBox);
    wrap.appendChild(fBtn);
    if (t === 'bdprogress') {
      winBox = bdWinControls(spec, cqPreview);
      wrap.appendChild(winBox);
      [catBox, scopeBox].forEach(b => b.addEventListener('change', () => winBox.repaint()));
    }
    sync();
  } else if (t === 'screentime') {
    Object.assign(spec, stQSpec(spec));
    const hint = document.createElement('span');
    hint.className = 'qb-hint';
    hint.textContent = 'Chune hue time ka per-app screen time entry me save hota hai.';
    wrap.appendChild(hint);
    wrap.appendChild(stQControls(spec, cqPreview));
  } else if (t === 'yesno') {
    wrap.innerHTML = '<span class="qb-hint">Shows two buttons: Yes / No.</span>';
  } else if (t === 'group') {
    if (!Array.isArray(spec.fields)) spec.fields = [];
    const hint = document.createElement('span');
    hint.className = 'qb-hint';
    hint.textContent = 'Ek hi question me kai fields: jaise Exercise (choice) + Reps (slider) + Sets (number). Entry me sab ek saath save hota hai.';
    wrap.appendChild(hint);
    const rl = document.createElement('label');
    rl.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:8px;font-size:0.85rem;cursor:pointer;';
    const rc = document.createElement('input');
    rc.type = 'checkbox'; rc.checked = !!spec.repeat; rc.style.width = 'auto';
    rc.addEventListener('change', () => { spec.repeat = rc.checked; cqPreview(); });
    rl.appendChild(rc);
    rl.appendChild(document.createTextNode('Allow multiple rows (+ Add another)'));
    wrap.appendChild(rl);
    spec.fields.forEach((fl, k) => {
      const card = document.createElement('div');
      card.className = 'qb-gfield';
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;align-items:center;justify-content:space-between;margin-bottom:6px;';
      const tag = document.createElement('span');
      tag.style.cssText = 'font-size:0.72rem;font-weight:700;color:var(--accent);';
      tag.textContent = 'Field ' + (k + 1);
      row.appendChild(tag);
      const mv = (d) => { const j = k + d; [spec.fields[j], spec.fields[k]] = [spec.fields[k], spec.fields[j]]; renderSettingsCQCats(); };
      const bts = document.createElement('div');
      bts.style.cssText = 'display:flex;gap:4px;';
      bts.appendChild(cqMkBtn('▲', () => mv(-1), k === 0));
      bts.appendChild(cqMkBtn('▼', () => mv(1), k === spec.fields.length - 1));
      bts.appendChild(cqMkBtn('✕', () => { spec.fields.splice(k, 1); renderSettingsCQCats(); }));
      row.appendChild(bts);
      card.appendChild(row);
      const nm = document.createElement('input');
      nm.type = 'text'; nm.placeholder = 'Field name, e.g. Reps'; nm.value = fl.label || '';
      nm.style.cssText = 'width:100%;box-sizing:border-box;';
      nm.addEventListener('input', () => { fl.label = nm.value; cqPreview(); });
      card.appendChild(nm);
      const sel = document.createElement('select');
      sel.style.cssText = 'margin-top:6px;width:100%;box-sizing:border-box;';
      CQ_TYPES.forEach(x => {
        const o = document.createElement('option'); o.value = x.v; o.textContent = x.label; sel.appendChild(o);
      });
      sel.value = fl.type || 'text';
      sel.addEventListener('change', () => {
        fl.type = sel.value;
        if (fl.type === 'group' && (!Array.isArray(fl.fields) || !fl.fields.length)) fl.fields = [cqNewBField('choice'), cqNewBField('slider')];
        renderSettingsCQCats();
      });
      card.appendChild(sel);
      card.appendChild(cqCfgEl(fl));
      wrap.appendChild(card);
    });
    const add = document.createElement('button');
    add.type = 'button'; add.className = 'btn btn-ghost btn-sm'; add.style.marginTop = '8px';
    add.textContent = '+ Add field';
    add.addEventListener('click', () => { spec.fields.push(cqNewBField('text')); renderSettingsCQCats(); });
    wrap.appendChild(add);
  }
  return wrap;
}

// "Dikhao jab ..." condition row of a conditional sub-question
function cqCondRow(parent, child) {
  const wrap = document.createElement('div');
  wrap.className = 'qb-cond';
  const t = parent.type || 'text';
  const pname = (parent.label || 'upar wala sub-question').trim();
  const lead = document.createElement('span');
  lead.textContent = '↳ Dikhao jab "' + pname + '"';
  wrap.appendChild(lead);
  const c = child.cond;
  if (t === 'text') {
    const sp = document.createElement('span');
    sp.textContent = 'me kuch likha ho';
    wrap.appendChild(sp);
    c.op = 'filled';
  } else if (t === 'yesno' || t === 'choice' || t === 'multi') {
    const sp = document.createElement('span');
    sp.textContent = t === 'multi' ? 'me ye select ho:' : '=';
    wrap.appendChild(sp);
    const opts = cqParentOptions(parent);
    if (!opts.length) {
      const h = document.createElement('span');
      h.className = 'qb-hint';
      h.textContent = '(pehle upar options likho)';
      wrap.appendChild(h);
    } else {
      const sel = document.createElement('select');
      opts.forEach(o => { const op = document.createElement('option'); op.value = o; op.textContent = o; sel.appendChild(op); });
      if (!opts.includes(c.value)) c.value = opts[0];
      sel.value = c.value;
      sel.addEventListener('change', () => { c.value = sel.value; });
      wrap.appendChild(sel);
    }
  } else {   // number / slider
    const sel = document.createElement('select');
    [['eq', '='], ['gt', '>'], ['gte', '≥'], ['lt', '<'], ['lte', '≤']].forEach(([v, l]) => {
      const op = document.createElement('option'); op.value = v; op.textContent = l; sel.appendChild(op);
    });
    sel.value = c.op;
    sel.addEventListener('change', () => { c.op = sel.value; });
    const inp = document.createElement('input');
    inp.type = 'text'; inp.inputMode = 'decimal'; inp.placeholder = 'number';
    inp.style.maxWidth = '90px';
    inp.value = c.value === undefined ? '' : c.value;
    inp.addEventListener('input', () => { c.value = inp.value; });
    wrap.appendChild(sel);
    wrap.appendChild(inp);
  }
  return wrap;
}

