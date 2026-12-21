// =====================================
//  CUSTOM QUESTIONS
// =====================================
// per-question entry timers (separate from qTimers used in questions page)
// =====================================
//  QUESTION ANSWER TYPES
//  text / number / slider / choice / multi-select / yes-no, plus sub-questions
// =====================================
const CQ_TYPES = [
  { v: 'text',   label: 'Text' },
  { v: 'number', label: 'Number' },
  { v: 'slider', label: 'Slider' },
  { v: 'choice', label: 'Choice (pick one)' },
  { v: 'multi',  label: 'Multi-select (pick many)' },
  { v: 'yesno',  label: 'Yes / No' },
  { v: 'group',  label: 'Multiple fields (combo)' },
  { v: 'bdtasks',    label: '🧠 Brain dump tasks (fetch list)' },
  { v: 'bdprogress', label: '✅ Brain dump progress (done count + names)' }
];
let cqFields = {};   // index -> field widget of the question currently shown in the write form

function _qfEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// =====================================
//  DAY-WISE SCHEDULE (category + question)
//  days = [0..6] (0=Sun). Khali/missing = roz dikhao.
// =====================================
const DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function _todayDow() { return new Date().getDay(); }
function _daysLabel(days) {
  if (!days || !days.length || days.length === 7) return '';
  return [...days].sort((a, b) => a - b).map(d => DAY_NAMES[d]).join(', ');
}
function _catSched(cat) {
  const m = state.settings.categorySchedule || {};
  return m[cat] || { days: [], defaultDays: [] };
}
function catActiveOn(cat, dow) {
  const d = _catSched(cat).days;
  return !d || !d.length || d.includes(dow);
}
function qActiveOn(q, dow) {
  const d = (q && typeof q === 'object') ? q.days : null;
  return !d || !d.length || d.includes(dow);
}
// Aaj ke din ki default category ('' agar koi set nahi ya wo aaj chalu nahi)
function todayDefaultCategory() {
  const dow = _todayDow();
  const cats = state.settings.categories || [];
  return cats.find(c => (_catSched(c).defaultDays || []).includes(dow) && catActiveOn(c, dow)) || '';
}
// Entry form ke liye aaj ke questions (index inhi pe based hai: cqFields[i], cqTimers[i])
let _forcedQ = null;   // notification wala question, aaj ka din na ho tab bhi dikhao
function getEntryQuestions(cat) {
  const cqMap = state.settings.categoryQuestions || {};
  if (cat && cqMap[cat] && cqMap[cat].length > 0) {
    const dow = _todayDow();
    return cqMap[cat].filter(q => qActiveOn(q, dow) || (_forcedQ && _forcedQ.cat === cat && _forcedQ.q === qText(q)));
  }
  return state.settings.customQuestions || [];
}
// Settings ke day-chips ke liye: array me day toggle karo
function _toggleDay(arr, d) {
  const i = arr.indexOf(d);
  if (i >= 0) arr.splice(i, 1); else arr.push(d);
  arr.sort((a, b) => a - b);
}
function _ensureSched(cat) {
  if (!state.settings.categorySchedule) state.settings.categorySchedule = {};
  if (!state.settings.categorySchedule[cat]) state.settings.categorySchedule[cat] = { days: [], defaultDays: [] };
  const s = state.settings.categorySchedule[cat];
  if (!s.days) s.days = [];
  if (!s.defaultDays) s.defaultDays = [];
  return s;
}
// Entry form me aaj ki default category lagao (draft/questions ke saath)
async function applyDefaultCategory() {
  const sel = document.getElementById('entry-category');
  if (!sel) return;
  populateCategorySelect('entry-category');
  const def = todayDefaultCategory();
  sel.value = def;
  _prevCat = def;
  renderCustomQuestionsForm();
  if (def) {
    const d = await _fetchDraft(def);
    if (d && !(d.savedAt && Date.now() - d.savedAt > 7 * 24 * 3600 * 1000)) _applyDraftToUI(d);
  }
}

