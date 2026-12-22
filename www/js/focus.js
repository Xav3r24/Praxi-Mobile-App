/* Praxi Focus Experience: local, resumable focus timer. */
(function () {
  'use strict';
  const KEY = 'praxiFocusSessionV1';
  const presets = [15, 25, 45, 60];
  let selected = 25, ticker = null;
  let state = {status:'idle',durationMs:1500000,remainingMs:1500000,endAt:null,intention:''};
  const $ = id => document.getElementById(id);
  const clock=$('focus-clock');
  if (!clock) return;
  const ring=$('focus-clock-ring'), status=$('focus-session-status'), caption=$('focus-clock-caption');
  const intention=$('focus-intention'), note=$('focus-session-note'), startBtn=$('focus-start'), pauseBtn=$('focus-pause'), resetBtn=$('focus-reset');
  const options=Array.from(document.querySelectorAll('.focus-duration-option'));
  function save(){
    try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){console.warn('[Focus] Save failed',e);}
    try {
      if (window.PraxiNative && typeof window.PraxiNative.setFocusSessionActive === 'function') {
        window.PraxiNative.setFocusSessionActive(state.status === 'running', state.endAt || 0);
      }
    } catch (e) { /* Native companion integration is optional outside Android. */ }
  }
  function stopTicker(){if(ticker!==null)clearInterval(ticker);ticker=null;}
  function complete(){stopTicker();state.status='completed';state.remainingMs=0;state.endAt=null;save();render();}
  function restore(){
    try{
      const v=JSON.parse(localStorage.getItem(KEY)||'null');
      if(!v||!['idle','running','paused','completed'].includes(v.status))return;
      const duration=Number(v.durationMs), remaining=Number(v.remainingMs);
      if(!Number.isFinite(duration)||duration<60000||duration>3600000)return;
      state={status:v.status,durationMs:duration,remainingMs:Math.max(0,Math.min(duration,Number.isFinite(remaining)?remaining:duration)),endAt:v.endAt!=null&&Number.isFinite(Number(v.endAt))?Number(v.endAt):null,intention:typeof v.intention==='string'?v.intention.slice(0,100):''};
      selected=Math.round(duration/60000);
      if(state.status==='running'&&state.endAt){state.remainingMs=Math.max(0,Math.min(state.durationMs,state.endAt-Date.now()));if(!state.remainingMs)complete();}else if(state.status==='running'){state.status='paused';}
    }catch(e){console.warn('[Focus] Restore failed',e);}
  }
  function format(ms){const n=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
  function render(){
    const ratio=state.durationMs?Math.max(0,Math.min(1,state.remainingMs/state.durationMs)):1;
    clock.textContent=format(state.remainingMs);
    if(ring)ring.style.setProperty('--focus-progress',(ratio*100)+'%');
    if(caption)caption.textContent=state.status==='completed'?'SESSION COMPLETE':state.status==='running'?'TIME REMAINING':state.status==='paused'?'SESSION PAUSED':'MINUTES OF FOCUS';
    if(status)status.textContent=state.status==='running'?'IN THE ZONE':state.status==='paused'?'ON A SHORT PAUSE':state.status==='completed'?'WELL SPENT':'READY WHEN YOU ARE';
    if(startBtn){startBtn.textContent=state.status==='paused'?'Resume session':state.status==='completed'?'Start another session':state.status==='running'?'Session in progress':'Start focusing';startBtn.disabled=state.status==='running';}
    if(pauseBtn)pauseBtn.hidden=state.status!=='running';
    if(intention&&document.activeElement!==intention)intention.value=state.intention;
    options.forEach(b=>{const active=Number(b.dataset.minutes)===selected;b.classList.toggle('active',active);b.disabled=state.status==='running'||state.status==='paused';b.setAttribute('aria-pressed',String(active));});
    if(note)note.textContent=state.status==='completed'?'You gave this time to something that matters. Take a breath before your next step. 💙':state.status==='running'?(state.intention?'Stay with it: '+state.intention:'One thing at a time. You are doing enough by being here.'):state.status==='paused'?'Your session is safely paused. Resume when you are ready.':'No pressure to do everything. Just begin with one thing.';
  }
  function tick(){if(state.status!=='running'||!state.endAt)return;state.remainingMs=Math.max(0,Math.min(state.durationMs,state.endAt-Date.now()));if(!state.remainingMs)complete();else render();}
  function start(){
    if(state.status==='running')return;
    if(state.status==='idle'||state.status==='completed'){state.durationMs=selected*60000;state.remainingMs=state.durationMs;state.intention=intention?intention.value.trim().slice(0,100):'';}
    else if(intention)state.intention=intention.value.trim().slice(0,100);
    state.status='running';state.endAt=Date.now()+state.remainingMs;save();stopTicker();ticker=setInterval(tick,250);render();
  }
  function pause(){if(state.status!=='running')return;state.remainingMs=Math.max(0,state.endAt-Date.now());state.status='paused';state.endAt=null;stopTicker();save();render();}
  function reset(){stopTicker();state={status:'idle',durationMs:selected*60000,remainingMs:selected*60000,endAt:null,intention:intention?intention.value.trim().slice(0,100):''};save();render();}
  options.forEach(b=>b.addEventListener('click',()=>{const n=Number(b.dataset.minutes);if(!presets.includes(n)||state.status==='running'||state.status==='paused')return;selected=n;reset();}));
  if(startBtn)startBtn.addEventListener('click',start);
  if(pauseBtn)pauseBtn.addEventListener('click',pause);
  if(resetBtn)resetBtn.addEventListener('click',reset);
  if(intention)intention.addEventListener('input',()=>{if(state.status==='idle'||state.status==='completed'){state.intention=intention.value.trim().slice(0,100);save();}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.status==='running')tick();});
  window.addEventListener('beforeunload',save);
  restore();save();if(state.status==='running')ticker=setInterval(tick,250);render();
})();