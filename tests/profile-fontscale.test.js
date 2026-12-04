/* v8.9.108 (audit B22): the text size is saved with the profile, so two people on one TV keep their own. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/system.js','utf8');
var keysSrc=src.match(/var PROFILE_KEYS = \{[\s\S]*?\};/)[0];
var body=src.match(/function setPref\(k, v\) \{[\s\S]*?\n    \}/)[0];
var PROFILE_KEYS=new Function(keysSrc+'; return PROFILE_KEYS;')();
function ok(c,m){ if(!c) throw Error(m); }
ok(PROFILE_KEYS.fontScale===1, "fontScale must be a per-profile key");
ok(PROFILE_KEYS.bigText===1, "bigText must stay in step per profile");
var saved={};
var ctx={pprefs:{}, household:{current:"p1"}};
function save(k,v){ saved[k]=v; }
function currentProfile(){ return {name:""}; }
var setPref=new Function('PROFILE_KEYS','pprefs','household','save','prefs','currentProfile','listeners', body+'; return setPref;')(
    PROFILE_KEYS, ctx.pprefs, ctx.household, save, {}, currentProfile, {});
setPref("fontScale","150");
ok(ctx.pprefs.fontScale==="150", "the value lands in the profile's own store");
ok(saved["apl.prefs.p1"] && saved["apl.prefs.p1"].fontScale==="150", "and is written to apl.prefs.p1");
ok(!saved["apl.prefs"], "the shared file is untouched");
setPref("highContrast", true);
ok(saved["apl.prefs"] && saved["apl.prefs"].highContrast===true, "a screen-wide setting still goes to the shared file");
console.log("PASS: text size saves per profile; shared settings still go to the shared file");
