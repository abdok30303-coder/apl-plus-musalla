/* v8.9.108 (audit B63): every task number must go through APL.digits. Digits here marks its output so the path is visible. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/tasks.js','utf8');
var body=src.match(/function D\(x\)[\s\S]*?\n    \}\n\n    function dayLabel/)[0].replace(/\n\n    function dayLabel$/,'');
var APL={lang:"ar",digits:function(s){return "\u00ab"+s+"\u00bb";},t:function(k,v){var s=k;for(var q in (v||{}))s=s.split("{"+q+"}").join(v[q]);return s;}};
var sys={pref:function(){return "24";}};
function pad(n){return (n<10?"0":"")+n;}
var M=new Function('APL','sys','pad', body+'; return {hhmmText:hhmmText,leftText:leftText};')(APL,sys,pad);
function ok(c,m){ if(!c) throw Error(m); }
ok(M.hhmmText("09:05")==="\u00ab09:05\u00bb", "24h time: "+M.hhmmText("09:05"));
sys.pref=function(){return "12";};
ok(M.hhmmText("18:30")==="\u00ab6:30 \u0645\u00bb", "12h time: "+M.hhmmText("18:30"));
ok(M.leftText(90*60000)==="\u00ab1\u00bb h \u00ab30\u00bb min left", "hours left: "+M.leftText(90*60000));
ok(M.leftText(30*60000)==="\u00ab30\u00bb min left", "minutes left: "+M.leftText(30*60000));
ok(M.leftText(3*1440*60000)==="\u00ab3\u00bb d left", "days left: "+M.leftText(3*1440*60000));
/* the Quran player's UI numbers too */
var q=fs.readFileSync(__dirname+'/../app/js/quran-audio.js','utf8').match(/function numT\(n\)[^\n]*/)[0];
var numT=new Function('APL', q+'; return numT;')({digits:function(s){return "\u00ab"+s+"\u00bb";}});
ok(numT(17)==="\u00ab17\u00bb","quran UI number: "+numT(17));
console.log("PASS: task times, countdowns and Quran player numbers all pass through APL.digits");
