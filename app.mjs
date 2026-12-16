import { Stopwatch, formatPair, formatTime, parseTargets } from './stopwatch.mjs';

const element = id => document.getElementById(id);
const stopwatch = new Stopwatch();
const whole = element('whole-time');
const fraction = element('fraction');
const needle = document.querySelector('.needle');
const face = element('face');
const faceToggle = element('face-toggle');
const primary = element('primary');
const secondary = element('secondary');
const laps = element('lap-list');
const announcement = element('announcement');
const setup = element('setup');
const brand = element('brand');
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
let holdTimer;
let routines = readRoutines();

faceToggle?.addEventListener('click', () => {
  const nextMode = face.dataset.mode === 'digital' ? 'analog' : 'digital';
  face.dataset.mode = nextMode;
  faceToggle.textContent = nextMode === 'analog' ? 'Digital' : 'Analog';
});

function draw(now) {
  const elapsed = stopwatch.elapsed(now);
  if (elapsed !== displayedTime) {
    const [main, hundredths] = formatTime(elapsed).split('.');
    whole.textContent = main;
    fraction.textContent = `.${hundredths}`;
    needle.style.setProperty('--sweep', `${(elapsed % 6000) * .06}deg`);
    displayedTime = elapsed;
  }
}

function tick(now) {
  draw(now);
  if (stopwatch.running) animation = requestAnimationFrame(tick);
}

function syncControls() {
  primary.textContent = stopwatch.running ? 'Stop' : 'Start';
  primary.dataset.running = String(stopwatch.running);
  secondary.textContent = stopwatch.running ? 'Lap' : 'Reset';
  secondary.disabled = !stopwatch.running && !stopwatch.base && !stopwatch.lapCount;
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
    const result = formatTime(stopwatch.mark('lap', now));
    const label = `Lap ${formatPair(stopwatch.lapCount)}`;
    const row = document.createElement('li');
    const lapLabel = document.createElement('span');
    const time = document.createElement('span');
    lapLabel.textContent = label;
    time.textContent = result;
    row.append(lapLabel, time);
    laps.prepend(row);
    element('empty-laps').hidden = true;
    latestReading = `${label} · ${result}`;
    announcement.textContent = `${label}, ${result}`;
  } else {
    stopwatch.reset();
    laps.replaceChildren();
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
brand.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  holdTimer = setTimeout(openSetup, 650);
});
for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
  brand.addEventListener(event, () => clearTimeout(holdTimer));
}
brand.addEventListener('contextmenu', event => event.preventDefault());
brand.addEventListener('click', event => {
  if (event.detail === 0) openSetup();
});
document.addEventListener('keydown', event => {
  if (event.altKey && event.code === 'KeyM') {
    event.preventDefault();
    openSetup();
  }
});

renderSaved();
draw(performance.now());

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Meridian could not enable offline mode.', error);
  });
}
