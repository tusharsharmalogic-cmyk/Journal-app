// =====================================
//  STATE & STORAGE
// =====================================
let state = {
  entries: [],
  settings: {
    dark: false,
    showAnalogClock: true,
    customQuestions: [],
    categoryQuestions: {},
    categorySchedule: {},   // { "Work": { days:[1,2,3], defaultDays:[1] } } — days khali = roz; defaultDays = in dino default category
    categories: ['Personal','Work','Travel','Health','Goals','Gratitude','Dreams','Ideas'],
    moods: ['😄 Happy','😌 Calm','😔 Sad','😤 Angry','😰 Anxious','🥱 Tired','😍 Excited','🤔 Thoughtful','😶 Neutral','🥰 Grateful'],
    fontSize: '0.9rem',
    eras: [],
    autoSync: true,       // Drive auto sync toggle — settings mein persist hota hai
    driveUploaded: {}     // { entryId: true } — Drive pe uploaded entries track karna
  }
};

let currentPage = 'new-entry';
let currentDetailId = null;
let editTags = [];
let newEntryTags = [];
let timerInterval = null;
let timerSeconds = 0;
let timerStarted = false;
let pendingSaveEntry = null;

