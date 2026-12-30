/* Date-keyed rolling prayer record. Keeps legacy state untouched and a verified backup. */
(function(g){'use strict';var A=g.APL;if(!A)return;
var KEY='apl.track.v2',OLD='apl.track.state',BAK='apl.track.backup.v1';
function todayIso(){return (typeof APL!=='undefined'&&APL.today)?APL.today():date(new Date());}
function date(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function parse(s){var a=s.split('-');return new Date(+a[0],+a[1]-1,+a[2],12,0,0);}
function plus(s,n){var d=parse(s);d.setDate(d.getDate()+n);return date(d);}
function valid(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&date(parse(s))===s;}
function save(s){var raw=JSON.stringify(s);g.localStorage.setItem(KEY,raw);if(g.localStorage.getItem(KEY)!==raw)throw Error('storage verification failed');}
/* A damaged v2 record is kept under apl.track.corrupt.<time> (never deleted), then rebuilt from the legacy backup or started empty.
   On a full/blocked store the copy cannot be kept: the rebuild still happens and recovered='unkept' tells the caller. */
var CORRUPT_KEEP=3;
/* keep only the newest 3 damaged copies (same rule as qada); the copy just saved is the newest, so it always stays */
function pruneCorrupt(){var ls=g.localStorage,pre='apl.track.corrupt.',ks=[],i,k;try{for(i=0;i<ls.length;i++){k=ls.key(i);if(k&&k.indexOf(pre)===0)ks.push(k);}ks.sort(function(a,b){return(parseInt(a.slice(pre.length),10)||0)-(parseInt(b.slice(pre.length),10)||0);});while(ks.length>CORRUPT_KEEP)ls.removeItem(ks.shift());}catch(e){}}
function quarantine(raw){var k='apl.track.corrupt.'+Date.now();g.localStorage.setItem(k,raw);if(g.localStorage.getItem(k)!==raw)throw Error('could not keep damaged record');A.trackStore.recovered=k;pruneCorrupt();}
function quarantineSafe(raw){try{quarantine(raw);}catch(e){A.trackStore.recovered='unkept';}}
function okRec(s){if(!s||s.version!==2||!s.days||typeof s.days!=='object'||Array.isArray(s.days))return false;if(!Array.isArray(s.certificates))return false;if(s.anchor!==undefined&&!valid(s.anchor))return false;if(s.cutoff!==undefined&&!valid(s.cutoff))return false;var d,p,r,v;for(d in s.days){if(!Object.prototype.hasOwnProperty.call(s.days,d))continue;if(!valid(d))return false;r=s.days[d];if(!r||typeof r!=='object'||Array.isArray(r))return false;for(p in r){if(!Object.prototype.hasOwnProperty.call(r,p))continue;if(!/^[0-4]$/.test(p))return false;v=r[p];if(!v||typeof v!=='object'||typeof v.done!=='boolean'||['unknown','solo','congregation','mosque'].indexOf(v.mode)<0)return false;}}
for(d=0;d<s.certificates.length;d++){v=s.certificates[d];if(!v||!valid(v.start)||!valid(v.end))return false;}return true;}
function putVerified(k,raw){g.localStorage.setItem(k,raw);if(g.localStorage.getItem(k)!==raw)throw Error('backup verification failed');}
function parseObj(raw){if(raw===null)return null;try{var o=JSON.parse(raw);return o&&typeof o==='object'&&!Array.isArray(o)?o:null;}catch(e){return null;}}
function load(){var rawV=g.localStorage.getItem(KEY),s=null;A.trackStore.skipped=0;
if(rawV!==null){s=parseObj(rawV);if(s&&s.version!==2&&typeof s.version==='number'&&s.version>2)throw Error('unknown tracking format');if(!okRec(s)){quarantineSafe(rawV);s=null;}}
if(s)return s;
var raw=g.localStorage.getItem(OLD),old=null;
if(raw!==null){if(g.localStorage.getItem(BAK)===null)putVerified(BAK,raw);else if(g.localStorage.getItem(BAK)!==raw){putVerified(BAK+'.'+Date.now(),raw);putVerified(BAK,raw);}old=parseObj(raw);}
/* the legacy key is missing or unreadable: use the verified backup of it if there is one */
if(!old){old=parseObj(g.localStorage.getItem(BAK));}
s={version:2,days:{},certificates:[],legacyFinished:old&&old.finished||''};
/* Legacy cells that cannot be mapped (no valid start date, cell 40+, prayer 5+) are skipped, counted in trackStore.skipped; the original and its backup stay untouched. */
if(old){var okStart=old.start&&valid(old.start),good=0;for(var k in old.done){if(!Object.prototype.hasOwnProperty.call(old.done,k))continue;var m=/^(\d+)-([0-4])$/.exec(k);if(!okStart||!m||+m[1]>=40){A.trackStore.skipped++;continue;}var day=plus(old.start,+m[1]);if(!s.days[day])s.days[day]={};s.days[day][m[2]]={done:!!old.done[k],mode:'unknown'};if(old.done[k])good++;}
/* a legacy completion (all 200 ticked and a finish date) becomes a kept certificate */
if(okStart&&good===200&&old.finished&&valid(old.finished))s.certificates.push({start:old.start,end:old.finished,recorded:todayIso()});}
A.trackStore.migrated=!!old;save(s);return s;}
/* The 40 days are anchored: day 1 is the first recorded day (or today when nothing is recorded yet).
   Coming back after 4 or more days with no record starts a fresh 40 from the return day; old records stay saved.
   A completed window (200 prayers) never restarts by itself; the user can also restart from the menu. */
function diff(a,b){return Math.round((parse(b)-parse(a))/86400000);}
function deriveAnchor(s,today){var ks=recordedDates(s);if(!ks.length)return today;var min=s.cutoff&&s.cutoff>plus(today,-39)?s.cutoff:plus(today,-39),i;for(i=0;i<ks.length;i++){if(ks[i]>=min&&ks[i]<=today)return ks[i];}return today;}
    /* v8.9.378 (inventory, main): lastRecord had no caller and no reference anywhere - removed. */
function recordedDates(s){var ks=[],d,r,p,has;for(d in s.days){if(!Object.prototype.hasOwnProperty.call(s.days,d))continue;r=s.days[d];has=false;for(p in r){if(Object.prototype.hasOwnProperty.call(r,p)){has=true;break;}}if(has)ks.push(d);}ks.sort();return ks;}
function view(today){today=today||todayIso();var s=load(),start=s.anchor,changed=false,i,d,p,r,key,v;
var ks=recordedDates(s),last=ks.length?ks[ks.length-1]:null,done0=0;
/* a device clock that runs behind the newest saved record (e.g. reset to 2020) must not move the anchor or the cutoff on disk:
   when the clock is right again the saved window and its counts are still there. The view is built, nothing is written. */
var skew=!!(last&&today<last);
if(!valid(start||'')){start=deriveAnchor(s,today);changed=true;}
if(start>today&&!skew){start=today;changed=true;}
for(i=0;i<40;i++){r=s.days[plus(start,i)]||{};for(p=0;p<5;p++)if(r[p]&&r[p].done)done0++;}
if(done0<200&&!skew){
if(!last){if(start!==today){start=today;changed=true;}}
else if(diff(last,today)>=4){if(start!==today){start=today;s.cutoff=today;changed=true;}}
/* an expired incomplete window must not leave the table stuck on day 40
   while new records fall outside it - if the 40 are over and records keep coming, a fresh 40 starts from today */
else if(diff(start,today)>=40){if(start!==today){start=today;s.cutoff=today;changed=true;}}
else{var floor=s.cutoff&&s.cutoff>plus(today,-39)?s.cutoff:plus(today,-39);var cur=start;for(i=ks.length-1;i>=0;i--){if(ks[i]>=cur)continue;if(diff(ks[i],cur)<=3&&ks[i]>=floor)cur=ks[i];else break;}if(cur!==start){start=cur;changed=true;}}
}
if(changed&&!skew){s.anchor=start;try{save(s);}catch(eS){}}
var out={start:start,end:plus(start,39),done:{},modes:{},count:0,todayIdx:diff(start,today),missed:0};
for(d=0;d<40;d++){key=plus(start,d);r=s.days[key]||{};for(p=0;p<5;p++){v=r[p];var id=d+'-'+p;out.done[id]=!!(v&&v.done);out.modes[id]=v&&v.mode||'unknown';if(out.done[id])out.count++;}}
var elapsed=out.todayIdx<0?0:Math.min(out.todayIdx,39)+1;out.missed=elapsed*5-out.count;
out.finished=out.count===200?today:'';return out;}
function restart(today){today=today||todayIso();var s=load();s.anchor=today;s.cutoff=today;save(s);return view(today);}
function record(day,p,on,mode){if(!valid(day)||day>todayIso()||p!==Math.floor(p)||!(p>=0&&p<=4)||(mode!==undefined&&['unknown','solo','congregation','mosque'].indexOf(mode)<0))throw Error('invalid prayer record');var s=load();if(!s.days[day])s.days[day]={};var prev=s.days[day][p]||{};s.days[day][p]={done:!!on,mode:mode||prev.mode||'unknown'};save(s);return s;}
function allToday(mode,today){if(['solo','congregation','mosque'].indexOf(mode)<0)throw Error('invalid mode');today=today||todayIso();var s=load();if(!s.days[today])s.days[today]={};for(var p=0;p<5;p++){var prev=s.days[today][p];if(!prev||!prev.done)s.days[today][p]={done:true,mode:mode};}save(s);return s;}
function certificate(today){today=today||todayIso();var v=view(today);if(v.count!==200)return false;var s=load();if(!s.certificates.some(function(c){return c.start===v.start;})){s.certificates.push({start:v.start,end:today,recorded:todayIso()});if(s.certificates.length>100)s.certificates=s.certificates.slice(-100);save(s);}return true;}
function latestCertificate(){var c=load().certificates;return c.length?c[c.length-1]:null;}
A.trackStore={latestCertificate:latestCertificate,load:load,view:view,restart:restart,record:record,allToday:allToday,certificate:certificate,plus:plus,date:date,key:KEY};
}(window));
