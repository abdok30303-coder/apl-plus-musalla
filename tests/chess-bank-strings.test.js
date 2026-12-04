/* node tests/chess-bank-strings.test.js - إملاء النصوص العربية الجديدة في الشطرنج والبنك.
   الغرض: يمنع رجوع أخطاء إملائية زي «البيذق» بدل «البيدق» في عنوان شاشة الترقية.
   الفحص: (١) النصوص الصح موجودة في المصدر، (٢) صيغ الغلط مش موجودة في أي ملف في app/js،
   (٣) نصوص اللعبتين مفيهاش حرف لاتيني ولا مسافة زيادة في الآخر. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var dir = path.join(__dirname, "..", "app", "js");

function read(f) { return fs.readFileSync(path.join(dir, f), "utf8"); }
var chess = read("chess.js"), bank = read("bank.js");

/* (١) النصوص الصح */
var mustHave = [
    ["chess.js", chess, "ترقية البيدق"],
    ["chess.js", chess, "تعادل بالجمود"],
    ["chess.js", chess, "تعادل بالخمسين حركة"],
    ["chess.js", chess, "تعادل بالمادة"],
    ["chess.js", chess, "كش مات"],
    ["chess.js", chess, "لسه مفيش حركات"],
    ["bank.js", bank, "بنك الحظ"],
    ["bank.js", bank, "صندوق الكنز"],
    ["bank.js", bank, "محتاج دبل عشان تخرج"],
    ["bank.js", bank, "عدّيت البداية"]
];
mustHave.forEach(function (r) {
    assert.ok(r[1].indexOf(r[2]) !== -1, r[0] + " ناقص النص: " + r[2]);
});

/* (٢) صيغ الغلط - في اللعبتين وأي ملف تاني في app/js */
var wrong = ["بيذق", "البيذق", "بيزق"];
var files = fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); });
files.forEach(function (f) {
    var s = read(f);
    wrong.forEach(function (w) {
        assert.strictEqual(s.indexOf(w), -1, f + " فيه غلطة إملائية: " + w);
    });
});

/* (٣) نصوص اللعبتين نظيفة: مفيش حرف لاتيني جوه نص عربي، ومفيش مسافة زيادة */
function strings(src) {
    var re = /T\(\s*"((?:[^"\\\n]|\\.)*)"/g, m, out = [];
    while ((m = re.exec(src))) out.push(m[1]);
    return out;
}
[["chess.js", chess], ["bank.js", bank]].forEach(function (r) {
    strings(r[1]).forEach(function (s) {
        var bare = s.replace(/\bOK\b/g, "").replace(/\bTV\b/g, "");
        assert.ok(!/[A-Za-z]/.test(bare), r[0] + " نص عربي فيه حرف لاتيني: " + s);
        assert.strictEqual(s.replace(/^\s+/, ""), s.replace(/^\s+/, "").replace(/\s+$/, " "), r[0] + " مسافة زيادة: " + s);
    });
});

console.log("ok   نصوص الشطرنج والبنك إملائيًا سليمة (" + mustHave.length + " نص متأكد منه، " + wrong.length + " صيغة غلط ممنوعة في " + files.length + " ملف)");
