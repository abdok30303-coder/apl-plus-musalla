/* Extracts the real counterAct tick/undo lines from qada.js and runs them on sample counters. */
var fs=require('fs'),src=fs.readFileSync(__dirname+'/../app/js/qada.js','utf8').split('\n');
var a=src.findIndex(function(l){return /if \(k === "undo"\)/.test(l);});
var body=src.slice(a,a+4).join('\n');
var act=new Function("q","k","var i;"+body);
var q={rem:[0,3,3,3,3],hist:[]};act(q,'full');
if(q.rem.join()!=='0,2,2,2,2'||q.hist.length!==1)throw Error('full with one type at 0 failed '+JSON.stringify(q));
act(q,'undo');if(q.rem.join()!=='0,3,3,3,3')throw Error('undo of partial full failed '+q.rem);
q={rem:[2,2,2,2,2],hist:[]};act(q,'full');act(q,'undo');if(q.rem.join()!=='2,2,2,2,2')throw Error('undo full');
q={rem:[0,0,0,0,0],hist:[]};act(q,'full');if(q.hist.length)throw Error('all zero must do nothing');
q={rem:[5,5,5,5,5],hist:[9]};act(q,'undo');if(q.rem.join()!=='6,6,6,6,6')throw Error('legacy undo');
console.log('PASS: qada full day with a finished prayer type, undo, legacy history');
