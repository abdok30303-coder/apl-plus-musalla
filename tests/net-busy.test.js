/* v8.9.108 (audit B42): one loading line, refcounted, delayed, self-healing; one friendly empty state. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/timers.js','utf8');
function ok(c,m){ if(!c) throw Error(m); }
var a=src.indexOf("var busyN = 0"), b=src.indexOf("APL.emptyState = function");
var block=src.slice(a, src.indexOf("\n    };", b)+7);
function mk(lang){
    var made=[], timers=[], seq=0;
    var APL={lang:lang||"ar"};
    function elm(){ return {id:"",style:{},textContent:"",className:"",parentNode:null,appendChild:function(c){ c.parentNode=this; this.kids=(this.kids||[]); this.kids.push(c); },setAttribute:function(){},kids:[]}; }
    var doc={body:{kids:[],appendChild:function(c){ c.parentNode=this; this.kids.push(c); }},createElement:function(){ var e=elm(); made.push(e); return e; }};
    var g={document:doc,APL:APL,setTimeout:function(f,ms){ seq++; timers.push({f:f,ms:ms,id:seq}); return seq; },clearTimeout:function(id){ timers=timers.filter(function(t){return t.id!==id;}); }};
    new Function("global","APL", "function TX(s){return APL.tx?APL.tx(s):s;}\n"+block+"\n; return {busy:busy, emptyState:APL.emptyState};")(g,APL);
    return {APL:APL, g:g, made:made, timers:function(){return timers;}, run:function(ms){ var t=timers.filter(function(x){return x.ms===ms;}); t.forEach(function(x){ x.f(); }); }};
}
/* a fast answer never flashes the line */
var A=mk(); A.APL.netBusy(true,"الطقس"); ok(A.made.length===0, "nothing is drawn in the first 400 ms");
A.APL.netBusy(false); ok(A.made.length===0, "and nothing is drawn when the answer is fast");
/* a slow one shows once, says its label, and counts concurrent requests */
var B=mk(); B.APL.netBusy(true,"الطقس"); B.APL.netBusy(true,"أسعار الذهب");
B.run(400);
ok(B.made.length===1, "one line for two requests, not two lines");
ok(/بيحمّل/.test(B.made[0].textContent) && /أسعار الذهب/.test(B.made[0].textContent), "it says what is loading: "+B.made[0].textContent);
B.APL.netBusy(false); ok(B.made[0].style.display==="block", "still loading one of them: the line stays");
B.APL.netBusy(false); ok(B.made[0].style.display==="none", "the last answer hides it");
/* the 20 s guard: a stuck request cannot leave the line for ever */
var C=mk(); C.APL.netBusy(true,"الطقس"); C.run(400); ok(C.made[0].style.display==="block", "shown while waiting");
C.run(20000); ok(C.made[0].style.display==="none", "the 20 s guard hides it even with a request outstanding");
/* English follows the app language */
var D=mk("en"); D.APL.netBusy(true,"the weather"); D.run(400); ok(/Loading/.test(D.made[0].textContent) && /weather/.test(D.made[0].textContent), "English line: "+D.made[0].textContent);
/* the empty state replaces the host with one friendly sentence, never a blank area */
var E=mk(), host={innerHTML:"<p>old</p>",appendChild:function(c){ this.kid=c; }};
E.APL.emptyState(host,"مفيش نتائج مطابقة.","No matching results.","🔍");
var kids=host.kid?host.kid.kids:[];
ok(host.innerHTML==="" && kids.length===2, "the empty state clears the host and draws the icon and the sentence");
ok(/مفيش نتائج/.test(kids[kids.length-1].textContent), "and the sentence is the friendly one: "+kids[kids.length-1].textContent);
console.log("PASS: loading line refcounted and delayed, 20 s guard, English label, friendly empty state");
