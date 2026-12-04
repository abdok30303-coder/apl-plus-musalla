/* v8.9.108 (audit B61): the pinned "today" bar says the right day and count, and knows when today is on another week. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/qada.js','utf8');
function ok(c,m){ if(!c) throw Error(m); }
var fn=src.match(/function todayBar\(s, first, n, today\) \{[\s\S]*?\n    \}/)[0];
var DAYS=40;
var bar=new Function("T","dg","DAYS", fn+"; return todayBar;")(function(a,e){return e===undefined?a:e;}, function(x){return String(x);}, DAYS);
/* day 12 of the forty, 3 of the five recorded, today on the visible week */
var s={done:{"11-0":1,"11-2":1,"11-4":1}};
var r=bar(s,7,7,11);
ok(r.day===12, "day number: "+r.day);
ok(r.done===3, "recorded today: "+r.done);
ok(/day 12 of 40/.test(r.text) && /3 of 5/.test(r.text), "the line reads right: "+r.text);
ok(!/another week/.test(r.text), "no jump hint when today is on this week");
/* today on a different week gets the jump hint */
ok(/another week/.test(bar(s,14,7,11).text), "a jump hint when today is on another week");
/* nothing recorded, first day */
var r0=bar({done:{}},0,7,0);
ok(r0.day===1 && r0.done===0, "day one with nothing recorded");
/* a broken record must not throw */
[[null,0],[{done:null},3],[{done:{}},undefined]].forEach(function(c){
    var out=null, threw=null;
    try { out=bar(c[0],0,7,c[1]); } catch(e){ threw=e; }
    ok(!threw, "no throw on a broken record"+(threw?": "+threw.message:""));
    ok(out && typeof out.text==="string", "still says something");
});
ok(/not started/.test(bar({done:{}},0,7,-1).text), "before the forty start it says so");
console.log("PASS: today bar: day number, today's count, jump hint on another week, broken records safe");
