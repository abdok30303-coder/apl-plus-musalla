/* Extracts the real counterAct tick/undo lines from qada.js and runs them on sample counters. */
var fs=require('fs'),src=fs.readFileSync(__dirname+'/../app/js/qada.js','utf8').split('\n');
var a=src.findIndex(function(l){return /if \(k === "undo"\)/.test(l);});
var b=src.findIndex(function(l){return /if \(q\.hist\.length > 60\)/.test(l);});
var body=src.slice(a,b).join('\n');
var act=new Function("q","k","var i; var bumpToday=function(){}; var qGoal=function(){return 0;};"+body);
var q={rem:[0,3,3,3,3],hist:[]};act(q,'full');
if(q.rem.join()!=='0,2,2,2,2'||q.hist.length!==1)throw Error('full with one type at 0 failed '+JSON.stringify(q));
act(q,'undo');if(q.rem.join()!=='0,3,3,3,3')throw Error('undo of partial full failed '+q.rem);
q={rem:[2,2,2,2,2],hist:[]};act(q,'full');act(q,'undo');if(q.rem.join()!=='2,2,2,2,2')throw Error('undo full');
q={rem:[0,0,0,0,0],hist:[]};act(q,'full');if(q.hist.length)throw Error('all zero must do nothing');
q={rem:[5,5,5,5,5],hist:[9]};act(q,'undo');if(q.rem.join()!=='6,6,6,6,6')throw Error('legacy undo');
/* v8.9.108 (audit B53): the daily goal helpers, extracted from qada.js, on a fresh and a stale day */
var h=fs.readFileSync(__dirname+'/../app/js/qada.js','utf8');
var hb=h.match(/function qGoal[\s\S]*?function bumpToday\(q, n\) \{[^}]*\}/)[0];
var dh=h.match(/function todayIso\(\) \{[\s\S]*?\n    \}/)[0];   /* v8.9.108: qToday asks todayIso() */
var mk=new Function('ymd','Date', dh + hb + '; return {qGoal:qGoal,qToday:qToday,bumpToday:bumpToday};');
var H=mk(function(){return '2026-12-04';}, Date);
if(H.qGoal({goal:3})!==3||H.qGoal({goal:9})!==0||H.qGoal({})!==0)throw Error('goal range');
var g={today:{d:'2026-12-04',n:2},goal:3};
if(H.qToday(g)!==2)throw Error('today keeps its count');
H.bumpToday(g,1);if(g.today.n!==3)throw Error('bump up');
H.bumpToday(g,-9);if(g.today.n!==0)throw Error('bump never goes below zero');
var g2={today:{d:'2026-12-03',n:5}};if(H.qToday(g2)!==0||g2.today.d!=='2026-12-04')throw Error('new day resets');
console.log('PASS: qada full day with a finished prayer type, undo, legacy history, daily goal');
