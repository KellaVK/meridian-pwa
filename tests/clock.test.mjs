import test from 'node:test';
import assert from 'node:assert/strict';
import { durationSeconds, formatCountdown, createTimer, remainingMs, toggleTimer, advanceTimers, nextAlarmAt, advanceAlarms, cityClock, zones } from '../clock.mjs';
import { Stopwatch, parseTargets, formatTime } from '../stopwatch.mjs';
test('duration validation / display',()=>{
  assert.equal(durationSeconds(1,2,3),3723);assert.equal(durationSeconds(24,0,0),0);
  assert.equal(durationSeconds(0,60,0),0);assert.equal(durationSeconds(0,0,-1),0);
  assert.equal(formatCountdown(61001),'00:01:02');assert.equal(formatCountdown(-5),'00:00:00');
});
test('two concurrent timers survive delayed callbacks',()=>{
  const t1=createTimer('a',5,'Tea',1000),t2=createTimer('b',10,'Eggs',1000);
  assert.equal(remainingMs(t1,2000),4000);
  const outcome=advanceTimers([t1,t2],8000);
  assert.deepEqual(outcome.fired.map(t=>t.id),['a']);
  assert.equal(outcome.updated[0].state,'finished');
  assert.equal(remainingMs(outcome.updated[1],8000),3000);
  assert.equal(advanceTimers(outcome.updated,9000).fired.length,0);
  assert.equal(advanceTimers(outcome.updated,11000).fired[0].id,'b');
});
test('timer pause, resume, repeat and persisted absolute deadline',()=>{
  let t=createTimer('a',10,'Run',1000);t=toggleTimer(t,4000);assert.equal(t.state,'paused');
  assert.equal(remainingMs(t,50000),7000);t=toggleTimer(JSON.parse(JSON.stringify(t)),50000);
  assert.equal(t.deadline,57000);let done=advanceTimers([t],57000).updated[0];
  assert.equal(remainingMs(done,58000),0);done=toggleTimer(done,60000);
  assert.equal(done.deadline,70000);
});
test('next one-shot time, repeats by weekday',()=>{
  const base=new Date(2027,0,4,8,0).getTime(); // Monday, local time
  assert.equal(nextAlarmAt('09:00',[],base),new Date(2027,0,4,9).getTime());
  assert.equal(nextAlarmAt('07:00',[],base),new Date(2027,0,5,7).getTime());
  assert.equal(nextAlarmAt('07:00',[1],base),new Date(2027,0,11,7).getTime());
  assert.equal(nextAlarmAt('99:00',[],base),null);
});
test('alarm fires once, repeated alarm advances, one-shot snooze fires',()=>{
  const due=new Date(2027,0,4,9).getTime();
  const once={id:'a',time:'09:00',days:[],snooze:9,enabled:true,nextAt:due};
  const repeat={...once,id:'b',days:[1,2,3,4,5]};
  const result=advanceAlarms([once,repeat],due+1000);
  assert.equal(result.fired.length,2);assert.equal(result.updated[0].enabled,false);
  assert.equal(result.updated[1].nextAt,new Date(2027,0,5,9).getTime());
  assert.equal(advanceAlarms(result.updated,due+2000).fired.length,0);
  const snoozed={...result.updated[0],snoozeUntil:due+9*60000};
  assert.equal(advanceAlarms([snoozed],due+9*60000).fired.length,1);
});
test('world clock calendar day, DST, half and quarter hour offsets',()=>{
  const winter=new Date('2027-01-15T23:30:00Z');
  assert.deepEqual(cityClock('Asia/Kathmandu',winter,'UTC').day,'Tomorrow');
  assert.equal(cityClock('Asia/Kathmandu',winter,'UTC').offset,'+5h 45m');
  assert.equal(cityClock('America/New_York',winter,'UTC').offset,'−5h');
  assert.equal(cityClock('America/New_York',new Date('2027-07-01T12:00:00Z'),'UTC').offset,'−4h');
  assert.equal(cityClock('America/Los_Angeles',new Date('2027-01-15T02:00:00Z'),'UTC').day,'Yesterday');
  assert.ok(zones().some(x=>x.name==='New Orleans'));
});
test('existing stopwatch ordinary and performer timing regression',()=>{
  const normal=new Stopwatch(); normal.start(0);
  assert.equal(normal.mark('lap',1234),123);
  assert.equal(normal.mark('stop',3567),356);
  const magic=new Stopwatch();magic.arm(parseTargets('07, 23'),'both');magic.start(0);
  assert.equal(formatTime(magic.mark('lap',1000)),'00:01.07');
  assert.equal(formatTime(magic.mark('stop',1200)),'00:02.23');assert.equal(magic.queue.length,0);
});

test('timer progress, repeat labels and city reorder',async()=>{
 const {timerProgress,repeatDescription,moveItem}=await import('../clock.mjs');
 const t=createTimer('p',10,'Progress',1000);
 assert.equal(timerProgress(t,6000),.5);
 assert.equal(timerProgress(t,12000),0);
 assert.equal(timerProgress(toggleTimer(t,6000),9000),.5);
 assert.equal(repeatDescription([5,4,3,2,1]),'Weekdays');
 assert.equal(repeatDescription([6,0]),'Weekends');
 assert.equal(repeatDescription([]),'Once');
 const cities=['A','B','C'];assert.deepEqual(moveItem(cities,1,-1),['B','A','C']);
 assert.deepEqual(cities,['A','B','C']);assert.equal(moveItem(cities,0,-1),cities);
});
