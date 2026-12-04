/* Error Log (Settings > Performance): lines() called stamp(e.t) but a second function stamp() later in ux-extras.js replaced it
   (function hoisting), so every row showed the current time as "APL 20261204-1347" instead of the time of the error. */
var fs=require('fs');
var s=fs.readFileSync(__dirname+'/../app/js/ux-extras.js','utf8');
var n=(s.match(/function stamp\s*\(/g)||[]).length;
if(n!==1) throw Error("ux-extras.js must declare stamp() once (found "+n+"): a second one hides the per-error time");
if(!/function fileStamp\s*\(/.test(s)) throw Error("the file-name stamp is fileStamp()");
if(/apl-report-" \+ stamp\(\)/.test(s)||/diagnostic report " \+ stamp\(\)/.test(s)) throw Error("report names use fileStamp()");
console.log("PASS: the error rows keep their own time; the report file name uses fileStamp()");
