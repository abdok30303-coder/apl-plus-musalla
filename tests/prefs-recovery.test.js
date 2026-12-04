/* v8.9.108 (audit B29): a damaged settings file must not vanish in silence. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/system.js','utf8');
var body=src.match(/var loadFailures = \[\];[\s\S]*?\n    \}/)[0];
var store={}, backups={};
var globalStub={localStorage:{getItem:function(k){return k in store?store[k]:null;},setItem:function(k,v){ if(k.indexOf(".bad.")>0) backups[k]=v; else store[k]=v; }}};
var M=new Function('global', body+'; return {load:load,fails:function(){return loadFailures;}};')(globalStub);
function ok(c,m){ if(!c) throw Error(m); }
store["apl.prefs"]='{"a":1}';
ok(JSON.stringify(M.load("apl.prefs",{}))==='{"a":1}', "a healthy file loads");
ok(M.fails().length===0, "no failure recorded on a healthy file");
store["apl.prefs"]='{"a":1';
var got=M.load("apl.prefs",{d:1});
ok(got.d===1, "a damaged file falls back to the defaults");
ok(M.fails().indexOf("apl.prefs")>=0, "the damaged file is recorded");
ok(Object.keys(backups).length===1 && Object.keys(backups)[0].indexOf("apl.prefs.bad.")===0, "a copy of the damaged file is kept");
M.load("apl.prefs",{}); ok(M.fails().length===1, "recorded once, not once per read");
ok(M.load("apl.missing",{z:2}).z===2, "a missing key still gives the fallback without a failure");
ok(M.fails().indexOf("apl.missing")===-1, "a missing key is not a failure");
console.log("PASS: damaged prefs fall back, are recorded once, and a copy of the bad file is kept");
