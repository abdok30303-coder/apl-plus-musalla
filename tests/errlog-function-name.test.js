/* Error Log keeps the throwing function's name from the first stack frame (line numbers in the bundle change every build). */
var fs=require('fs'), vm=require('vm');
var src=fs.readFileSync(__dirname+'/../app/js/errlog.js','utf8');
var L={}, store={};
var sb={console:console,Date:Date,String:String,Math:Math,JSON:JSON,Array:Array,setTimeout:function(){return 1;},clearTimeout:function(){},
  localStorage:{getItem:function(k){return store[k]||null;},setItem:function(k,v){store[k]=v;},removeItem:function(k){delete store[k];}},
  document:{addEventListener:function(){},hidden:false},
  addEventListener:function(n,f){ L[n]=f; }};
sb.window=sb; vm.createContext(sb); vm.runInContext(src,sb);
L.error({message:"Uncaught TypeError: x",filename:"http://a/js/app.bundle.js",lineno:15010,error:{stack:"TypeError: x\n    at Object.handler (http://a/js/app.bundle.js:15010:34)\n    at foo (http://a/js/app.bundle.js:1:1)"}});
L.error({message:"no stack",filename:"app.bundle.js",lineno:5});
L.error({message:"anon",filename:"app.bundle.js",lineno:6,error:{stack:"E\n    at http://a/app.bundle.js:6:1"}});
var l=sb.APL_ERRLOG.list();
if(l[0].w.indexOf("app.bundle.js:15010")!==0||l[0].w.indexOf("Object.handler")<0) throw Error("function name missing: "+l[0].w);
if(l[1].w!=="app.bundle.js:5") throw Error("no stack must keep file:line, got "+l[1].w);
if(l[2].w!=="app.bundle.js:6") throw Error("anonymous frame must keep file:line, got "+l[2].w);
console.log("PASS: error rows carry file:line plus the throwing function when the stack has one");
