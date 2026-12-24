// Independent clock features. The performer stopwatch never imports this module.
const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
export const MAX_DURATION = 23 * 3600 + 59 * 60 + 59;
export function durationSeconds(hours, minutes, seconds) {
  const values = [hours, minutes, seconds].map(Number);
  if (!values.every(Number.isInteger) || values[0] < 0 || values[0] > 23 ||
      values[1] < 0 || values[1] > 59 || values[2] < 0 || values[2] > 59) return 0;
  return values[0] * 3600 + values[1] * 60 + values[2];
}
export function formatCountdown(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map(pad).join(':');
}
export function createTimer(id, duration, label, now) {
  if (!Number.isInteger(duration) || duration < 1 || duration > MAX_DURATION) throw new Error('Invalid timer duration');
  return { id, duration, label: String(label).slice(0, 60), deadline: now + duration * 1000, remaining: duration * 1000, state: 'running' };
}
export function remainingMs(timer, now) {
  return timer.state === 'running' ? Math.max(0, timer.deadline - now) : Math.max(0, timer.remaining);
}
export function toggleTimer(timer, now) {
  if (timer.state === 'running') {
    const remaining = remainingMs(timer, now);
    return { ...timer, remaining, deadline: null, state: remaining ? 'paused' : 'finished' };
  }
  if (timer.state === 'paused') return { ...timer, deadline: now + timer.remaining, state: 'running' };
  return { ...timer, deadline: now + timer.duration * 1000, remaining: timer.duration * 1000, state: 'running' };
}
export function advanceTimers(timers, now) {
  const fired = [];
  const updated = timers.map(timer => {
    if (timer.state !== 'running' || remainingMs(timer, now) > 0) return timer;
    fired.push(timer);
    return { ...timer, state: 'finished', remaining: 0, deadline: null };
  });
  return { updated, fired };
}
export function nextAlarmAt(time, days, now) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  for (let delta = 0; delta <= 7; delta++) {
    const candidate = new Date(now);
    candidate.setDate(candidate.getDate() + delta);
    candidate.setHours(hours, minutes, 0, 0);
    if (candidate.getTime() > now && (!days.length || days.includes(candidate.getDay()))) return candidate.getTime();
  }
  return null;
}
export function advanceAlarms(alarms, now) {
  const fired = [];
  const updated = alarms.map(alarm => {
    let next = alarm;
    if (alarm.snoozeUntil && alarm.snoozeUntil <= now) {
      if (now - alarm.snoozeUntil < DAY) fired.push(alarm);
      next = { ...next, snoozeUntil: null };
    }
    if (alarm.enabled && alarm.nextAt && alarm.nextAt <= now) {
      if (now - alarm.nextAt < DAY && !fired.includes(alarm)) fired.push(alarm);
      next = { ...next, enabled: alarm.days.length > 0,
        nextAt: alarm.days.length ? nextAlarmAt(alarm.time, alarm.days, now) : null };
    }
    return next;
  });
  return { updated, fired };
}
function localParts(now, timeZone) {
  const options = { year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit',
    minute:'2-digit', second:'2-digit', hourCycle:'h23', ...(timeZone ? {timeZone} : {}) };
  const pieces = new Intl.DateTimeFormat('en-CA', options).formatToParts(now);
  return Object.fromEntries(pieces.filter(p=>p.type !== 'literal').map(p=>[p.type, Number(p.value)]));
}
function wallEpoch(parts) {
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}
export function cityClock(timeZone, now, baselineZone) {
  const remote = localParts(now,timeZone), local = localParts(now,baselineZone);
  const day = (Date.UTC(remote.year,remote.month-1,remote.day)-Date.UTC(local.year,local.month-1,local.day))/DAY;
  const minutes = Math.round((wallEpoch(remote)-wallEpoch(local))/60000);
  const sign = minutes < 0 ? '−' : '+';
  const absolute = Math.abs(minutes);
  const offset = minutes === 0 ? '0h' : `${sign}${Math.floor(absolute/60)}h${absolute%60 ? ' '+absolute%60+'m' : ''}`;
  return { day: day < 0 ? 'Yesterday' : day > 0 ? 'Tomorrow' : 'Today', offset,
    time: new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit', ...(timeZone?{timeZone}:{})}).format(now) };
}
export const commonZones = {
  'New Orleans':'America/Chicago','New York':'America/New_York','Los Angeles':'America/Los_Angeles',
  'Chicago':'America/Chicago','Denver':'America/Denver','Phoenix':'America/Phoenix','London':'Europe/London',
  'Paris':'Europe/Paris','Berlin':'Europe/Berlin','Rome':'Europe/Rome','Tokyo':'Asia/Tokyo',
  'Singapore':'Asia/Singapore','Hong Kong':'Asia/Hong_Kong','Dubai':'Asia/Dubai','New Delhi':'Asia/Kolkata',
  'Kathmandu':'Asia/Kathmandu','Sydney':'Australia/Sydney','Auckland':'Pacific/Auckland',
  'Toronto':'America/Toronto','Mexico City':'America/Mexico_City','São Paulo':'America/Sao_Paulo',
  'Cape Town':'Africa/Johannesburg','Honolulu':'Pacific/Honolulu','Buenos Aires':'America/Argentina/Buenos_Aires'
};
export const zoneName = zone => zone.split('/').pop().replaceAll('_',' ');
export function zones() {
  const listed = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const records = new Map(Object.entries(commonZones).map(([name,zone])=>[name,{name,zone}]));
  for (const zone of listed) { const name = zoneName(zone); if (!records.has(name)) records.set(name,{name,zone}); }
  return [...records.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

// Progress is a fraction of the initially configured duration, not wall-clock time.
export function timerProgress(timer, now) {
  return Math.min(1, Math.max(0, remainingMs(timer, now) / (timer.duration * 1000)));
}
export function repeatDescription(values) {
  const days = [...new Set(values)].sort((a,b)=>a-b);
  if (!days.length) return 'Once';
  if (days.length === 7) return 'Every day';
  if (days.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (days.join(',') === '0,6') return 'Weekends';
  return days.map(d=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d]).join(', ');
}
export function moveItem(items, index, direction) {
  const to = index + direction;
  if (!Number.isInteger(index) || index < 0 || index >= items.length ||
      ![-1,1].includes(direction) || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[index],next[to]] = [next[to],next[index]];
  return next;
}
