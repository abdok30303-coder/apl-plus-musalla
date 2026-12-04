/* a device clock behind the newest record must not write anchor/cutoff; the right clock later sees the same window */
var fs=require('fs'),vm=require('vm'),assert=require('assert');
var d={},ls={getItem:function(k){return d[k]===undefined?null:d[k];},setItem:function(k,v){d[k]=v;}},w={APL:{},localStorage:ls};w.window=w;
vm.runInNewContext(fs.readFileSync('app/js/track-store.js','utf8'),w);var T=w.APL.trackStore;
T.record('2026-11-20',0,true,'solo');T.record('2026-11-21',1,true,'solo');T.record('2026-11-22',2,true,'solo');
var v=T.view('2026-11-22');assert.equal(v.start,'2026-11-20');assert.equal(v.count,3);
var before=JSON.stringify(T.load());var raw=JSON.stringify(d);
var bad=T.view('2020-01-05');
assert.equal(JSON.stringify(d),raw,'wrong clock wrote to disk');
assert.equal(JSON.stringify(T.load()),before);
assert.equal(bad.start,'2026-11-20','window kept, not restarted at the wrong date');assert.equal(bad.count,3);
var ok=T.view('2026-11-23');assert.equal(ok.start,'2026-11-20');assert.equal(ok.count,3,'counts survive the wrong-clock open');
assert.equal(T.view('2026-11-22').start,'2026-11-20');
/* normal behaviour unchanged: a 4-day gap on a right clock still restarts */
assert.equal(T.view('2026-11-26').start,'2026-11-26');
console.log('PASS: wrong device clock does not rewrite the tracker anchor');
