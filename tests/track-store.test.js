var fs=require('fs'),vm=require('vm'),assert=require('assert'),data={};var localStorage={getItem:function(k){return data[k]===undefined?null:data[k];},setItem:function(k,v){data[k]=v;}};var window={APL:{},localStorage:localStorage};vm.runInNewContext(fs.readFileSync('app/js/track-store.js','utf8'),{window:window,Date:Date,JSON:JSON});var S=window.APL.trackStore;
localStorage.setItem('apl.track.state',JSON.stringify({start:'2026-10-21',done:{'0-0':true,'39-4':true},finished:'2026-11-29'}));var raw=data['apl.track.state'];S.load();assert.equal(data['apl.track.backup.v1'],raw);assert.equal(data['apl.track.state'],raw);var before=data[S.key];S.load();assert.equal(data[S.key],before);assert(S.load().days['2026-10-21']['0'].done);var v=S.view('2026-11-30');assert.equal(v.start,'2026-11-29');assert.equal(v.count,1);assert(v.done['0-4']);assert.equal(v.todayIdx,1);S.record('2026-11-29',4,false);assert.equal(S.view('2026-11-30').count,0);S.allToday('mosque','2026-11-30');assert.equal(S.view('2026-11-30').count,5);assert.equal(S.view('2026-12-01').count,5);S.record('2026-11-30',0,false);assert.equal(S.view('2026-11-30').count,4);assert.equal(data['apl.track.state'],raw);assert(S.load().days['2026-10-21']);assert(!S.certificate('2026-11-30'));for(var d=0;d<40;d++)S.allToday('solo',S.plus('2026-10-22',d));assert(S.certificate('2026-11-30'));assert.equal(S.load().certificates.length,1);S.certificate('2026-11-30');assert.equal(S.load().certificates.length,1);assert.equal(S.view('2026-12-01').count,200);var cert=S.load().certificates[0];assert.equal(cert.start,'2026-10-22');assert.equal(cert.end,'2026-11-30');console.log('PASS: legacy backup, idempotent migration, date mapping, empty gaps, anchored window, tick/untick, all five, archived history, certificate (start/end), no legacy deletion');
/* damaged records: kept, never deleted, tracker still opens */
(function(){for(var k in data)delete data[k];delete window.APL.trackStore.recovered;
data['apl.track.v2']='{"version":2,"days":{';var S2=window.APL.trackStore;var v=S2.view('2026-11-30');assert.equal(v.count,0);assert.ok(S2.recovered&&data[S2.recovered]==='{"version":2,"days":{');
for(var k2 in data)delete data[k2];data['apl.track.state']='{bad json';var v2=S2.view('2026-11-30');assert.equal(data['apl.track.backup.v1'],'{bad json');assert.equal(data['apl.track.state'],'{bad json');assert.equal(v2.count,0);
assert.throws(function(){S2.record('2026-11-30',2.5,true);});assert.throws(function(){S2.record('2026-11-30',1,true,'x');});console.log('PASS: damaged v2/legacy records kept and recovered, record() validation');})();

/* earned certificate stays after the window moves on */
(function(){var d2={},ls={getItem:function(k){return d2[k]===undefined?null:d2[k];},setItem:function(k,v){d2[k]=v;}},w={APL:{},localStorage:ls};vm.runInNewContext(fs.readFileSync('app/js/track-store.js','utf8'),{window:w,localStorage:ls,console:console,Date:Date,JSON:JSON,Object:Object,Array:Array,Error:Error,Math:Math,parseInt:parseInt,String:String,RegExp:RegExp,isNaN:isNaN});var T=w.APL.trackStore,t0='2026-11-29',st=T.plus(t0,-39),done={};for(var i=0;i<40;i++)for(var p=0;p<5;p++)done[i+'-'+p]=true;ls.setItem('apl.track.state',JSON.stringify({start:st,done:done,finished:t0}));assert.equal(T.certificate(t0),true);assert.equal(T.certificate('2026-11-30'),true);assert.equal(T.load().certificates.length,1);var c=T.latestCertificate();assert.ok(c&&c.start===st&&c.end===t0);console.log('PASS: earned certificate kept after midnight, earned once per window');})();
/* recovery from the verified backup, structural validation, legacy completion */
(function(){function mk(){var d2={},ls={getItem:function(k){return d2[k]===undefined?null:d2[k];},setItem:function(k,v){d2[k]=v;}},w={APL:{},localStorage:ls};vm.runInNewContext(fs.readFileSync('app/js/track-store.js','utf8'),{window:w,localStorage:ls,console:console,Date:Date,JSON:JSON,Object:Object,Array:Array,Error:Error,Math:Math,parseInt:parseInt,String:String,RegExp:RegExp,isNaN:isNaN});return {d:d2,T:w.APL.trackStore};}
var x=mk();x.d['apl.track.backup.v1']=JSON.stringify({start:'2026-10-21',done:{'0-0':true,'1-2':true}});x.d['apl.track.v2']='{"version":2,"days":{"2026-1';var s=x.T.load();assert.ok(s.days['2026-10-21'][0].done&&s.days['2026-10-22'][2].done,'restored from backup');assert.ok(x.T.recovered,'notice flag');
x=mk();x.d['apl.track.v2']=JSON.stringify({version:2,days:{'2026-11-01':{'0':{done:'yes',mode:'solo'}}},certificates:[]});s=x.T.load();assert.deepEqual(Object.keys(s.days),[]);assert.ok(Object.keys(x.d).some(function(k){return k.indexOf('apl.track.corrupt.')===0;}),'invalid structure kept');
x=mk();var dn={};for(var i=0;i<40;i++)for(var p=0;p<5;p++)dn[i+'-'+p]=true;x.d['apl.track.state']=JSON.stringify({start:'2026-10-01',done:dn,finished:'2026-11-09'});s=x.T.load();assert.equal(s.certificates.length,1);assert.equal(s.certificates[0].end,'2026-11-09');
console.log('PASS: backup recovery, v2 structure check, legacy completion kept as certificate');})();

(function(){var t=S.date(new Date());assert.throws(function(){S.record(S.plus(t,1),0,true);});console.log('PASS: future prayer date rejected');})();

/* anchored 40 days: start day, abandonment restart, manual restart, missed so far, finished window pinned */
(function(){function mk(){var d2={},ls={getItem:function(k){return d2[k]===undefined?null:d2[k];},setItem:function(k,v){d2[k]=v;}},w={APL:{},localStorage:ls};vm.runInNewContext(fs.readFileSync('app/js/track-store.js','utf8'),{window:w,localStorage:ls,console:console,Date:Date,JSON:JSON,Object:Object,Array:Array,Error:Error,Math:Math,parseInt:parseInt,String:String,RegExp:RegExp,isNaN:isNaN});return {d:d2,T:w.APL.trackStore};}
var x=mk(),T=x.T;
/* empty: the window starts today and follows the day until something is recorded */
var v=T.view('2026-12-01');assert.equal(v.start,'2026-12-01');assert.equal(v.todayIdx,0);assert.equal(v.missed,5);
v=T.view('2026-12-03');assert.equal(v.start,'2026-12-03','empty window follows today');
/* first record anchors day 1 */
T.record('2026-11-20',0,true,'solo');
v=T.view('2026-11-20');assert.equal(v.start,'2026-11-20');assert.equal(v.count,1);assert.equal(v.missed,4);
v=T.view('2026-11-22');assert.equal(v.start,'2026-11-20','day 1 stays the first recorded day');assert.equal(v.todayIdx,2);assert.equal(v.missed,14,'missed counts elapsed days only');
v=T.view('2026-11-23');assert.equal(v.start,'2026-11-20','3-day gap does not restart');
/* 4-day gap: fresh 40 from the return day, old records kept */
v=T.view('2026-11-24');assert.equal(v.start,'2026-11-24','4-day gap restarts from today');assert.equal(v.count,0);assert.ok(T.load().days['2026-11-20'],'old record kept, not deleted');assert.equal(v.missed,5,'old days outside the window are not counted missed');
/* recording again re-anchors to the new first day */
T.record('2026-11-24',2,true);v=T.view('2026-11-26');assert.equal(v.start,'2026-11-24');assert.equal(v.count,1);
/* manual restart */
v=T.restart('2026-12-05');assert.equal(v.start,'2026-12-05');assert.equal(v.count,0);assert.ok(T.load().days['2026-11-24'],'manual restart keeps records');
/* a finished window never restarts by itself */
var y=mk(),T2=y.T;for(var d=0;d<40;d++)T2.allToday('solo',T2.plus('2026-10-01',d));assert(T2.certificate('2026-11-09'));
v=T2.view('2026-12-20');assert.equal(v.start,'2026-10-01','finished window pinned');assert.equal(v.count,200);assert.equal(v.todayIdx,80);assert.equal(v.missed,0);
console.log('PASS: anchored start day, 4-day abandonment restart, manual restart, missed-so-far, finished window pinned');})();
