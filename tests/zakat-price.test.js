/* v8.9.108 (audit B17/B52): the gram price is a saved setting with its date, and it ages. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/zakat.js','utf8');
var a=src.indexOf("    function savedGold()");
if(a<0) throw Error("savedGold not found");
var body=src.slice(a, src.indexOf("    }\n", src.indexOf("function daysSince(iso)"))+6);
function mk(stored){
    var lsGet=function(){ return stored; };
    return new Function('lsGet','SKEY', body+'; return {savedGold:savedGold,todayIso:todayIso,daysSince:daysSince};')(lsGet,"apl.zakat.set");
}
function ok(c,m){ if(!c) throw Error(m); }
var M=mk({goldPrice:3500,goldPriceAt:"2026-11-01"});
var sv=M.savedGold();
ok(sv && sv.price===3500, "a saved price is read back");
ok(sv.at==="2026-11-01", "with its date");
ok(mk({}).savedGold()===null, "no saved price = null");
ok(mk({goldPrice:"x"}).savedGold()===null, "a bad saved price is ignored");
ok(mk({goldPrice:-5}).savedGold()===null, "a negative price is ignored");
ok(M.daysSince(M.todayIso())===0, "today is 0 days old");
ok(M.daysSince("2020-01-01")>30, "an old date is older than 30 days");
ok(M.daysSince("")>30, "a missing date counts as old");
ok(/if \(!x && id === "gp"\) \{ var sv = savedGold\(\); if \(sv\) x = sv.price; \}/.test(src), "V() must use the saved price before the network");
ok(/id === "gp" && !skip/.test(src) && /saveSetting\("goldPriceAt", todayIso\(\)\)/.test(src), "answering the price question must save it with today's date");
ok(/sv \? daysSince\(sv.at\) > 30/.test(src), "the saved price warns after 30 days");
/* saveSetting must not wipe the keys it did not touch (the bug that dropped the price right after writing it) */
var store={};
var g={localStorage:{getItem:function(k){return store[k]===undefined?null:JSON.stringify(store[k]);},setItem:function(k,v){store[k]=JSON.parse(v);}}};
var sA=src.indexOf("    function lsGet("), sB=src.indexOf("\n    }\n", src.indexOf("function saveSetting(k, v)"))+7;
var api=new Function("global","APL","SKEY", src.slice(sA,sB)+"\n; return {setting:setting,saveSetting:saveSetting};")(g,{},"apl.zakat.set");
api.saveSetting("goldPrice",3600); api.saveSetting("goldPriceAt","2026-12-04");
ok(store["apl.zakat.set"].goldPrice===3600, "the price survives the next saveSetting call");
ok(store["apl.zakat.set"].goldPriceAt==="2026-12-04", "and the date is stored next to it");
api.saveSetting("basis","silver"); ok(store["apl.zakat.set"].goldPrice===3600 && store["apl.zakat.set"].basis==="silver", "a later setting keeps the price too");
console.log("PASS: saved gold price: read back with its date, ignores junk, warns after 30 days, saved when answered");
