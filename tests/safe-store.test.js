/* v8.9.108 (audit B43): a full storage says so once, in plain words, and still throws the same error to the caller. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/safe-store.js','utf8');
function ok(c,m){ if(!c) throw Error(m); }
function boot(opts){
    opts=opts||{};
    var data=opts.data||{}, toasts=[], logs=[], failures=opts.failures||0;
    var proto={};
    proto.setItem=function(k,v){
        if(failures>0){ failures--; var e=Error("quota"); e.name="QuotaExceededError"; throw e; }
        if(opts.broken) { var e2=Error("boom"); e2.name="UnknownError"; throw e2; }
        data[k]=String(v);
    };
    proto.getItem=function(k){ return Object.prototype.hasOwnProperty.call(data,k)?data[k]:null; };
    proto.removeItem=function(k){ delete data[k]; };
    var g={Storage:{prototype:proto}, localStorage:Object.create(proto), APL:{lang:opts.lang||"ar", toast:function(m){ toasts.push(m); }}, APL_ERRLOG:{push:function(a,b,c){ logs.push([a,b,c]); }}};
    new Function("window", src)(g);
    return {g:g, data:data, toasts:toasts, logs:logs, ls:g.localStorage};
}
/* 1. the write fits: nothing changes, no toast */
var a=boot();
a.ls.setItem("apl.tasks","x"); ok(a.data["apl.tasks"]==="x", "a normal write goes through"); ok(a.toasts.length===0, "no message when there is room");
/* 2. full storage, freed by dropping the disposable keys: saved, logged, and no scary message */
var b=boot({data:{"apl.errlog":"log","apl.weather.last":"w"}, failures:2});
b.ls.setItem("apl.tasks","y");
ok(b.data["apl.tasks"]==="y", "after freeing the log and the weather snapshot the write lands");
ok(b.toasts.length===0, "a save that succeeds after freeing says nothing");
/* 3. really full: one calm message, the same error still reaches the caller, and the log has the line */
var c=boot({failures:99});
var threw=null; try { c.ls.setItem("apl.tasks","z"); } catch(e){ threw=e; }
ok(threw && threw.name==="QuotaExceededError", "the caller still gets the same QuotaExceededError");
ok(c.toasts.length===1, "the viewer is told exactly once");
ok(/ذاكرة الجهاز امتلأت/.test(c.toasts[0]) && /لم يُحفظ/.test(c.toasts[0]), "the Arabic message is calm and says what happened: "+c.toasts[0]);
ok(!/خطأ|فشل|عطل/.test(c.toasts[0]), "and it carries no alarm words");
ok(c.logs.length>=1 && /could not save/.test(c.logs[c.logs.length-1][1]), "the error log gets its line");
/* 4. a second failure in the same session does not repeat the message */
try { c.ls.setItem("apl.tasks","z2"); } catch(e){}
ok(c.toasts.length===1, "a second failure does not repeat it");
/* 5. English follows the app language */
var d=boot({failures:99, lang:"en"});
try { d.ls.setItem("apl.tasks","q"); } catch(e){}
ok(d.toasts.length===1 && /storage is full/.test(d.toasts[0]), "the English message when the app is in English: "+d.toasts[0]);
/* 6. a non-quota error is untouched and says nothing */
var e2=boot({broken:true});
var t2=null; try { e2.ls.setItem("apl.tasks","w"); } catch(err){ t2=err; }
ok(t2 && t2.name==="UnknownError", "a different error passes through unchanged");
ok(e2.toasts.length===0, "and shows no storage message");
/* 7. writing the error log itself never toasts (no loop) */
var f=boot({failures:99});
try { f.ls.setItem("apl.errlog","big"); } catch(err){}
ok(f.toasts.length===0, "the error log write itself stays silent");
console.log("PASS: full storage: one calm message per session, same error to the caller, log line kept, other errors untouched");
