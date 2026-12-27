/* PRAXI ARCADE: offline crossword-style Word Scramble */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);},CORE=window.PraxiScramble,ROUND_SIZE=10;
var difficulty='easy',theme='meadow',settingsReturn=false,boards=[],boardIndex=0,selected=0,found=0,score=0,finished=false,selectedAt=0,roundUsedHint=false,roundHadMistake=false,roundHadSkip=false;var scrambleHintTimer=null;
var SOAR_IMAGE=(window.PRAXI_SOAR_IMAGE||'assets/soar.png'),SOAR_FALLBACK='assets/praxi-closeup.png',SCRAMBLE_IMAGE=window.PRAXI_SCRAMBLE_IMAGE||'';
function goTo(name){if(typeof window.PraxiNav==='function')window.PraxiNav(name);else{document.querySelectorAll('.app-page').forEach(function(p){p.classList.remove('active');});var p=$('page-'+name);if(p)p.classList.add('active');}}
function nav(label){document.querySelectorAll('.nav-item').forEach(function(b){var s=b.querySelector('span:last-child');b.classList.toggle('active',!!s&&s.textContent.trim()===label);});}
function stats(){try{return window.PraxiStore.getArcadeStats();}catch(e){return{bestScore:0,roundsPlayed:0,bestAccuracy:0};}}
function saveStats(v){try{window.PraxiStore.saveArcadeStats(v);}catch(e){}}
function updateBest(){var e=$('arcade-scramble-best');if(!e)return;var s=stats();e.textContent=s.roundsPlayed?'Best score: '+s.bestScore+' · '+s.roundsPlayed+' rounds':'No rounds played yet';}
var WORD_SCRAMBLE_ACHIEVEMENTS=[
 {id:'wordsmith',name:'Wordsmith',requirement:'Solve every word in your first puzzle.',reward:5},
 {id:'quickThinker',name:'Quick Thinker',requirement:'Solve a selected word within 10 seconds.',reward:5},
 {id:'sharpMind',name:'Sharp Mind',requirement:'Complete a full 10-puzzle round without using hints.',reward:15},
 {id:'flawlessVocabulary',name:'Flawless Vocabulary',requirement:'Complete a full round without an incorrect answer or skipped word.',reward:20},
 {id:'masterOfWords',name:'Master of Words',requirement:'Complete a full 10-puzzle round on Hard difficulty.',reward:25},
 {id:'fastFingers',name:'Fast Fingers',requirement:'Solve 10 different words within 10 seconds each.',reward:20},
 {id:'puzzleVeteran',name:'Puzzle Veteran',requirement:'Complete 25 crossword puzzles.',reward:25},
 {id:'crosswordScholar',name:'Crossword Scholar',requirement:'Complete 100 crossword puzzles.',reward:60},
 {id:'hardModeAce',name:'Hard Mode Ace',requirement:'Complete five full rounds on Hard difficulty.',reward:35},
 {id:'hardcoreSolver',name:'Hardcore Solver',requirement:'Complete 20 full Hard rounds.',reward:80},
 {id:'hintlessHero',name:'Hintless Hero',requirement:'Complete three full rounds without using a hint.',reward:30},
 {id:'pureLogic',name:'Pure Logic',requirement:'Complete 10 full rounds without using a hint.',reward:60},
 {id:'flawlessStreak',name:'Flawless Streak',requirement:'Complete five full rounds with every answer correct.',reward:50},
 {id:'centuryClub',name:'Century Club',requirement:'Complete 100 full rounds of Word Scramble.',reward:100}
];
var COIN_REWARDS={easy:10,medium:20,hard:35};
function getScrambleProgress(){try{return window.PraxiStore.getWordScrambleProgress();}catch(e){return{achievements:{},puzzlesCompleted:0,roundsCompleted:0,levelsCompleted:{easy:0,medium:0,hard:0}};}}
function saveScrambleProgress(patch){try{return window.PraxiStore.saveWordScrambleProgress(patch);}catch(e){return getScrambleProgress();}}
function updateCoinDisplays(){var balance=0;try{balance=window.PraxiStore.getArcadeStats().coins||0;}catch(e){}['arcade-coin-balance','scramble-coin-balance','memory-match-coin-balance'].forEach(function(id){var el=$(id);if(el)el.textContent=Number(balance).toLocaleString();});}
function applyWordScrambleTheme(value){var allowed=['midnight','meadow','sunrise','violet'];theme=allowed.indexOf(value)>=0?value:'meadow';var root=$('page-word-scramble');if(root)root.dataset.boardTheme=theme;document.querySelectorAll('.scramble-theme[data-theme]').forEach(function(button){var active=button.dataset.theme===theme;button.classList.toggle('is-selected',active);button.setAttribute('aria-pressed',String(active));});}
function showArcadeRewardToast(amount,label){
 var toast=document.getElementById('arcade-reward-toast');
 if(!toast){toast=document.createElement('div');toast.id='arcade-reward-toast';toast.className='arcade-reward-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.appendChild(toast);}
 toast.textContent='✓ '+label+' · +'+amount+' Arcade coins';toast.classList.add('is-visible');
 if(showArcadeRewardToast.timer)window.clearTimeout(showArcadeRewardToast.timer);
 showArcadeRewardToast.timer=window.setTimeout(function(){toast.classList.remove('is-visible');},2600);
}
function renderWordScrambleAchievements(){
 var host=$('scramble-achievement-list');if(!host)return;
 var progress=getScrambleProgress(),unlocked=progress.achievements||{},claimed=progress.claimedAchievements||{};
 var count=WORD_SCRAMBLE_ACHIEVEMENTS.filter(function(item){return!!unlocked[item.id];}).length;
 host.innerHTML='<div class="scramble-achievements-summary"><strong>'+count+' of '+WORD_SCRAMBLE_ACHIEVEMENTS.length+' unlocked</strong><span>Claim each completed challenge to collect its coins.</span></div>'+
 WORD_SCRAMBLE_ACHIEVEMENTS.map(function(item){
  var earned=!!unlocked[item.id],paid=!!claimed[item.id];
  return '<article class="scramble-achievement-card'+(earned?' is-unlocked':' is-locked')+(paid?' is-claimed':'')+'"><div class="scramble-achievement-copy"><h3>'+item.name+'</h3><p>'+item.requirement+'</p><span class="scramble-achievement-status">'+(paid?'Claimed':earned?'Unlocked · ready to claim':'Locked')+'</span></div><div class="scramble-achievement-actions">'+(earned&&!paid?'<button class="scramble-achievement-claim" type="button" data-claim-scramble="'+item.id+'">Claim · '+item.reward+' 🪙</button>':'')+'<span class="scramble-achievement-mark" aria-label="'+(paid?'Claimed':earned?'Unlocked':'Locked')+'">'+(paid?'✓':earned?'★':'🔒')+'</span></div></article>';
 }).join('');
}
function unlockScrambleAchievement(id){
 var progress=getScrambleProgress(),achievements=Object.assign({},progress.achievements||{});
 if(achievements[id])return false;achievements[id]=true;saveScrambleProgress({achievements:achievements});renderWordScrambleAchievements();return true;
}
function claimScrambleAchievement(id){
 var item=WORD_SCRAMBLE_ACHIEVEMENTS.find(function(entry){return entry.id===id;});
 var progress=getScrambleProgress(),unlocked=Object.assign({},progress.achievements||{}),claimed=Object.assign({},progress.claimedAchievements||{});
 if(!item||!unlocked[id]||claimed[id])return;
 claimed[id]=true;saveScrambleProgress({claimedAchievements:claimed});
 try{window.PraxiStore.awardArcadeCoins(item.reward,'Word Scramble achievement: '+item.name,{game:'wordScramble',achievement:id});}catch(e){}
 updateCoinDisplays();renderWordScrambleAchievements();showArcadeRewardToast(item.reward,item.name+' claimed');
}
function showScrambleScreen(id){['scramble-menu','scramble-setup','scramble-achievements','scramble-play','scramble-results'].forEach(function(key){var el=$(key);if(el)el.hidden=key!==id;});}
function openScrambleMenu(){settingsReturn=false;showScrambleScreen('scramble-menu');startScrambleMusic();}
function openScrambleSettings(){settingsReturn=false;showScrambleScreen('scramble-setup');var heading=$('scramble-setup').querySelector('.scramble-challenge-heading h2');if(heading)heading.textContent='Game settings';$('scramble-begin').hidden=true;$('scramble-settings-back-menu').hidden=false;stopScrambleMusic();}
function openScrambleAchievements(){settingsReturn=false;showScrambleScreen('scramble-achievements');renderWordScrambleAchievements();stopScrambleMusic();}
function closeScrambleAchievements(){openScrambleMenu();}
function recordCompletedPuzzle(puzzle){if(!puzzle||!puzzle.words.every(function(word){return word.correct===true;}))return;var progress=getScrambleProgress(),completed=(progress.puzzlesCompleted||0)+1;saveScrambleProgress({puzzlesCompleted:completed});if(completed===1)unlockScrambleAchievement('wordsmith');if(completed>=25)unlockScrambleAchievement('puzzleVeteran');if(completed>=100)unlockScrambleAchievement('crosswordScholar');}
function wireArt(img,icon,src,fallback){if(!img)return;if(!src){img.hidden=true;if(icon)icon.hidden=false;return;}img.onerror=function(){img.onerror=null;if(fallback){img.src=fallback;}else{img.hidden=true;if(icon)icon.hidden=false;}};img.hidden=false;if(icon)icon.hidden=true;img.src=src;}
function getGameAudioContext(){
 var C=window.AudioContext||window.webkitAudioContext;
 if(!C)return null;
 if(!playGameSound.ctx)playGameSound.ctx=new C();
 return playGameSound.ctx;
}
function playGameSound(kind){
 try{
  var settings=window.PraxiStore&&typeof window.PraxiStore.getSettings==='function'?window.PraxiStore.getSettings():null;
  if(settings&&settings.scrambleSoundEnabled===false)return;
  var ctx=getGameAudioContext();if(!ctx)return;
  if(ctx.state==='suspended')ctx.resume().catch(function(){});
  var now=ctx.currentTime;
  var notes=kind==='tap'?[880]:kind==='level'?[523.25,659.25,783.99,1046.5]:kind==='complete'?[392,523.25,659.25,783.99,1046.5]:[659.25,783.99,987.77];
  var spacing=kind==='tap'?0:.085,duration=kind==='tap'?.095:.2,peak=kind==='tap'?.022:kind==='level'||kind==='complete'?.075:.045;
  notes.forEach(function(freq,i){
   var osc=ctx.createOscillator(),gain=ctx.createGain(),start=now+i*spacing;
   osc.type=kind==='tap'?'triangle':'sine';osc.frequency.value=freq;
   gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(peak,start+.012);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
   osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+duration+.01);
  });
 }catch(e){}
}

var scrambleMusic={
 enabled:true,timer:null,nextTime:0,step:0,bus:null,
 melody:[64,67,72,76,79,76,72,67,62,66,69,74,78,74,69,66,60,64,69,72,76,72,69,64,59,62,67,71,74,71,67,62],
 bass:[48,43,45,41],chords:[[60,64,67],[55,59,62],[57,60,64],[53,57,60]]
};
function midiFrequency(note){return 440*Math.pow(2,(note-69)/12);}
function playPianoNote(ctx,frequency,start,duration,velocity){
 var noteGain=ctx.createGain(),filter=ctx.createBiquadFilter();
 filter.type='lowpass';filter.frequency.setValueAtTime(3400,start);filter.Q.setValueAtTime(.35,start);
 noteGain.gain.setValueAtTime(.0001,start);
 noteGain.gain.exponentialRampToValueAtTime(Math.max(.0002,velocity),start+.018);
 noteGain.gain.exponentialRampToValueAtTime(Math.max(.00015,velocity*.42),start+.13);
 noteGain.gain.exponentialRampToValueAtTime(.0001,start+duration);
 filter.connect(noteGain);noteGain.connect(scrambleMusic.bus);
 [
  {ratio:1,level:1},
  {ratio:2,level:.17},
  {ratio:3,level:.055},
  {ratio:4,level:.018}
 ].forEach(function(partial){
  var osc=ctx.createOscillator(),partialGain=ctx.createGain();
  osc.type='sine';osc.frequency.setValueAtTime(frequency*partial.ratio,start);
  partialGain.gain.value=partial.level;
  osc.connect(partialGain);partialGain.connect(filter);
  osc.start(start);osc.stop(start+duration+.025);
 });
}
function scheduleScrambleMusic(){
 var ctx=getGameAudioContext();if(!ctx||!scrambleMusic.timer)return;
 var stepLength=60/92/2,horizon=ctx.currentTime+.24;
 while(scrambleMusic.nextTime<horizon){
  var index=scrambleMusic.step%32,bar=Math.floor(index/8),beat=index%8;
  playPianoNote(ctx,midiFrequency(scrambleMusic.melody[index]),scrambleMusic.nextTime,.29,.105);
  if(beat===0)playPianoNote(ctx,midiFrequency(scrambleMusic.bass[bar]),scrambleMusic.nextTime,.72,.036);
  if(beat===4)playPianoNote(ctx,midiFrequency(scrambleMusic.bass[bar]+7),scrambleMusic.nextTime,.48,.032);
  if(beat===2||beat===6){var chord=scrambleMusic.chords[bar];playPianoNote(ctx,midiFrequency(chord[(beat===2?1:2)]),scrambleMusic.nextTime,.38,.042);playPianoNote(ctx,midiFrequency(chord[0]+12),scrambleMusic.nextTime+.012,.32,.025);}
  scrambleMusic.nextTime+=stepLength;scrambleMusic.step++;
 }
}
function isWordScrambleActive(){
 var root=$('page-word-scramble');return !!(root&&root.classList.contains('active'));
}
function startScrambleMusic(){
 var settings=window.PraxiStore&&typeof window.PraxiStore.getSettings==='function'?window.PraxiStore.getSettings():null;
 scrambleMusic.enabled=!(settings&&settings.scrambleMusicEnabled===false);
 if(!scrambleMusic.enabled||!isWordScrambleActive()||document.hidden)return;
 var ctx=getGameAudioContext();if(!ctx)return;
 if(!scrambleMusic.bus){scrambleMusic.bus=ctx.createGain();scrambleMusic.bus.gain.value=0;scrambleMusic.bus.connect(ctx.destination);}
 function beginPlayback(){
  if(!scrambleMusic.enabled||!isWordScrambleActive()||document.hidden)return;
  var now=ctx.currentTime;
  scrambleMusic.bus.gain.cancelScheduledValues(now);
  scrambleMusic.bus.gain.setTargetAtTime(.94,now,.2);
  if(scrambleMusic.timer)return;
  scrambleMusic.nextTime=now+.12;scrambleMusic.step=0;
  scrambleMusic.timer=window.setInterval(scheduleScrambleMusic,90);
  scheduleScrambleMusic();
 }
 if(ctx.state==='suspended'){
  ctx.resume().then(beginPlayback).catch(function(){scrambleMusic.timer=null;});
  return;
 }
 beginPlayback();
}
function stopScrambleMusic(){
 if(scrambleMusic.timer){window.clearInterval(scrambleMusic.timer);scrambleMusic.timer=null;}
 if(scrambleMusic.bus&&playGameSound.ctx){
  var now=playGameSound.ctx.currentTime;
  scrambleMusic.bus.gain.cancelScheduledValues(now);
  scrambleMusic.bus.gain.setTargetAtTime(0,now,.12);
 }
}
function applyScrambleAudioSettings(settings){
 settings=settings||{};
 if(settings.scrambleMusicEnabled!==undefined)scrambleMusic.enabled=settings.scrambleMusicEnabled!==false;
 if(!scrambleMusic.enabled)stopScrambleMusic();
 else if(isWordScrambleActive())startScrambleMusic();
}
window.PraxiScrambleAudio={start:startScrambleMusic,stop:stopScrambleMusic,applySettings:applyScrambleAudioSettings};
window.addEventListener('praxi:audio-settings-changed',function(event){
 applyScrambleAudioSettings(event.detail||{});
});
document.addEventListener('visibilitychange',function(){
 if(document.hidden)stopScrambleMusic();
 else if(isWordScrambleActive())startScrambleMusic();
});
document.addEventListener('pointerdown',function(){
 if(isWordScrambleActive()&&scrambleMusic.enabled&&!scrambleMusic.timer)startScrambleMusic();
},true);
function syncScrambleAudioControls(settings){settings=settings||{};var sound=settings.scrambleSoundEnabled!==false,music=settings.scrambleMusicEnabled!==false;[['scramble-sound-toggle',sound],['scramble-music-toggle',music]].forEach(function(pair){var button=$(pair[0]);if(!button)return;button.setAttribute('aria-pressed',String(pair[1]));var state=button.querySelector('.scramble-audio-state');if(state)state.textContent=pair[1]?'ON':'OFF';});}
function toggleScrambleAudio(key){if(!window.PraxiStore||typeof window.PraxiStore.getSettings!=='function'||typeof window.PraxiStore.saveSettings!=='function')return;var current=window.PraxiStore.getSettings()||{},next={};next[key]=current[key]===false;var saved=window.PraxiStore.saveSettings(next)||Object.assign({},current,next);syncScrambleAudioControls(saved);if(key==='scrambleMusicEnabled')applyScrambleAudioSettings(saved);try{window.dispatchEvent(new CustomEvent('praxi:audio-settings-changed',{detail:saved}));}catch(e){}}
function setHintButtonLabel(label){var button=$('scramble-hint-button');if(button){button.setAttribute('aria-label',label);button.title=label;}}
function feedback(t,k){var e=$('scramble-feedback');e.textContent=t||'';e.className='scramble-feedback'+(k?' scramble-feedback-'+k:'');var m=$('scramble-mascot');if(m)m.src=k==='correct'?'assets/praxi-happy.png':k==='incorrect'?'assets/praxi-worried.png':'assets/praxi-closeup.png';}
function pool(){var b=window.PraxiWordBank||[];return CORE.ensureBank(b).filter(function(w){var n=w.answer.length;return difficulty==='easy'?n>=3&&n<=6:difficulty==='medium'?n>=6&&n<=9:n>=9&&n<=13;});}
function makeBoard(words){
 var size=17,mid=8,placed=[],solution=Array.from({length:size},function(){return Array(size).fill(null);});
 var candidates=words.slice().sort(function(){return Math.random()-.5;});
 function canPlace(entry,dir,row,col){
  var overlaps=0,cells=[];
  for(var i=0;i<entry.answer.length;i++){
   var r=row+(dir==='down'?i:0),c=col+(dir==='across'?i:0);
   if(r<0||c<0||r>=size||c>=size)return null;
   var old=solution[r][c],ch=entry.answer.charAt(i);
   if(old!==null&&old!==ch)return null;
   if(old!==null)overlaps++;
   cells.push([r,c]);
  }
  if(!overlaps)return null;
  return cells;
 }
 if(!candidates.length)return null;
 var first=candidates.shift(),firstCol=Math.max(0,Math.floor((size-first.answer.length)/2));
 for(var i=0;i<first.answer.length;i++)solution[mid][firstCol+i]=first.answer.charAt(i);
 placed.push({entry:first,dir:'across',row:mid,col:firstCol,cells:[]});
 while(placed.length<7&&candidates.length){
  var chosen=-1,proposal=null;
  for(var ci=0;ci<candidates.length&&!proposal;ci++){
   var entry=candidates[ci];
   for(var pi=0;pi<placed.length&&!proposal;pi++){
    var base=placed[pi],dir=base.dir==='across'?'down':'across';
    for(var bi=0;bi<base.entry.answer.length&&!proposal;bi++){
     var ch=base.entry.answer.charAt(bi);
     for(var ni=0;ni<entry.answer.length;ni++){
      if(entry.answer.charAt(ni)!==ch)continue;
      var row=base.row+(base.dir==='down'?bi:0)-(dir==='down'?ni:0);
      var col=base.col+(base.dir==='across'?bi:0)-(dir==='across'?ni:0);
      var cells=canPlace(entry,dir,row,col);
      if(cells){chosen=ci;proposal={entry:entry,dir:dir,row:row,col:col,cells:cells};break;}
     }
    }
   }
  }
  if(!proposal)break;
  candidates.splice(chosen,1);
  proposal.cells=proposal.cells||[];
  for(var wi=0;wi<proposal.entry.answer.length;wi++){
   var rr=proposal.row+(proposal.dir==='down'?wi:0),cc=proposal.col+(proposal.dir==='across'?wi:0);
   solution[rr][cc]=proposal.entry.answer.charAt(wi);
  }
  placed.push(proposal);
 }
 if(placed.length<5)return null;
 var usage=Array.from({length:size},function(){return Array(size).fill(0);});
 placed.forEach(function(w){w.cells=[];for(var i=0;i<w.entry.answer.length;i++){var r=w.row+(w.dir==='down'?i:0),c=w.col+(w.dir==='across'?i:0);w.cells.push([r,c]);usage[r][c]++;}});
 var grid=Array.from({length:size},function(){return Array(size).fill(null);});
 placed.forEach(function(w){
  var fixed={};w.cells.forEach(function(cell,i){if(usage[cell[0]][cell[1]]>1)fixed[i]=true;});
  var chars=w.entry.answer.split(''),free=[];
  chars.forEach(function(ch,i){if(!fixed[i])free.push(ch);});
  for(var i=free.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=free[i];free[i]=free[j];free[j]=t;}
  var cursor=0,display=chars.map(function(ch,i){return fixed[i]?ch:free[cursor++];}).join('');
  w.scrambled=display;w.found=false;w.hintUsed=false;w.correct=false;
  w.cells.forEach(function(cell,i){grid[cell[0]][cell[1]]=display.charAt(i);});
 });
 var minR=size,minC=size,maxR=-1,maxC=-1;grid.forEach(function(row,r){row.forEach(function(ch,c){if(ch!==null){minR=Math.min(minR,r);minC=Math.min(minC,c);maxR=Math.max(maxR,r);maxC=Math.max(maxC,c);}});});var cropped=grid.slice(minR,maxR+1).map(function(row){return row.slice(minC,maxC+1);});placed.forEach(function(w){w.cells=w.cells.map(function(cell){return[cell[0]-minR,cell[1]-minC];});});return{grid:cropped,words:placed};
}
function shuffleAt(word,fixed){var chars=word.split(''),anchor=chars[fixed];chars.splice(fixed,1);for(var i=chars.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=chars[i];chars[i]=chars[j];chars[j]=t;}chars.splice(fixed,0,anchor);var result=chars.join('');if(result===word&&chars.length>2){var left=-1,right=-1;for(var a=0;a<chars.length&&left<0;a++){if(a===fixed)continue;for(var b=a+1;b<chars.length;b++){if(b!==fixed&&chars[a]!==chars[b]){left=a;right=b;break;}}}if(left>=0){var t=chars[left];chars[left]=chars[right];chars[right]=t;result=chars.join('');}}return result;}
function current(){return boards[boardIndex];}
function displayLetter(p,r,c){for(var i=0;i<p.words.length;i++){var w=p.words[i];if(w.found){var at=w.cells.findIndex(function(x){return x[0]===r&&x[1]===c;});if(at>=0)return w.entry.answer.charAt(at);}}return p.grid[r][c]||'';}
function render(){var p=current();if(!p){finish();return;}selected=p.words.findIndex(function(w){return!w.found;});if(selected<0)selected=0;var board=$('scramble-crossword');board.innerHTML='';
board.style.gridTemplateColumns='repeat('+p.grid[0].length+', minmax(0,1fr))';board.style.gridTemplateRows='repeat('+p.grid.length+', minmax(0,1fr))';board.style.aspectRatio=p.grid[0].length+'/'+p.grid.length;p.grid.forEach(function(row,r){row.forEach(function(ch,c){var cell=document.createElement('button');cell.type='button';cell.className='crossword-cell'+(ch?' is-letter':' is-empty');cell.disabled=!ch;if(ch){cell.textContent=displayLetter(p,r,c);cell.style.setProperty('--tile-index',String(Array.from(board.children).filter(function(x){return x.classList.contains('is-letter');}).length));cell.classList.add('tile-enter');cell.setAttribute('aria-label','Scrambled letter '+cell.textContent);cell.addEventListener('click',function(){var i=p.words.findIndex(function(w){return!w.found&&w.cells.some(function(x){return x[0]===r&&x[1]===c;});});if(i>=0)select(i);});}board.appendChild(cell);});});
$('scramble-progress').textContent='Puzzle '+(boardIndex+1)+' of '+boards.length;$('scramble-score-label').textContent=score+' pts';$('scramble-progress-fill').style.width=((boardIndex+1)/boards.length*100)+'%';$('scramble-active-difficulty').textContent='LEVEL 1 · '+difficulty.toUpperCase();$('scramble-round-label').textContent='ROUND '+(boardIndex+1)+' OF '+boards.length;$('scramble-board-category').textContent='';$('scramble-words-left').textContent=p.words.filter(function(w){return!w.found;}).length+' remaining';hideScrambleHint();$('scramble-answer').hidden=true;$('scramble-next').hidden=true;$('scramble-input').value='';$('scramble-input').disabled=false;$('scramble-submit').disabled=false;$('scramble-hint-button').disabled=false;$('scramble-skip').disabled=false;feedback('','');select(selected);}
function paint(){var p=current(),board=$('scramble-crossword'),width=p.grid[0].length;Array.from(board.children).forEach(function(cell,n){var r=Math.floor(n/width),c=n%width;cell.classList.remove('is-active','is-found');cell.textContent=displayLetter(p,r,c);p.words.forEach(function(w,i){if(w.cells.some(function(x){return x[0]===r&&x[1]===c;})){if(w.found)cell.classList.add('is-found');if(i===selected&&!w.found)cell.classList.add('is-active');}});});}
function select(i){var p=current(),w=p&&p.words[i];if(!w||w.found)return;selected=i;selectedAt=Date.now();$('scramble-input').value='';$('scramble-hint').hidden=true;setHintButtonLabel('Show hint');$('scramble-answer').hidden=true;$('scramble-input').disabled=false;$('scramble-submit').disabled=false;$('scramble-hint-button').disabled=false;$('scramble-skip').disabled=false;paint();}
var SCRAMBLE_SAVE_KEY='praxi.wordScramble.savedGame';
function readSavedScrambleGame(){try{var value=JSON.parse(localStorage.getItem(SCRAMBLE_SAVE_KEY)||'null');return value&&value.version===1&&Array.isArray(value.boards)&&value.boards.length&&value.boardIndex>=0&&value.boardIndex<value.boards.length?value:null;}catch(e){return null;}}
function clearSavedScrambleGame(){try{localStorage.removeItem(SCRAMBLE_SAVE_KEY);}catch(e){}}
function saveCurrentScrambleGame(){try{localStorage.setItem(SCRAMBLE_SAVE_KEY,JSON.stringify({version:1,difficulty:difficulty,boards:boards,boardIndex:boardIndex,selected:selected,found:found,score:score,roundUsedHint:roundUsedHint,roundHadMistake:roundHadMistake,roundHadSkip:roundHadSkip,input:$('scramble-input').value||''}));return true;}catch(e){return false;}}
function restoreScrambleGame(saved){if(!saved)return false;difficulty=['easy','medium','hard'].indexOf(saved.difficulty)>=0?saved.difficulty:'easy';boards=saved.boards;boardIndex=saved.boardIndex;found=Number(saved.found)||0;score=Number(saved.score)||0;finished=false;roundUsedHint=!!saved.roundUsedHint;roundHadMistake=!!saved.roundHadMistake;roundHadSkip=!!saved.roundHadSkip;selected=Number(saved.selected)||0;selectedAt=Date.now();settingsReturn=false;$('scramble-menu').hidden=true;$('scramble-setup').hidden=true;$('scramble-results').hidden=true;$('scramble-achievements').hidden=true;$('scramble-play').hidden=false;$('scramble-begin').hidden=false;$('scramble-settings-back-menu').hidden=true;render();var p=current();if(p&&p.words.every(function(w){return w.found;})){$('scramble-next').hidden=false;$('scramble-input').disabled=true;$('scramble-submit').disabled=true;$('scramble-hint-button').disabled=true;$('scramble-skip').disabled=true;}else if(p&&p.words[selected]&&!p.words[selected].found){select(selected);} $('scramble-input').value=String(saved.input||'');var play=$('scramble-play');play.classList.remove('screen-enter');void play.offsetWidth;play.classList.add('screen-enter');return true;}
function start(){if(settingsReturn){settingsReturn=false;$('scramble-setup').hidden=true;$('scramble-play').hidden=false;$('scramble-begin').hidden=false;$('scramble-settings-back-menu').hidden=true;return;}var saved=readSavedScrambleGame();if(saved){if(window.confirm('A saved Word Scramble game was found. Would you like to continue where you left off?')){if(restoreScrambleGame(saved))return;}clearSavedScrambleGame();}var words=pool();if(words.length<2){feedback('Not enough words for this level yet. Choose another difficulty.','incorrect');return;}boards=[];for(var i=0;i<ROUND_SIZE;i++){var p=makeBoard(words);if(p)boards.push(p);}if(!boards.length){feedback('Could not prepare a connected board. Try another level.','incorrect');return;}boardIndex=0;found=0;score=0;finished=false;selectedAt=Date.now();roundUsedHint=false;roundHadMistake=false;roundHadSkip=false;$('scramble-menu').hidden=true;$('scramble-setup').hidden=true;$('scramble-results').hidden=true;$('scramble-achievements').hidden=true;$('scramble-play').hidden=false;$('scramble-begin').hidden=false;$('scramble-settings-back-menu').hidden=true;render();var play=$('scramble-play');play.classList.remove('screen-enter');void play.offsetWidth;play.classList.add('screen-enter');}
function submit(){var p=current(),w=p&&p.words[selected];if(!w||w.found)return;var v=$('scramble-input').value.trim().toUpperCase().replace(/\s+/g,'');if(v===w.entry.answer){playGameSound('correct');w.found=true;w.correct=true;found++;if(selectedAt&&Date.now()-selectedAt<=10000){var quick=getScrambleProgress(),quickSolves=(quick.quickSolves||0)+1;saveScrambleProgress({quickSolves:quickSolves});unlockScrambleAchievement('quickThinker');if(quickSolves>=10)unlockScrambleAchievement('fastFingers');}score+=w.hintUsed?5:10;$('scramble-input').disabled=true;$('scramble-submit').disabled=true;$('scramble-hint-button').disabled=true;$('scramble-skip').disabled=true;feedback('✓ Correct! '+(w.hintUsed?5:10)+' points.','correct');$('scramble-score-label').textContent=score+' pts';var board=$('scramble-crossword');board.classList.remove('word-solved-pop');void board.offsetWidth;board.classList.add('word-solved-pop');paint();var left=p.words.filter(function(x){return!x.found;});$('scramble-words-left').textContent=left.length+' words to find';if(left.length===0)playGameSound('level');$('scramble-next').hidden=false;$('scramble-next').setAttribute('aria-label','Next');$('scramble-next').title='Next';$('scramble-next-label').textContent='NEXT';}else{roundHadMistake=true;feedback('Not quite. Check the selected path and try again.','incorrect');var entry=$('scramble-entry-row');entry.classList.remove('answer-shake');void entry.offsetWidth;entry.classList.add('answer-shake');$('scramble-input').focus();$('scramble-input').select();}}
function shuffleSelected(){var p=current(),w=p&&p.words[selected];if(!w||w.found)return;var fixed={},positions=w.cells.map(function(cell,i){for(var wi=0;wi<p.words.length;wi++){if(wi!==selected&&p.words[wi].found&&p.words[wi].cells.some(function(x){return x[0]===cell[0]&&x[1]===cell[1];})){fixed[i]=true;break;}if(wi!==selected&&p.words[wi].cells.some(function(x){return x[0]===cell[0]&&x[1]===cell[1];}))fixed[i]=true;}return cell;});var chars=positions.map(function(cell){return p.grid[cell[0]][cell[1]];});var movable=[];chars.forEach(function(ch,i){if(!fixed[i])movable.push(i);});if(movable.length<2){feedback('These letters cannot be rearranged any further.','');return;}var original=chars.join(''),answer=w.entry.answer,candidate=original;for(var attempt=0;attempt<24&&(candidate===original||candidate===answer);attempt++){var values=movable.map(function(i){return chars[i];});for(var k=values.length-1;k>0;k--){var n=Math.floor(Math.random()*(k+1)),tmp=values[k];values[k]=values[n];values[n]=tmp;}var trial=chars.slice();movable.forEach(function(i,k){trial[i]=values[k];});candidate=trial.join('');}if(candidate===original||candidate===answer){var swapped=false;for(var a=0;a<movable.length&&!swapped;a++){for(var b=a+1;b<movable.length;b++){var ia=movable[a],ib=movable[b];if(chars[ia]!==chars[ib]){var trial=chars.slice(),tmp=trial[ia];trial[ia]=trial[ib];trial[ib]=tmp;var value=trial.join('');if(value!==answer&&value!==original){candidate=value;swapped=true;break;}}}}}if(candidate===original||candidate===answer){feedback('No different incorrect arrangement is available for this word.','');return;}movable.forEach(function(i){p.grid[positions[i][0]][positions[i][1]]=candidate.charAt(i);});w.scrambled=candidate;var board=$('scramble-crossword');board.classList.remove('word-scramble-shuffle');void board.offsetWidth;board.classList.add('word-scramble-shuffle');paint();feedback('Letters shuffled. Your score is unchanged.','');$('scramble-input').value='';$('scramble-input').focus();}
function hideScrambleHint(){if(scrambleHintTimer){window.clearTimeout(scrambleHintTimer);scrambleHintTimer=null;}var hintEl=$('scramble-hint');if(hintEl)hintEl.hidden=true;setHintButtonLabel('Show hint');}
function positionScrambleHint(){var hintEl=$('scramble-hint'),anchor=$('scramble-answer-label');if(!hintEl||!anchor)return;var anchorRect=anchor.getBoundingClientRect();var hintHeight=hintEl.getBoundingClientRect().height;var top=Math.max(12,anchorRect.top-hintHeight-10);hintEl.style.top=Math.round(top)+'px';}
function hint(){var p=current(),w=p&&p.words[selected];if(!w||w.found)return;roundUsedHint=true;w.hintUsed=true;var hintEl=$('scramble-hint');hintEl.textContent=w.entry.hint;hintEl.hidden=false;setHintButtonLabel('Hint shown');if(scrambleHintTimer)window.clearTimeout(scrambleHintTimer);window.requestAnimationFrame(positionScrambleHint);scrambleHintTimer=window.setTimeout(hideScrambleHint,5000);}
function skip(){var w=current().words[selected];if(!w||w.found)return;roundHadSkip=true;w.correct=false;w.found=true;$('scramble-answer').textContent='Answer: '+w.entry.answer;$('scramble-answer').hidden=false;feedback('Word skipped. Keep going!','');$('scramble-input').disabled=true;$('scramble-submit').disabled=true;$('scramble-hint-button').disabled=true;$('scramble-skip').disabled=true;paint();$('scramble-next').hidden=false;var allDone=current().words.every(function(x){return x.found;});if(allDone)playGameSound('level');$('scramble-next').setAttribute('aria-label','Next');$('scramble-next').title='Next';$('scramble-next-label').textContent='NEXT';$('scramble-words-left').textContent=current().words.filter(function(x){return!x.found;}).length+' words to find';}
function next(){var p=current();if(p.words.every(function(w){return w.found;})){recordCompletedPuzzle(p);boardIndex++;if(boardIndex>=boards.length)finish();else{render();var play=$('scramble-play');play.classList.remove('screen-enter');void play.offsetWidth;play.classList.add('screen-enter');}}else{var i=p.words.findIndex(function(w){return!w.found;});if(i>=0)select(i);$('scramble-next').hidden=true;}}
function finish(){if(finished)return;finished=true;clearSavedScrambleGame();playGameSound('complete');$('scramble-play').hidden=true;$('scramble-results').hidden=false;var total=boards.reduce(function(n,p){return n+p.words.length;},0),acc=total?Math.round(found/total*100):0,old=stats(),best=Math.max(old.bestScore||0,score),allCorrect=boards.length===ROUND_SIZE&&boards.every(function(p){return p.words.every(function(w){return w.correct===true;});}),reward=boards.length===ROUND_SIZE?(COIN_REWARDS[difficulty]||10):0;saveStats({bestScore:best,roundsPlayed:(old.roundsPlayed||0)+1,bestAccuracy:Math.max(old.bestAccuracy||0,acc),lastPlayedAt:Date.now()});var progress=getScrambleProgress();if(boards.length===ROUND_SIZE){var levels=Object.assign({easy:0,medium:0,hard:0},progress.levelsCompleted||{}),rounds=(progress.roundsCompleted||0)+1,hardRounds=(progress.hardRounds||0)+(difficulty==='hard'?1:0),perfectRounds=(progress.perfectRounds||0)+(allCorrect&&!roundHadMistake&&!roundHadSkip?1:0),noHintRounds=(progress.noHintRounds||0)+(!roundUsedHint?1:0);saveScrambleProgress({roundsCompleted:rounds,levelsCompleted:(levels[difficulty]=(levels[difficulty]||0)+1,levels),hardRounds:hardRounds,perfectRounds:perfectRounds,noHintRounds:noHintRounds});if(rounds>=100)unlockScrambleAchievement('centuryClub');if(hardRounds>=5)unlockScrambleAchievement('hardModeAce');if(hardRounds>=20)unlockScrambleAchievement('hardcoreSolver');if(noHintRounds>=3)unlockScrambleAchievement('hintlessHero');if(noHintRounds>=10)unlockScrambleAchievement('pureLogic');if(perfectRounds>=5)unlockScrambleAchievement('flawlessStreak');}if(allCorrect&&!roundUsedHint)unlockScrambleAchievement('sharpMind');if(allCorrect&&!roundHadMistake&&!roundHadSkip)unlockScrambleAchievement('flawlessVocabulary');if(allCorrect&&difficulty==='hard')unlockScrambleAchievement('masterOfWords');if(reward>0){try{window.PraxiStore.awardArcadeCoins(reward,'Word Scramble level completed',{game:'wordScramble',difficulty:difficulty,round:progress.roundsCompleted});}catch(e){}}$('result-score').textContent=score;$('result-correct').textContent=found+' / '+total;$('result-accuracy').textContent=acc+'%';$('result-best').textContent=best;$('scramble-coin-reward').textContent=reward>0?'🪙 +'+reward+' Arcade coins earned':'A full level could not be prepared, so no coins were awarded.';$('scramble-result-title').textContent=acc===100?'Perfect connections!':acc>=70?'Brilliant solving!':acc>=40?'Keep connecting!':'Good practice!';updateBest();updateCoinDisplays();}
function open(){document.body.classList.add('word-scramble-immersive');goTo('word-scramble');nav('Games');showScrambleScreen('scramble-menu');$('scramble-begin').hidden=false;$('scramble-settings-back-menu').hidden=true;updateCoinDisplays();startScrambleMusic();}
function back(){var menu=$('scramble-menu'),play=$('scramble-play'),menuVisible=menu&&!menu.hidden,playVisible=play&&!play.hidden,activeRound=(playVisible||(settingsReturn&&boards.length>0&&!finished));if(activeRound){if(window.confirm('Would you like to save your current Word Scramble game before leaving?')){if(!saveCurrentScrambleGame())window.alert('Praxi could not save this game on this device.');}else{clearSavedScrambleGame();}settingsReturn=false;stopScrambleMusic();showScrambleScreen('scramble-menu');$('scramble-begin').hidden=false;$('scramble-settings-back-menu').hidden=true;return;}if(menuVisible){stopScrambleMusic();document.body.classList.remove('word-scramble-immersive');goTo('games');nav('Games');updateBest();return;}settingsReturn=false;showScrambleScreen('scramble-menu');$('scramble-begin').hidden=false;$('scramble-settings-back-menu').hidden=true;var heading=$('scramble-setup').querySelector('.scramble-challenge-heading h2');if(heading)heading.textContent='Choose your challenge';$('scramble-begin').textContent='Start puzzling →';startScrambleMusic();}
function boot(){var gameRoot=$('page-word-scramble');if(gameRoot){gameRoot.addEventListener('click',function(event){var button=event.target&&event.target.closest?event.target.closest('button'):null;if(!button||!gameRoot.contains(button)||button.disabled||button.hidden)return;playGameSound('tap');},true);if(typeof MutationObserver!=='undefined'){new MutationObserver(function(){if(isWordScrambleActive())startScrambleMusic();else stopScrambleMusic();}).observe(gameRoot,{attributes:true,attributeFilter:['class']});}}applyWordScrambleTheme(theme);wireArt($('soar-art'),$('soar-card-icon'),SOAR_IMAGE,SOAR_FALLBACK);$('start-word-scramble').addEventListener('click',open);$('word-scramble-back').addEventListener('click',back);$('scramble-menu-play').addEventListener('click',function(){start();});$('scramble-menu-settings').addEventListener('click',openScrambleSettings);$('scramble-open-achievements').addEventListener('click',openScrambleAchievements);$('scramble-achievement-list').addEventListener('click',function(event){var button=event.target.closest('[data-claim-scramble]');if(button)claimScrambleAchievement(button.dataset.claimScramble);});$('scramble-achievements-back').addEventListener('click',closeScrambleAchievements);$('scramble-settings-back-menu').addEventListener('click',openScrambleMenu);$('scramble-begin').addEventListener('click',function(){var h=$('scramble-setup').querySelector('.scramble-challenge-heading h2');if(settingsReturn){if(h)h.textContent='Choose your challenge';$('scramble-begin').textContent='Start puzzling →';}else if(h){h.textContent='Choose your challenge';}start();});$('scramble-settings').addEventListener('click',function(){settingsReturn=true;showScrambleScreen('scramble-setup');$('scramble-begin').hidden=false;$('scramble-settings-back-menu').hidden=true;var h=$('scramble-setup').querySelector('.scramble-challenge-heading h2');if(h)h.textContent='Game settings';$('scramble-begin').textContent='Resume game';});$('scramble-sound-toggle').addEventListener('click',function(){toggleScrambleAudio('scrambleSoundEnabled');});$('scramble-music-toggle').addEventListener('click',function(){toggleScrambleAudio('scrambleMusicEnabled');});
$('scramble-submit').addEventListener('click',submit);$('scramble-hint-button').addEventListener('click',hint);$('scramble-shuffle-button').addEventListener('click',shuffleSelected);$('scramble-skip').addEventListener('click',skip);$('scramble-next').addEventListener('click',next);$('scramble-replay').addEventListener('click',function(){$('scramble-setup').hidden=false;$('scramble-results').hidden=true;});$('scramble-results-back').addEventListener('click',function(){settingsReturn=false;showScrambleScreen('scramble-menu');startScrambleMusic();});$('scramble-input').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();submit();}});
document.querySelectorAll('[data-difficulty]').forEach(function(b){b.addEventListener('click',function(){difficulty=b.dataset.difficulty;document.querySelectorAll('[data-difficulty]').forEach(function(x){var a=x===b;x.classList.toggle('is-selected',a);x.setAttribute('aria-pressed',String(a));});});});
document.querySelectorAll('.scramble-theme[data-theme]').forEach(function(b){b.addEventListener('click',function(){applyWordScrambleTheme(b.dataset.theme);try{window.PraxiStore.saveSettings({wordScrambleTheme:theme});}catch(e){}});});
$('open-soar').addEventListener('click',function(){$('soar-modal').classList.remove('hidden');});$('soar-modal-dismiss').addEventListener('click',function(){$('soar-modal').classList.add('hidden');});$('soar-modal').addEventListener('click',function(e){if(e.target===$('soar-modal'))$('soar-modal').classList.add('hidden');});var soar=$('arcade-soar-card');if(soar)soar.addEventListener('click',function(e){if(!e.target.closest('button'))$('soar-modal').classList.remove('hidden');});if(window.PraxiStore&&window.PraxiStore.ready)window.PraxiStore.ready().then(function(){var settings=window.PraxiStore.getSettings?window.PraxiStore.getSettings():{};if(settings.wordScrambleTheme)applyWordScrambleTheme(settings.wordScrambleTheme);applyScrambleAudioSettings(settings);syncScrambleAudioControls(settings);updateBest();updateCoinDisplays();}).catch(updateBest);else updateBest();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();