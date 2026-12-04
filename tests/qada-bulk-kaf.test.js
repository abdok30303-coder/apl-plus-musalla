/* v8.9.108 (audit B60): recording 5 or 10 prayers in one press, and the sixty-day kaffara guard. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/qada.js','utf8');
function ok(c,m){ if(!c) throw Error(m); }
var lines=src.split('\n');
var a=lines.findIndex(function(l){return /if \(k === "undo"\)/.test(l);});
var b=lines.findIndex(function(l){return /if \(q\.hist\.length > 60\)/.test(l);});
var body=lines.slice(a,b).join('\n');
var toasts=[];
function mkAct(store){ var f=new Function("q","k","store","var i; var bumpToday=function(q,n){ q.today=(q.today||0)+n; }; var qGoal=function(){return 0;}; var lsSet=function(k,v){ store.ok=true; return true; }; var APL={toast:function(m){ store.toasts.push(m); }}; var T=function(a){return a;};"+body); return function(q,k){ return f(q,k,store); }; }
/* --- bulk entry --- */
var st={toasts:[]}, act=mkAct(st);
var q={rem:[2,2,2,2,2],hist:[]}; act(q,'b5');
ok(q.rem.join()==='1,1,1,1,1', "five in one press takes one from each prayer in order: "+q.rem);
ok(q.hist.length===1 && q.hist[0]==='m01234', "and the exact prayers are remembered for Undo: "+q.hist[0]);
ok(q.today===5, "today's count moves by five");
act(q,'undo'); ok(q.rem.join()==='2,2,2,2,2' && q.today===0, "Undo puts all five back");
var q2={rem:[3,3,3,3,3],hist:[]}; act(q2,'b10');
ok(q2.rem.join()==='1,1,1,1,1', "ten in one press takes two of each: "+q2.rem);
ok(q2.hist[0]==='m0123401234', "ten remembered: "+q2.hist[0]);
var q3={rem:[1,1,1,0,0],hist:[]}, t3=st.toasts.length; act(q3,'b10');
ok(q3.rem.join()==='0,0,0,0,0', "asking for ten with three left records the three");
ok(q3.hist[0]==='m012', "and remembers three");
ok(st.toasts.length===t3+1 && /فقط/.test(st.toasts[st.toasts.length-1]), "and says it recorded fewer than asked");
var q4={rem:[0,0,0,0,0],hist:[]}, t4=st.toasts.length; act(q4,'b5');
ok(q4.hist.length===0 && st.toasts.length===t4+1, "nothing left: nothing recorded and a message instead");
/* --- the stored marker must stay valid, or the counter would be thrown away as damaged --- */
var vq=src.match(/function validQ\(q\) \{[\s\S]*?\n    \}/)[0];
var V=new Function("return ("+vq+")")();
ok(V({rem:[0,0,0,0,0],tot:5,per:5,hist:['m01234','f012',9,0]}), "a bulk marker is accepted by validQ");
ok(!V({rem:[0,0,0,0,0],tot:5,per:5,hist:['x012']}), "an unknown marker is still rejected");
/* --- the kaffara guard --- */
var ksrc=src.slice(src.indexOf('var KAFKEY'), src.indexOf('/* ---------- counter ---------- */'));
var store={}, today='2026-12-04', fail=false, msgs=[];
var K=new Function("lsGet","lsSet","toast","parseYmd","ymd","dg", ksrc+'; return {kafGet:kafGet,kafGap:kafGap,kafRecord:kafRecord,kafReset:kafReset};')(
  function(k,d){ return store[k]===undefined?d:JSON.parse(JSON.stringify(store[k])); },
  function(k,v){ if(fail) return false; store[k]=JSON.parse(JSON.stringify(v)); return true; },
  function(a,e){ msgs.push(a); },
  function(s){ var p=String(s).split('-'); return new Date(+p[0],+p[1]-1,+p[2]).getTime(); },
  function(){ return today; },
  function(x){ return String(x).replace(/\d/g,function(d){ return "٠١٢٣٤٥٦٧٨٩"[d]; }); });
ok(K.kafGet().day===0 && K.kafGet().at==="", "a fresh device starts at zero");
ok(K.kafRecord()===true && K.kafGet().day===1 && K.kafGet().at==='2026-12-04', "recording a day counts one with today's date");
var m1=msgs.length; ok(K.kafRecord()===false && K.kafGet().day===1 && msgs.length===m1+1, "the same day is not counted twice");
ok(/النهاردة/.test(msgs[msgs.length-1]), "and it says today is already recorded");
today='2026-12-05'; store['apl.qada.kaf'].ts-=24*3600000; /* the real clock moves a day too (kaffara same-day rule uses the time stamp) */ ok(K.kafRecord()===true && K.kafGet().day===2, "the next day counts on");
today='2026-12-09'; var m2=msgs.length;
ok(K.kafRecord()===false && K.kafGet().day===2, "a gap refuses to count");
ok(/فجوة/.test(msgs[msgs.length-1]), "and says the run is broken: "+msgs[msgs.length-1]);
ok(K.kafReset()===true && K.kafGet().day===0, "restart puts it back to zero");
store['apl.qada.kaf']={day:60,at:'2026-12-04'}; var m3=msgs.length;
ok(K.kafRecord()===false && K.kafGet().day===60 && /الستين/.test(msgs[msgs.length-1]), "sixty is the end: it does not count past it");
store['apl.qada.kaf']={day:99,at:'2026-12-04'}; ok(K.kafGet().day===60, "a stored value past sixty is clamped");
store['apl.qada.kaf']={day:"x",at:42}; ok(K.kafGet().day===0 && K.kafGet().at==="", "a damaged value reads as zero");
today='2026-12-05'; store['apl.qada.kaf']={day:3,at:'2026-12-04'}; fail=true;
ok(K.kafRecord()===false && /تعذر حفظ/.test(msgs[msgs.length-1]), "a save that fails says so and does not count");
console.log("PASS: bulk 5/10 with undo, valid marker, kaffara guard: no double day, no gap, no past sixty, reset, save failure");
