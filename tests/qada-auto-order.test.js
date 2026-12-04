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
/* the date goes BACK: one line says so, the mark is reset to the real date, and the adding continues (both directions) */
(function(){
    var back=ymd(addDays(T0,3));                      /* the clock had been 3 days ahead: the mark is ahead of yesterday */
    arm(); ls['apl.qada.auto']=JSON.stringify({on:true,upto:ymd(addDays(T0,2)),seen:back}); toasts.length=0;
    eq(M.run(),0,'a mark ahead of the real date adds nothing'); eq(toasts.length,1,'but it says so, once'); eq(/went back/.test(toasts[0]),true,'the message names the cause');
    eq(M.get().upto,yest,'the mark is back on the real yesterday'); eq(JSON.parse(ls['apl.qada.auto']).seen,ymd(T0),'last-seen is today');
    toasts.length=0; eq(M.run(),0,'next run: nothing new'); eq(toasts.length,0,'and no repeated message');
    /* it continues: tomorrow (simulated by an older mark) adds the missed day */
    ls['apl.qada.auto']=JSON.stringify({on:true,upto:d3,seen:ymd(addDays(T0,-1))}); delete ls['apl.qada.state']; days={};
    eq(M.run(),10,'two unticked days (d3+1, yesterday) are added after the reset: 2 x 5'); eq(M.get().upto,yest,'mark advanced');
    /* the last-seen day alone: today before the day it ran last (mark itself not ahead) */
    ls['apl.qada.auto']=JSON.stringify({on:true,upto:d3,seen:ymd(addDays(T0,1))}); toasts.length=0; delete ls['apl.qada.state'];
    eq(M.run(),0,'today before last-seen: stops and tells'); eq(toasts.length,1,'one line'); eq(JSON.parse(ls['apl.qada.auto']).seen,ymd(T0),'last-seen reset');
    eq(M.get().upto,d3,'a mark that is not ahead is kept (the missed days are still counted next)');
    toasts.length=0; eq(M.run(),10,'then they are added'); 
    /* forward, normal: no message */
    ls['apl.qada.auto']=JSON.stringify({on:true,upto:ymd(addDays(T0,-2)),seen:ymd(addDays(T0,-1))}); toasts.length=0; delete ls['apl.qada.state']; days={};
    eq(M.run(),5,'a normal day forward adds yesterday'); eq(/went back/.test(toasts.join()),false,'no warning on a normal day');
    console.log('ok   date goes back: one line, mark reset to the real date, adding continues; normal days silent');
})();
