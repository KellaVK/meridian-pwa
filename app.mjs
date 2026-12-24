import { Stopwatch, formatPair, formatTime, parseTargets } from './stopwatch.mjs';
import { initializeClockFeatures } from './clock-ui.mjs';

const element = id => document.getElementById(id);
const stopwatch = new Stopwatch();
const whole = element('whole-time');
const fraction = element('fraction');
const needle = document.querySelector('.needle');
const face = element('face');
const reading = element('reading');
const dotDigital = element('dot-digital');
const dotAnalog = element('dot-analog');
const primary = element('primary');
const secondary = element('secondary');
const laps = element('lap-list');
const announcement = element('announcement');
const setup = element('setup');
const tabStopwatch = element('tab-stopwatch');
const tabButtons = [...document.querySelectorAll('.tab-btn')];
const tabViews = new Map(
  ['stopwatch', 'world-clock', 'alarms', 'timers'].map(name => [name, element(`view-${name}`)])
);
const saved = element('saved-routines');
const nameField = element('routine-name');
const targetsField = element('targets');
const triggerField = element('trigger');
const formStatus = element('form-status');
const deleteButton = element('delete-routine');
const disarmButton = element('disarm');
const storageKey = 'meridian-routines-v1';

let animation = 0;
let displayedTime = -1;
let routineName = '';
let latestReading = '';
let lapRecords = [];
let showSplits = false;
function renderLapRecords() {
  laps.replaceChildren();
  const splitTimes=lapRecords.map((time,i)=>time-(lapRecords[i-1]??0));
  const best=Math.min(...splitTimes),worst=Math.max(...splitTimes);
  for(let i=lapRecords.length-1;i>=0;i--){
    const row=document.createElement('li');
    const label=document.createElement('span'),value=document.createElement('span');
    label.textContent='Lap '+formatPair(i+1);
    value.textContent=formatTime(showSplits?splitTimes[i]:lapRecords[i]);
    if(showSplits && splitTimes.length>1 && best!==worst){
      if(splitTimes[i]===best)row.classList.add('lap-best');
      if(splitTimes[i]===worst)row.classList.add('lap-worst');
    }
    row.append(label,value);laps.append(row);
  }
}
element('lap-mode').addEventListener('click',()=>{
  showSplits=!showSplits;
  element('lap-mode').textContent=showSplits?'Lap splits':'Total time';
  element('lap-mode').setAttribute('aria-pressed',String(showSplits));
  renderLapRecords();
});
let holdTimer = 0;
let holdTriggered = false;

let routines = readRoutines();

function buildAnalogDial() {
  const svg = document.querySelector('.dial-svg');
  if (!svg) return;
  const ns = 'http://www.w3.org/2000/svg';
  const cx = 160;
  const cy = 160;

  for (let i = 0; i < 240; i += 1) {
    const angle = (i * 1.5 - 90) * (Math.PI / 180);
    const isMajorFive = i % 20 === 0;
    const isSecond = i % 4 === 0;
    const rOuter = 152;
    const rInner = isMajorFive ? 136 : isSecond ? 140 : 145;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', (cx + Math.cos(angle) * rInner).toFixed(2));
    line.setAttribute('y1', (cy + Math.sin(angle) * rInner).toFixed(2));
    line.setAttribute('x2', (cx + Math.cos(angle) * rOuter).toFixed(2));
    line.setAttribute('y2', (cy + Math.sin(angle) * rOuter).toFixed(2));
    line.setAttribute('stroke', isMajorFive ? '#ffffff' : isSecond ? '#b0b0b5' : '#48484a');
    line.setAttribute('stroke-width', isMajorFive ? '2.2' : isSecond ? '1.5' : '1');
    svg.appendChild(line);
  }

  for (let sec = 5; sec <= 60; sec += 5) {
    const angle = (sec * 6 - 90) * (Math.PI / 180);
    const rText = 114;
    const text = document.createElementNS(ns, 'text');
    text.setAttribute('x', (cx + Math.cos(angle) * rText).toFixed(2));
    text.setAttribute('y', (cy + Math.sin(angle) * rText).toFixed(2));
    text.setAttribute('fill', '#ffffff');
    text.setAttribute('font-size', '21');
    text.setAttribute('font-weight', '400');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.textContent = String(sec);
    svg.appendChild(text);
  }
}

function setFaceMode(mode) {
  face.dataset.mode = mode;
  dotDigital.setAttribute('aria-selected', String(mode === 'digital'));
  dotAnalog.setAttribute('aria-selected', String(mode === 'analog'));
}

dotDigital.addEventListener('click', () => setFaceMode('digital'));
dotAnalog.addEventListener('click', () => setFaceMode('analog'));

document.querySelector('.face-dots')?.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    const next = face.dataset.mode === 'digital' ? 'analog' : 'digital';
    setFaceMode(next);
    (next === 'digital' ? dotDigital : dotAnalog).focus();
  }
});

let swipeStartX = 0;
let swipeStartY = 0;
let swiping = false;

face.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  swipeStartX = event.clientX;
  swipeStartY = event.clientY;
  swiping = true;
});

face.addEventListener('pointermove', event => {
  if (!swiping) return;
  if (Math.hypot(event.clientX - swipeStartX, event.clientY - swipeStartY) > 10) {
    clearTimeout(holdTimer);
  }
});

face.addEventListener('pointerup', event => {
  if (!swiping) return;
  swiping = false;
  const dx = event.clientX - swipeStartX;
  const dy = event.clientY - swipeStartY;
  if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    setFaceMode(dx < 0 ? 'analog' : 'digital');
  }
});

face.addEventListener('pointercancel', () => {
  swiping = false;
});

function selectTab(tabName) {
  for (const btn of tabButtons) {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
  for (const [name, view] of tabViews) {
    if (view) view.hidden = name !== tabName;
  }
  clockFeatures.select(tabName);
}

for (const btn of tabButtons) {
  btn.addEventListener('click', () => {
    if (btn === tabStopwatch && holdTriggered) {
      holdTriggered = false;
      return;
    }
    selectTab(btn.dataset.tab);
  });
}

function draw(now) {
  const elapsed = stopwatch.elapsed(now);
  if (elapsed !== displayedTime) {
    const [main, hundredths] = formatTime(elapsed).split('.');
    whole.textContent = main;
    fraction.textContent = `.${hundredths}`;
    needle.style.setProperty('--sweep', `${(elapsed % 6000) * 0.06}deg`);
    displayedTime = elapsed;
  }
}

function tick(now) {
  draw(now);
  if (stopwatch.running) animation = requestAnimationFrame(tick);
}

function syncControls() {
  const hasElapsed = Boolean(stopwatch.base || stopwatch.lapCount);
  primary.textContent = stopwatch.running ? 'Stop' : 'Start';
  primary.dataset.running = String(stopwatch.running);
  secondary.textContent = stopwatch.running || !hasElapsed ? 'Lap' : 'Reset';
  secondary.disabled = !stopwatch.running && !hasElapsed;
}

primary.addEventListener('click', () => {
  const now = performance.now();
  if (stopwatch.running) {
    const result = formatTime(stopwatch.mark('stop', now));
    latestReading = `Stop · ${result}`;
    announcement.textContent = `Stopped at ${result}`;
    cancelAnimationFrame(animation);
    draw(now);
  } else {
    stopwatch.start(now);
    announcement.textContent = 'Stopwatch started';
    tick(now);
  }
  syncControls();
});

secondary.addEventListener('click', () => {
  const now = performance.now();
  if (stopwatch.running) {
    const marked = stopwatch.mark('lap', now);
    const result = formatTime(marked);
    const label = `Lap ${formatPair(stopwatch.lapCount)}`;
    lapRecords.push(marked);
    renderLapRecords();
    element('empty-laps').hidden = true;
    latestReading = `${label} · ${result}`;
    announcement.textContent = `${label}, ${result}`;
  } else {
    stopwatch.reset();
    lapRecords = [];
    renderLapRecords();
    element('empty-laps').hidden = false;
    latestReading = '';
    announcement.textContent = 'Stopwatch reset';
  }
  draw(now);
  syncControls();
});

function readRoutines() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return entries.filter(entry => entry && typeof entry.id === 'string' &&
      typeof entry.name === 'string' && ['both', 'lap', 'stop'].includes(entry.trigger) &&
      Array.isArray(entry.values) && entry.values.length && entry.values.length <= 32 &&
      entry.values.every(value => Number.isInteger(value) && value >= 0 && value <= 99));
  } catch {
    return [];
  }
}

function writeRoutines(updated) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(updated));
    routines = updated;
    return true;
  } catch {
    formStatus.textContent = 'This browser could not save routines. You can still arm one for this session.';
    return false;
  }
}

function renderSaved(selected = '') {
  const options = routines.map(routine => new Option(routine.name, routine.id));
  saved.replaceChildren(new Option('New routine', ''), ...options);
  saved.value = selected;
  deleteButton.disabled = !saved.value;
}

function loadRoutine() {
  const routine = routines.find(entry => entry.id === saved.value);
  nameField.value = routine?.name ?? '';
  targetsField.value = routine?.values.map(formatPair).join(', ') ?? '';
  triggerField.value = routine?.trigger ?? 'both';
  deleteButton.disabled = !routine;
  formStatus.textContent = '';
}

function updateSetupStatus() {
  const count = stopwatch.queue.length;
  element('armed-status').textContent = count
    ? `${routineName} · ${count} remaining · ${stopwatch.queue.map(formatPair).join(', ')}`
    : 'No routine armed';
  disarmButton.disabled = !count;
  const latest = element('latest-reading');
  latest.hidden = !latestReading;
  latest.textContent = latestReading;
}

function openSetup() {
  if (setup.open) return;
  updateSetupStatus();
  formStatus.textContent = '';
  setup.showModal();
}

function readForm() {
  try {
    return { name: nameField.value.trim(), values: parseTargets(targetsField.value), trigger: triggerField.value };
  } catch (error) {
    formStatus.textContent = error.message;
    targetsField.focus();
    return null;
  }
}

element('routine-form').addEventListener('submit', event => {
  event.preventDefault();
  const routine = readForm();
  if (!routine) return;
  stopwatch.arm(routine.values, routine.trigger);
  showSplits = false;
  element('lap-mode').textContent = 'Total time';
  element('lap-mode').setAttribute('aria-pressed', 'false');
  renderLapRecords();
  routineName = routine.name || 'Current routine';
  setup.close();
});

element('save').addEventListener('click', () => {
  const routine = readForm();
  if (!routine) return;
  if (!routine.name) {
    formStatus.textContent = 'Give this routine a name before saving.';
    nameField.focus();
    return;
  }
  const id = saved.value || crypto.randomUUID();
  const entry = { ...routine, id };
  const updated = saved.value ? routines.map(item => item.id === id ? entry : item) : [...routines, entry];
  if (writeRoutines(updated)) {
    renderSaved(id);
    formStatus.textContent = 'Routine saved.';
  }
});

deleteButton.addEventListener('click', () => {
  if (!saved.value || !confirm('Delete this saved routine?')) return;
  if (writeRoutines(routines.filter(entry => entry.id !== saved.value))) {
    renderSaved();
    loadRoutine();
    formStatus.textContent = 'Routine deleted.';
  }
});

disarmButton.addEventListener('click', () => {
  stopwatch.arm([], 'both');
  updateSetupStatus();
});

saved.addEventListener('change', loadRoutine);
element('close-setup').addEventListener('click', () => setup.close());

if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  setup.addEventListener('pointerdown', e => { pressedOutside = outside(e, setup); });
  setup.addEventListener('pointerup', e => {
    if (pressedOutside && outside(e, setup)) setup.close();
  });
}

function attachHoldTrigger(target) {
  let startX = 0;
  let startY = 0;
  target.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    startX = event.clientX;
    startY = event.clientY;
    holdTriggered = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      holdTriggered = true;
      openSetup();
    }, 650);
  });
  target.addEventListener('pointermove', event => {
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > 10) {
      clearTimeout(holdTimer);
    }
  });
  for (const eventName of ['pointerup', 'pointercancel', 'pointerleave']) {
    target.addEventListener(eventName, () => clearTimeout(holdTimer));
  }
  target.addEventListener('contextmenu', event => event.preventDefault());
}

attachHoldTrigger(tabStopwatch);
attachHoldTrigger(reading);

document.addEventListener('keydown', event => {
  if (event.altKey && event.code === 'KeyM') {
    event.preventDefault();
    openSetup();
  }
});

const clockFeatures = initializeClockFeatures();
buildAnalogDial();
renderSaved();
syncControls();
draw(performance.now());

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Meridian could not enable offline mode.', error);
  });
}
