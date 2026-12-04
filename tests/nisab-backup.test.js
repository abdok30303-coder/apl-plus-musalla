/* v8.9.108 (audit B17): the bundled nisab.json can correct the figures, and a bad file changes nothing. */
var fs=require('fs'), path=require('path');
var E=require('../app/js/zakat-engine.js');
function ok(c,m){ if(!c) throw Error(m); }
ok(E.GOLD_NISAB_G===85 && E.SILVER_NISAB_G===595, "built-in nisab: 85 g gold, 595 g silver");
/* a valid file overrides, and the change reaches the actual calculation */
var back=E.setNisab({goldGrams:87,silverGrams:600,cropKg:650,fitrKg:2.5});
ok(back.goldGrams===87 && E.GOLD_NISAB_G===87, "a valid gold figure is applied");
ok(E.silver(600,1).nisabGrams===600, "the applied silver figure reaches the silver calculation");
ok(E.money(87*100-1,0,100).due===false, "the applied gold figure reaches the money nisab: 8699 below 8700");
ok(E.money(8700,0,100).due===true, "8700 reaches the applied nisab");
ok(E.crops(650,0,"rain").due===true, "the applied crop figure reaches the crops nisab");
ok(E.fitr(1,0).perPersonKg===2.5, "the applied fitr figure reaches the fitr calculation");
/* junk is ignored figure by figure, never wiping a good value */
var keep=E.setNisab({goldGrams:"x",silverGrams:-5,cropKg:null,fitrKg:999});
ok(E.GOLD_NISAB_G===87 && E.SILVER_NISAB_G===600 && E.CROP_NISAB_KG===650 && E.FITR_KG===2.5, "junk figures keep the previous values");
E.setNisab(null); E.setNisab("nonsense"); E.setNisab(42);
ok(E.GOLD_NISAB_G===87, "a non-object file changes nothing");
/* the shipped file itself is valid JSON and agrees with the engine */
var file=JSON.parse(fs.readFileSync(path.join(__dirname,'../app/nisab.json'),'utf8'));
ok(file.goldGrams===85 && file.silverGrams===595 && file.cropKg===612 && file.fitrKg===2.04, "app/nisab.json carries the documented figures");
E.setNisab(file);
ok(E.GOLD_NISAB_G===85 && E.SILVER_NISAB_G===595 && E.CROP_NISAB_KG===612 && E.FITR_KG===2.04, "the shipped file loads back to the built-in figures");
/* the runtime copy: js/nisab-data.js sets window.APL_NISAB, and it must match app/nisab.json exactly */
var win={};
new Function("window", fs.readFileSync(path.join(__dirname,'../app/js/nisab-data.js'),'utf8'))(win);
ok(win.APL_NISAB && typeof win.APL_NISAB==="object", "nisab-data.js sets APL_NISAB");
["goldGrams","goldKarat","silverGrams","cropKg","fitrKg","checkedAt"].forEach(function(k){
    ok(win.APL_NISAB[k]===file[k], "nisab-data.js and nisab.json agree on "+k);
});
/* zakat.js applies it, guarded, once */
var src=fs.readFileSync(path.join(__dirname,'../app/js/zakat.js'),'utf8');
ok(/var j = global\.APL_NISAB;/.test(src), "zakat.js reads the bundled copy");
ok(/if \(nisabTried\) return; nisabTried = 1;/.test(src), "it applies it once per session");
ok(/try \{ Z\.setNisab\(j\); \} catch \(e\) \{\}/.test(src), "a bad copy is caught and ignored");
ok(/loadNisab\(\); px = null; fetchPrices/.test(src), "it applies when the calculator opens");
/* the loader chain loads the data file before the engine, and a missing file is not fatal */
var pp=fs.readFileSync(path.join(__dirname,'../app/js/prayer-page.js'),'utf8');
ok(/APL\.lazyLoad\("js\/nisab-data\.js", function \(\) \{/.test(pp), "openZakat loads nisab-data.js first, ignoring failure");
ok(pp.indexOf('js/nisab-data.js') < pp.indexOf('js/zakat-engine.js'), "it loads before the engine");
console.log("PASS: nisab backup: valid file applied, junk ignored figure by figure, runtime copy matches the json, loaded before the engine");
