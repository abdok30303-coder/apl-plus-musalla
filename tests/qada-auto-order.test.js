/* node tests/qada-auto-order.test.js - the date mark is saved before the counter, and put back if the counter fails (audit item 9). */
var fs=require('fs'),src=fs.readFileSync(__dirname+'/../app/js/qada.js','utf8');
var a=src.indexOf('var AKEY'),b=src.indexOf('/* ---------- menus');
var qs=src.indexOf('function qstate()'),qe=src.indexOf('function tstate()');
var ls={},toasts=[],fail=null;
var global={localStorage:{getItem:function(k){return k in ls?ls[k]:null;},setItem:function(k,v){if(fail&&fail(k,v))throw Error('Quota');ls[k]=v;}}};
var days={};
var APL={lang:'en',digits:function(x){return x;},toast:function(m){toasts.push(m);},trackStore:{load:function(){return{days:days};}}};
function p2(n){return(n<10?'0':'')+n;}
function ymd(d){return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());}
function parseYmd(s){var p=s.split('-');return new Date(+p[0],+p[1]-1,+p[2]);}
function addDays(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);}
/* v8.9.108 (review 1): the automatic adding now asks todayIso(); in this test's world there is no city day, so it
   is the device's day, exactly as before. */
function todayIso(){return ymd(new Date());}
function lsGet(k,d){try{var v=global.localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}}
function lsSet(k,v){try{var s=JSON.stringify(v);global.localStorage.setItem(k,s);return global.localStorage.getItem(k)===s;}catch(e){return false;}}
var code=src.slice(qs,qe)+src.slice(a,b)+';return {get:autoGet,toggle:autoToggle,run:autoRun};';
var validQsrc=src.slice(src.indexOf('function validQ'),qs);
var M=new Function('global','APL','T','dg','ymd','parseYmd','addDays','lsGet','lsSet','DAYS','QKEY','todayIso',validQsrc+code)(global,APL,function(x,e){return e;},function(x){return x;},ymd,parseYmd,addDays,lsGet,lsSet,40,'apl.qada.state',todayIso);
function eq(x,y,m){if(String(x)!==String(y))throw Error(m+': '+x+' != '+y);}
var T0=new Date(),yest=ymd(addDays(T0,-1)),d3=ymd(addDays(T0,-3));
function arm(){ls['apl.qada.auto']=JSON.stringify({on:true,upto:d3});delete ls['apl.qada.state'];days={};}
/* the counter cannot be saved: the mark goes back, nothing is added, and the next run adds the days exactly once */
arm(); days[ymd(addDays(T0,-2))]={0:{done:true},1:{done:true},2:{done:true},3:{done:true},4:{done:true}};
fail=function(k){return k==='apl.qada.state';};
eq(M.run(),0,'a failed counter adds nothing'); eq(M.get().upto,d3,'the mark is put back so the days are tried again'); eq(ls['apl.qada.state'],undefined,'no counter written');
fail=null; eq(M.run(),5,'next run: yesterday (5 unticked) is added once'); eq(JSON.parse(ls['apl.qada.state']).rem.join(),'1,1,1,1,1','counted once'); eq(M.get().upto,yest,'mark advanced');
eq(M.run(),0,'and not again');
console.log('ok   counter failure: mark restored, days added once on the retry');
/* the mark cannot be saved: the counter is never touched, so nothing is counted twice */
arm(); days[ymd(addDays(T0,-2))]={0:{done:true},1:{done:true},2:{done:true},3:{done:true},4:{done:true}};
fail=function(k){return k==='apl.qada.auto';};
eq(M.run(),0,'a failed mark adds nothing'); eq(ls['apl.qada.state'],undefined,'the counter was not written');
fail=null; eq(M.run(),5,'the retry adds the days once'); eq(JSON.parse(ls['apl.qada.state']).rem.join(),'1,1,1,1,1','once, not doubled');
console.log('ok   mark failure: counter untouched, nothing doubled');
