/* Extracts the real auto-add block from qada.js and runs it on sample records. */
var fs=require('fs'),src=fs.readFileSync(__dirname+'/../app/js/qada.js','utf8');
var a=src.indexOf('var AKEY'),b=src.indexOf('/* ---------- menus');
var qs=src.indexOf('function qstate()'),qe=src.indexOf('function tstate()');
var ls={},toasts=[];
var global={localStorage:{getItem:function(k){return k in ls?ls[k]:null;},setItem:function(k,v){ls[k]=v;}}};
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
function lsSet(k,v){var s=JSON.stringify(v);global.localStorage.setItem(k,s);return global.localStorage.getItem(k)===s;}
var code=src.slice(qs,qe)+src.slice(a,b)+';return {get:autoGet,toggle:autoToggle,run:autoRun};';
var validQsrc=src.slice(src.indexOf('function validQ'),qs);
var M=new Function('global','APL','T','dg','ymd','parseYmd','addDays','lsGet','lsSet','DAYS','QKEY','todayIso',validQsrc+code)(global,APL,function(x,e){return e;},function(x){return x;},ymd,parseYmd,addDays,lsGet,lsSet,40,'apl.qada.state',todayIso);
function eq(x,y,m){if(String(x)!==String(y))throw Error(m+': '+x+' != '+y);}
var T0=new Date(),yest=ymd(addDays(T0,-1)),d3=ymd(addDays(T0,-3));
eq(M.get().on,false,'off by default'); eq(M.run(),0,'off adds nothing'); eq(ls['apl.qada.state'],undefined,'off writes no counter');
M.toggle(); eq(M.get().on,true,'on'); eq(M.get().upto,yest,'not retroactive'); eq(M.run(),0,'nothing the day it is turned on');
ls['apl.qada.auto']=JSON.stringify({on:true,upto:d3});   // simulate 3 days passing: days -2,-1 counted
days[ymd(addDays(T0,-2))]={0:{done:true},1:{done:true},2:{done:true},3:{done:true},4:{done:false}};
eq(M.run(),6,'2 days: 1 missed + 5 unrecorded'); var q=JSON.parse(ls['apl.qada.state']); eq(q.rem.join(),'1,1,1,1,2','per prayer'); eq(q.tot,2,'tot'); eq(M.get().upto,yest,'advanced');
eq(M.run(),0,'no double count');
// existing counter kept and added to
ls['apl.qada.state']=JSON.stringify({rem:[10,10,10,10,10],tot:10,per:3,start:'2026-01-01',hist:[1]});ls['apl.qada.auto']=JSON.stringify({on:true,upto:ymd(addDays(T0,-2))});
eq(M.run(),5,'one unrecorded day'); q=JSON.parse(ls['apl.qada.state']); eq(q.rem.join(),'11,11,11,11,11','added'); eq(q.per,3,'per kept'); eq(q.hist.length,1,'hist kept');
// corrupt counter untouched
ls['apl.qada.state']='{bad';ls['apl.qada.auto']=JSON.stringify({on:true,upto:d3});eq(M.run(),0,'corrupt'); eq(ls['apl.qada.state'],'{bad','corrupt untouched'); eq(M.get().upto,d3,'upto not advanced');
// turning off
M.toggle(); eq(M.get().on,false,'off again');
console.log('PASS: auto-add to qada (off by default, not retroactive, no double count, keeps counter, corrupt safe)');
