import { zones, zoneName, cityClock, durationSeconds, formatCountdown, createTimer,
  remainingMs, toggleTimer, advanceTimers, nextAlarmAt, advanceAlarms, MAX_DURATION, timerProgress, repeatDescription, moveItem } from './clock.mjs';

const el = id => document.getElementById(id);
const key = 'meridian-clock-v1';
const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (text, action, className='clock-mini') => {
  const node = make('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
};
const id = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+Math.random().toString(36).slice(2);
const validZone = v => { try { new Intl.DateTimeFormat(undefined,{timeZone:v}); return typeof v === 'string'; } catch { return false; } };
const validTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const timeNumber = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    const list = k => Array.isArray(data[k]) ? data[k].filter(x=>x&&typeof x==='object').slice(0,64) : [];
    return {
      cities:list('cities').filter(x=>typeof x.name==='string' && validZone(x.zone)),
      alarms:list('alarms').filter(x=>typeof x.id==='string' && validTime(x.time) && typeof x.label==='string' &&
        Array.isArray(x.days) && x.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6) && [0,5,9,10,15].includes(x.snooze) &&
        typeof x.enabled==='boolean' && (!x.enabled||timeNumber(x.nextAt)) && (x.snoozeUntil==null||timeNumber(x.snoozeUntil))),
      timers:list('timers').filter(x=>typeof x.id==='string' && typeof x.label==='string' && Number.isInteger(x.duration)&&x.duration>0&&x.duration<=MAX_DURATION &&
        ['running','paused','finished'].includes(x.state) && timeNumber(x.remaining) && (x.state!=='running'||timeNumber(x.deadline))),
      recent:list('recent').filter(x=>Number.isInteger(x.duration)&&x.duration>0&&x.duration<=MAX_DURATION && typeof x.label==='string').slice(0,10)
    };
  } catch { return {cities:[],alarms:[],timers:[],recent:[]}; }
}
export function initializeClockFeatures() {
  const state = load();
  const save = () => { try { localStorage.setItem(key,JSON.stringify(state)); } catch {} };
  const cityCatalog = zones();
  let currentTab = 'stopwatch', editingAlarm = null, lastWorldMinute = -1, editingCities = false;
  const alerts = [];
  function notify(title, body) {
    if ('Notification' in window && Notification.permission==='granted' && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready.then(r=>r.showNotification(title,{body,tag:'meridian-'+id()})).catch(()=>{});
    }
    if (navigator.vibrate) navigator.vibrate([200,100,200]);
  }
  const notifyBtn=el('alarm-notify');
  function updateNotify() {
    const available='Notification' in window;
    notifyBtn.hidden=!available || Notification.permission==='granted';
    if (available && Notification.permission==='denied') {
      notifyBtn.textContent='Notifications unavailable'; notifyBtn.disabled=true;
    }
  }
  notifyBtn.addEventListener('click',async()=>{
    try { await Notification.requestPermission(); } catch {} updateNotify();
  });
  updateNotify();
  function showAlert() {
    const panel=el('clock-alert'); panel.replaceChildren(); panel.hidden=!alerts.length;
    if (!alerts.length) return;
    const a=alerts[0];
    panel.append(make('strong',a.label || (a.type==='timer'?'Timer complete':'Alarm')));
    if (alerts.length>1) panel.append(make('small',`${alerts.length} alerts`));
    const actions=make('div',undefined,'clock-row-actions');
    if (a.type==='alarm' && a.snooze>0) actions.append(button(`Snooze ${a.snooze} min`,()=>{
      const alarm=state.alarms.find(x=>x.id===a.id);
      if(alarm) alarm.snoozeUntil=Date.now()+alarm.snooze*60000;
      alerts.shift(); save(); renderAlarms(); showAlert();
    }));
    if (a.type==='timer') actions.append(button('Repeat',()=>{alerts.shift();startTimer(a.duration,a.label);showAlert();}));
    actions.append(button('Dismiss',()=>{alerts.shift();showAlert();}));
    panel.append(actions);
  }
  function fire(type,item) {
    alerts.push({...item,type});
    notify(type==='alarm'?'Alarm':'Timer complete',item.label||'Meridian');
    showAlert();
  }
  function updateWorld() {
    const now=new Date(), localTZ=Intl.DateTimeFormat().resolvedOptions().timeZone;
    lastWorldMinute=Math.floor(now.getTime()/60000);
    const local=cityClock(localTZ,now);
    el('local-time').textContent=local.time;
    el('local-city').textContent=zoneName(localTZ||'Local');
    el('local-offset').textContent='Today, 0h';
    for(const row of el('world-clock-list').querySelectorAll('[data-zone]')) {
      const data=cityClock(row.dataset.zone,now);
      row.querySelector('.world-offset').textContent=`${data.day}, ${data.offset}`;
      row.querySelector('.world-time').textContent=data.time;
    }
  }
  function renderWorld() {
    const list=el('world-clock-list');
    for(const row of list.querySelectorAll('[data-zone]')) row.remove();
    for(const [index,city] of state.cities.entries()) {
      const row=make('li',undefined,'world-row'); row.dataset.zone=city.zone;
      const meta=make('div',undefined,'world-meta');
      meta.append(make('span','','world-offset'),make('span',city.name,'world-city'));
      row.append(meta,make('time','','world-time'));
      if(editingCities) {
        const actions=make('div',undefined,'city-edit-actions');
        for(const [symbol,direction,name] of [['↑',-1,'Move up'],['↓',1,'Move down']]) {
          const b=button(symbol,()=>{state.cities=moveItem(state.cities,index,direction);save();renderWorld();});
          b.setAttribute('aria-label',name+' '+city.name);b.disabled=index+direction<0||index+direction>=state.cities.length;actions.append(b);
        }
        const remove=button('−',()=>{state.cities.splice(index,1);save();renderWorld();},'clock-mini danger');
        remove.setAttribute('aria-label','Remove '+city.name);actions.append(remove);row.append(actions);
      }
      list.append(row);
    }
    el('edit-cities').disabled=!state.cities.length;
    if (!state.cities.length) editingCities=false;
    el('edit-cities').textContent=editingCities?'Done':'Edit';
    el('edit-cities').setAttribute('aria-pressed',String(editingCities));
    updateWorld();
  }
  el('edit-cities').addEventListener('click',()=>{editingCities=!editingCities;renderWorld();});
  function renderCityResults() {
    const query=el('city-search').value.toLocaleLowerCase().trim();
    const list=el('city-results');
    const matching=cityCatalog.filter(c=>(c.name+' '+c.zone).toLocaleLowerCase().includes(query) &&
      !state.cities.some(x=>x.name===c.name && x.zone===c.zone)).slice(0,50);
    list.replaceChildren();
    for(const city of matching) {
      const li=make('li'), choose=button(city.name,()=>{
        if(state.cities.length>=64)return;state.cities.push(city);save();renderWorld();el('city-dialog').close();
      });
      choose.append(make('small',city.zone.replaceAll('_',' ')));li.append(choose);list.append(li);
    }
    if (!matching.length) list.append(make('li','No matching cities.'));
  }
  el('add-city').addEventListener('click',()=>{el('city-search').value='';renderCityResults();el('city-dialog').showModal();el('city-search').focus();});
  el('city-search').addEventListener('input',renderCityResults);
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>el(b.dataset.close).close()));

  for(const [index,name] of days.entries()) {
    const label=make('label',name), box=make('input');box.type='checkbox';box.value=index;box.setAttribute('aria-label',name);
    label.append(box);el('alarm-days').append(label);
  }
  function niceTime(time) {
    const [h,m]=time.split(':').map(Number);const date=new Date();date.setHours(h,m,0,0);
    return date.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
  }
  function renderAlarms() {
    const list=el('alarm-list');list.replaceChildren();el('alarm-empty').hidden=state.alarms.length>0;
    for(const alarm of [...state.alarms].sort((a,b)=>a.time.localeCompare(b.time))) {
      const row=make('li',undefined,'clock-row');
      const main=make('div',undefined,'clock-row-main');
      const repeat=repeatDescription(alarm.days);
      main.append(make('strong',niceTime(alarm.time)),make('small',`${alarm.label||'Alarm'} · ${repeat}${alarm.snoozeUntil?' · Snoozed':''}`));
      const controls=make('div',undefined,'clock-row-actions');
      const toggle=make('input',undefined,'clock-toggle');toggle.type='checkbox';toggle.checked=alarm.enabled;toggle.setAttribute('aria-label',`Enable ${alarm.label||'alarm'} at ${alarm.time}`);
      toggle.addEventListener('change',()=>{alarm.enabled=toggle.checked;alarm.nextAt=alarm.enabled?nextAlarmAt(alarm.time,alarm.days,Date.now()):null;alarm.snoozeUntil=null;save();renderAlarms();});
      toggle.setAttribute('role','switch');
      const edit=button('Edit',()=>openAlarm(alarm),'clock-mini edit-alarm');
      edit.setAttribute('aria-label','Edit '+(alarm.label||'alarm')+' at '+alarm.time);
      controls.append(edit,toggle);
      row.classList.toggle('is-disabled',!alarm.enabled);
      row.append(main,controls);list.append(row);
    }
    const next=state.alarms.flatMap(a=>[a.enabled?a.nextAt:null,a.snoozeUntil]).filter(n=>n>Date.now()).sort((a,b)=>a-b)[0];
    el('next-alarm').hidden=!next;
    if(next)el('next-alarm').textContent='Next alarm · '+new Date(next).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'});
  }
  function openAlarm(alarm){
    editingAlarm=alarm?.id||null;
    el('alarm-title').textContent=alarm?'Edit alarm':'New alarm';
    el('alarm-time').value=alarm?.time||'07:00';el('alarm-label').value=alarm?.label||'';
    el('alarm-snooze').value=String(alarm?.snooze??9);
    for(const box of el('alarm-days').querySelectorAll('input')) box.checked=(alarm?.days||[]).includes(Number(box.value));
    el('delete-alarm').hidden=!alarm;el('alarm-dialog').showModal();
  }
  el('add-alarm').addEventListener('click',()=>openAlarm());
  el('alarm-form').addEventListener('submit',event=>{
    event.preventDefault();const time=el('alarm-time').value;if(!validTime(time))return;
    const repeat=[...el('alarm-days').querySelectorAll('input:checked')].map(b=>Number(b.value));
    const existing=state.alarms.find(x=>x.id===editingAlarm);
    const alarm={id:editingAlarm||id(),time,label:el('alarm-label').value.trim(),days:repeat,
      snooze:Number(el('alarm-snooze').value),enabled:existing?.enabled??true,
      nextAt:null,snoozeUntil:null};
    if(alarm.enabled) alarm.nextAt=nextAlarmAt(time,repeat,Date.now());
    if(existing) state.alarms=state.alarms.map(x=>x.id===existing.id?alarm:x);
    else if(state.alarms.length<64)state.alarms.push(alarm);
    save();renderAlarms();el('alarm-dialog').close();
  });
  el('delete-alarm').addEventListener('click',()=>{state.alarms=state.alarms.filter(x=>x.id!==editingAlarm);save();renderAlarms();el('alarm-dialog').close();});

  function renderTimers() {
    const list=el('timer-list');list.replaceChildren();
    for(const timer of state.timers){
      const row=make('li',undefined,'clock-row');row.dataset.timer=timer.id;
      const main=make('div',undefined,'clock-row-main');
      const dial=make('div',undefined,'timer-ring');dial.setAttribute('aria-hidden','true');
      dial.style.setProperty('--progress',timerProgress(timer,Date.now()));
      main.append(make('strong',formatCountdown(remainingMs(timer,Date.now()))),make('small',`${timer.label||'Timer'} · ${timer.state==='running'?'Ends '+new Date(timer.deadline).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):timer.state==='paused'?'Paused':'Finished'}`));
      const controls=make('div',undefined,'clock-row-actions');
      controls.append(button(timer.state==='running'?'Pause':timer.state==='paused'?'Resume':'Repeat',()=>{
        state.timers=state.timers.map(x=>x.id===timer.id?toggleTimer(x,Date.now()):x);save();renderTimers();
      }),button('Remove',()=>{state.timers=state.timers.filter(x=>x.id!==timer.id);save();renderTimers();},'clock-mini danger'));
      row.append(dial,main,controls);list.append(row);
    }
    const recent=el('recent-timers');recent.replaceChildren();el('recent-section').hidden=!state.recent.length;
    for(const item of state.recent){
      const row=make('li',undefined,'clock-row'),main=make('div',undefined,'clock-row-main');
      main.append(make('strong',formatCountdown(item.duration*1000)),make('small',item.label||'Timer'));
      row.append(main,button('Start',()=>startTimer(item.duration,item.label),'clock-mini timer-start'));recent.append(row);
    }
  }
  function tickTimers(now) {
    for(const row of el('timer-list').querySelectorAll('[data-timer]')){
      const timer=state.timers.find(x=>x.id===row.dataset.timer);
      if(timer) {
        row.querySelector('strong').textContent=formatCountdown(remainingMs(timer,now));
        row.querySelector('.timer-ring').style.setProperty('--progress',timerProgress(timer,now));
      }
    }
  }
  function startTimer(duration,label=''){
    if(state.timers.length>=64)return;
    state.timers.unshift(createTimer(id(),duration,label,Date.now()));
    state.recent=[{duration,label},...state.recent.filter(x=>x.duration!==duration||x.label!==label)].slice(0,10);
    save();renderTimers();
  }
  el('clear-recent').addEventListener('click',()=>{state.recent=[];save();renderTimers();});
  const fields=['timer-hours','timer-minutes','timer-seconds'];
  for(const [index,field] of fields.entries()){
    for(let i=0;i<(index===0?24:60);i++)el(field).append(new Option(String(i).padStart(2,'0'),String(i)));
  }
  el('timer-minutes').value='5';
  // A persistent inline composer makes creating a timer a one-screen operation.
  const composer=el('timer-compose');
  const quickForm=make('form',undefined,'inline-timer-form');
  const quickGrid=make('div',undefined,'duration-grid');
  const quickFields=['Hours','Minutes','Seconds'].map((label,index)=>{
    const wrapper=make('label',label),select=make('select');select.setAttribute('aria-label',label);
    for(let i=0;i<(index===0?24:60);i++)select.append(new Option(String(i).padStart(2,'0'),String(i)));
    select.value=index===1?'5':'0';wrapper.append(select);quickGrid.append(wrapper);return select;
  });
  const quickLabel=make('input');quickLabel.placeholder='Timer label';quickLabel.maxLength=60;quickLabel.setAttribute('aria-label','Timer label');
  const quickStart=make('button','Start','clock-primary');quickStart.type='submit';
  const quickError=make('small');quickError.setAttribute('role','status');
  quickForm.append(quickGrid,quickLabel,quickStart,quickError);composer.append(quickForm);
  quickForm.addEventListener('submit',event=>{
    event.preventDefault();const seconds=durationSeconds(...quickFields.map(f=>f.value));
    if(!seconds){quickError.textContent='Choose a duration.';return;}
    quickError.textContent='';startTimer(seconds,quickLabel.value.trim());
  });
  for(const mins of [1,3,5,10,15,30]) el('timer-presets').append(button(`${mins} min`,()=>startTimer(mins*60),''));
  el('add-timer').addEventListener('click',()=>{el('timer-error').textContent='';el('timer-dialog').showModal();});
  el('timer-form').addEventListener('submit',event=>{
    event.preventDefault();
    const value=durationSeconds(el('timer-hours').value,el('timer-minutes').value,el('timer-seconds').value);
    if(!value){el('timer-error').textContent='Set a duration greater than zero.';return;}
    startTimer(value,el('timer-label').value.trim());el('timer-dialog').close();
  });

  function heartbeat(){
    const now=Date.now();
    const timers=advanceTimers(state.timers,now),alarms=advanceAlarms(state.alarms,now);
    if(timers.updated.some((x,i)=>x!==state.timers[i])){state.timers=timers.updated;save();renderTimers();}
    if(alarms.updated.some((x,i)=>x!==state.alarms[i])){state.alarms=alarms.updated;save();renderAlarms();}
    for(const t of timers.fired)fire('timer',t);for(const a of alarms.fired)fire('alarm',a);
    if(currentTab==='world-clock' && Math.floor(now/60000)!==lastWorldMinute)updateWorld();
    if(currentTab==='timers')tickTimers(now);
  }
  renderWorld();renderAlarms();renderTimers();heartbeat();
  setInterval(heartbeat,250);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)heartbeat();});
  window.addEventListener('pageshow',heartbeat);
  return {select(tab){currentTab=tab;if(tab==='world-clock')updateWorld();if(tab==='timers')tickTimers(Date.now());}};
}
