/* v8.9.108 (audit A14): the Hijri-at-Maghrib switch, extracted from islamic.js and run with a fixed clock. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/islamic.js','utf8');
var body=src.match(/function atMaghribPassed\(\)[\s\S]*?\n    \}/)[0];
function build(prefOn, times, h, m){
    var APL={sys:{pref:function(){return prefOn;}},prayer:{list:function(){return times;}}};
    function FakeDate(){ this.getHours=function(){return h;}; this.getMinutes=function(){return m;}; }
    return new Function('APL','Date', body+'; return atMaghribPassed;')(APL, FakeDate);
}
function ok(c,msg){ if(!c) throw Error(msg); }
ok(build(false,{maghrib:"18:30"},19,0)()===false, "off by default");
ok(build(true,{maghrib:"18:30"},18,29)()===false, "before maghrib");
ok(build(true,{maghrib:"18:30"},18,30)()===true, "exactly at maghrib");
ok(build(true,{maghrib:"18:30"},20,15)()===true, "after maghrib");
ok(build(true,{},12,0)()===false, "no maghrib time = no shift");
ok(build(true,null,12,0)()===false, "no times at all = no shift");
ok(build(true,{maghrib:1234},12,0)()===false, "a non-text time is ignored");
ok(/hijriOnDay\(todayJdn\(\) \+ offset\(\) \+ \(atMaghribPassed\(\) \? 1 : 0\)\)/.test(src), "hijriToday must add the shift");
console.log("PASS: Hijri-at-Maghrib switch: off by default, flips only after today's maghrib, safe with missing times");
