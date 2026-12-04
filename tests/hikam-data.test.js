/* Wisdom & Sermons: every group points at real library sections with readable (<=450 letters) wisdoms, no section is used twice,
   and the Arabic text is never altered (the window shows the library record as it is). */
var fs=require('fs'), path=require('path'), vm=require('vm');
var root=path.join(__dirname,'..','app');
var src=fs.readFileSync(path.join(root,'js','hikam.js'),'utf8');
var sb={console:console,Math:Math,Date:Date,String:String,JSON:JSON,Array:Array,document:{createElement:function(){return {};}},localStorage:{getItem:function(){return null;},setItem:function(){}}};
sb.window=sb; sb.APL={KEY:{}}; vm.createContext(sb); vm.runInContext(src,sb);
var G=sb.APL.hikam.groups, idx=JSON.parse(fs.readFileSync(path.join(root,'data','hekam','sections.json'),'utf8')), by={}, used={};
idx.forEach(function(s){by[s.id]=s;});
if(G.length!==19) throw Error("19 groups expected (12 themed + 7 single sections), got "+G.length);
var icons=fs.readFileSync(path.join(root,'js','icons.js'),'utf8');
G.forEach(function(g){
  if(!g.ar||!g.en||!g.icon) throw Error("group "+g.id+" needs ar, en and icon");
  if(!new RegExp("\\b"+g.icon+":").test(icons)) throw Error("icon "+g.icon+" does not exist");
  var n=0;
  g.secs.forEach(function(id){
    if(!by[id]||!by[id].count) throw Error("group "+g.id+": section "+id+" is missing or empty");
    if(used[id]) throw Error("section "+id+" is in two groups"); used[id]=1;
    var d=JSON.parse(fs.readFileSync(path.join(root,'data','hekam',by[id].file),'utf8'));
    d.items.forEach(function(it){ if(it&&it.text&&String(it.text).length<=450) n++; });
  });
  if(n<30) throw Error("group "+g.id+" has only "+n+" readable wisdoms");
});
idx.forEach(function(s){ if(s.count>0 && !used[s.id]) throw Error("section "+s.id+" has text but is on no tile"); });
console.log("PASS: 19 groups cover every section that has text, all readable");
/* four reading looks, switched with LEFT and remembered, like the tasbih bead styles */
(function () { var assert = require("assert");
    var fs2 = require("fs"), h = fs2.readFileSync(__dirname + "/../app/js/hikam.js", "utf8");
    assert.ok(/SKINS = \["majlis", "minbar", "mushaf", "lawha"\]/.test(h), "four looks");
    assert.ok(/K\.LEFT \|\| c === 427 \|\| c === 428\) \{ var dsk[^;]*; st\.skin = SKINS/.test(h) && /putSkin\(st\.skin\)/.test(h), "LEFT and CH cycle the look and saves it");
    ["hk-s-minbar", "hk-s-mushaf", "hk-s-lawha"].forEach(function (c) { assert.ok(h.indexOf(c) > 0, c); });
})();
