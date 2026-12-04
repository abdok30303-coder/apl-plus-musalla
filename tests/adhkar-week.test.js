/* v8.9.108 (audit B50): the seven-day strip reads the tasbih store and never fails on a damaged one. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/prayer-page.js','utf8');
function ok(c,m){ if(!c) throw Error(m); }
var fn=src.match(/function adhkarWeek\(\) \{[\s\S]*?\n    \}/)[0];
/* v8.9.108 (review 1): the strip now reads both stores, so the stub answers per key. Without the second
   argument the page's own store is empty, as on a TV where nobody counted on the adhkar page. */
function run(raw, rawTasbih, rawToday){
    var win={localStorage:{getItem:function(k){ return (k==="apl.tasbih.v1") ? (rawTasbih===undefined ? null : rawTasbih) : raw; }},
        APL:(rawToday===undefined?{}:{today:function(){return rawToday;}})};
    return new Function("window", fn+"; return adhkarWeek();")(win);
}
/* a real store: today's counts live in per, the days behind it in days */
var today=new Date(), key=function(off){ var d=new Date(today.getFullYear(),today.getMonth(),today.getDate()-off); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+(d.getDate())).slice(-2); };
var raw=JSON.stringify({day:key(0),per:{subhan:33,hamd:12},days:(function(){ var o={}; o[key(1)]={subhan:100}; o[key(3)]={subhan:5,hamd:7}; o[key(9)]={subhan:99}; return o; })(),dhikr:"subhan",style:"wood"});
var w=run(raw);
ok(w.length===7, "seven days: "+w.length);
ok(w[6].isToday && w[6].date===key(0), "the last chip is today");
ok(w[0].date===key(6) && !w[0].isToday, "the first chip is six days ago: "+w[0].date);
ok(w[6].total===45, "today's total comes from the live counts: "+w[6].total);
ok(w[5].total===100, "yesterday comes from the kept days: "+w[5].total);
ok(w[3].total===12, "and the totals add up across dhikrs: "+w[3].total);
ok(w[2].total===0, "a day with nothing counted is zero");
ok(w.filter(function(x){return x.date===key(9);}).length===0, "a day outside the week is not shown");
/* junk must not throw or invent numbers */
[[null,"null"],[ "not json","broken json"],['{"day":5,"per":"x","days":[]}',"wrong types"],['{"per":{"subhan":-4},"days":{"'+key(1)+'":{"hamd":"x"}}}',"negative and text counts"]].forEach(function(c){
    var out=null, threw=null;
    try { out=run(c[0]); } catch(e){ threw=e; }
    ok(!threw, "no throw on "+c[1]+(threw?": "+threw.message:""));
    ok(out && out.length===7, "still seven chips on "+c[1]);
    ok(out.every(function(x){ return x.total>=0 && isFinite(x.total); }), "no invented totals on "+c[1]);
});
/* the page's own counter (apl.tasbih.v1) must reach the strip too, without double counting the sibha store */
var pKey=key(0).replace(/-(\d)-/,"-0$1-");   /* the page stores its day unpadded */
var tRaw=JSON.stringify({date:pKey,counts:{a:7,b:3},days:(function(){ var o={}; o[key(2)]=40; return o; })()});
var w2=run(raw,tRaw);
ok(w2[6].total===55, "today adds the page counts to the sibha counts: "+w2[6].total);
ok(w2[4].total===40, "a past day counted on the page shows: "+w2[4].total);
ok(w2[5].total===100, "and the sibha day is not counted twice: "+w2[5].total);
ok(run(raw,"junk")[6].total===45, "a damaged page store adds nothing");
ok(run(raw,null)[6].total===45, "and a missing one adds nothing");
/* v8.9.108 (review 1): the chips follow the city day (APL.today), not the device day */
var cityDay=key(0);
var cityStore=JSON.stringify({day:cityDay,per:{subhan:9},days:{},dhikr:"subhan"});
var w3=run(cityStore, undefined, cityDay);
ok(w3[6].date===cityDay && w3[6].total===9, "the last chip is the city's day and carries its counts ("+w3[6].date+"/"+w3[6].total+")");
ok(run(cityStore, undefined, key(1))[6].date===key(1), "and the strip moves with APL.today, not with the device clock");
/* the store loader and the store writer must agree on the day, or today's counts are dropped at every start */
var pp=require("fs").readFileSync(__dirname+"/../app/js/prayer-page.js","utf8");
ok(/var k = adhkarKey\(\);/.test(pp), "the loader takes its day from adhkarKey, the same one tsStore writes");
console.log("PASS: adhkar week strip: seven days, today live, past days from the store, junk draws an empty week");
