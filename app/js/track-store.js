/* Date-keyed rolling prayer record. Keeps legacy state untouched and a verified backup. */
(function(g){'use strict';var A=g.APL;if(!A)return;
var KEY='apl.track.v2',OLD='apl.track.state',BAK='apl.track.backup.v1';
function date(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function parse(s){var a=s.split('-');return new Date(+a[0],+a[1]-1,+a[2]);}
function plus(s,n){var d=parse(s);d.setDate(d.getDate()+n);return date(d);}
function valid(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&date(parse(s))===s;}
function get(k){var v=g.localStorage.getItem(k);if(v===null)return null;var o;try{o=JSON.parse(v);}catch(e){return {corrupt:v};}if(o===null||typeof o!=='object'||Array.isArray(o))return {corrupt:v};return o;}
function save(s){var raw=JSON.stringify(s);g.localStorage.setItem(KEY,raw);if(g.localStorage.getItem(KEY)!==raw)throw Error('storage verification failed');}
/* A damaged v2 record is kept under apl.track.corrupt.<time> (never deleted), then rebuilt from the legacy backup or started empty. */
function quarantine(raw){var k='apl.track.corrupt.'+Date.now();g.localStorage.setItem(k,raw);if(g.localStorage.getItem(k)!==raw)throw Error('could not keep damaged record');A.trackStore.recovered=k;}
function load(){var s=get(KEY),bad=false;if(s&&s.corrupt!==undefined){quarantine(s.corrupt);bad=true;s=null;}
if(s){if(s.version!==2||!s.days||typeof s.days!=='object'||s.days.length!==undefined)throw Error('unknown tracking format');if(!Array.isArray(s.certificates))s.certificates=[];return s;}
var raw=g.localStorage.getItem(OLD),old=null;A.trackStore.skipped=0;if(raw!==null){if(g.localStorage.getItem(BAK)===null)g.localStorage.setItem(BAK,raw);else if(g.localStorage.getItem(BAK)!==raw){var bk=BAK+'.'+Date.now();g.localStorage.setItem(bk,raw);}try{old=JSON.parse(raw);}catch(e){old=null;}}
s={version:2,days:{},certificates:[],legacyFinished:old&&old.finished||''};
/* Legacy cells that cannot be mapped (no valid start date, cell 40+, prayer 5+) are skipped, counted in trackStore.skipped; the original and its backup stay untouched. */
if(old&&typeof old==='object'){var okStart=old.start&&valid(old.start);for(var k in old.done){if(!Object.prototype.hasOwnProperty.call(old.done,k))continue;var m=/^(\d+)-([0-4])$/.exec(k);if(!okStart||!m||+m[1]>=40){A.trackStore.skipped++;continue;}var day=plus(old.start,+m[1]);if(!s.days[day])s.days[day]={};s.days[day][m[2]]={done:!!old.done[k],mode:'unknown'};}}
save(s);return s;}
function view(today){today=today||date(new Date());var s=load(),start=plus(today,-39),out={start:start,end:today,done:{},modes:{},count:0};for(var d=0;d<40;d++){var key=plus(start,d),r=s.days[key]||{};for(var p=0;p<5;p++){var v=r[p],id=d+'-'+p;out.done[id]=!!(v&&v.done);out.modes[id]=v&&v.mode||'unknown';if(out.done[id])out.count++;}}out.finished=out.count===200?today:'';return out;}
function record(day,p,on,mode){if(!valid(day)||day>plus(date(new Date()),1)||p!==Math.floor(p)||!(p>=0&&p<=4)||(mode!==undefined&&['unknown','solo','congregation','mosque'].indexOf(mode)<0))throw Error('invalid prayer record');var s=load();if(!s.days[day])s.days[day]={};var prev=s.days[day][p]||{};s.days[day][p]={done:!!on,mode:mode||prev.mode||'unknown'};save(s);return s;}
function allToday(mode,today){if(['solo','congregation','mosque'].indexOf(mode)<0)throw Error('invalid mode');today=today||date(new Date());var s=load();if(!s.days[today])s.days[today]={};for(var p=0;p<5;p++){var prev=s.days[today][p];if(!prev||!prev.done)s.days[today][p]={done:true,mode:mode};}save(s);return s;}
function certificate(today){var v=view(today);if(v.count!==200)return false;var s=load();if(!s.certificates.some(function(c){return c.start===v.start&&c.end===v.end;})){s.certificates.push({start:v.start,end:v.end,recorded:date(new Date())});if(s.certificates.length>100)s.certificates=s.certificates.slice(-100);save(s);}return true;}
function latestCertificate(){var c=load().certificates;return c.length?c[c.length-1]:null;}
A.trackStore={latestCertificate:latestCertificate,load:load,view:view,record:record,allToday:allToday,certificate:certificate,plus:plus,date:date,key:KEY};
}(window));
