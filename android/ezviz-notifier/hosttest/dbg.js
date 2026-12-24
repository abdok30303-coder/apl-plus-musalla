"use strict";
var fs=require("fs"),os=require("os"),path=require("path"),vm=require("vm"),crypto=require("crypto"),http=require("http");
var SRC=fs.readFileSync("/workspace/apl/app/bridge/service.js","utf8");
var start=SRC.indexOf("/* ============================================================================\n   EZVIZ camera alerts");
var end=SRC.indexOf("module.exports.onStart = function () {");
var dir=fs.mkdtempSync(path.join(os.tmpdir(),"dbg-"));
var block=SRC.slice(start,end)
 .replace('var EZ_CFG = "/opt/usr/home/owner/APL/ezviz.json";','var EZ_CFG = "'+dir+'/ezviz.json";')
 .replace('var EZ_TOKENS = "/opt/usr/apps/APLMusalla/data/ezviz-tokens.json";','var EZ_TOKENS = "'+dir+'/tokens.json";')
 .replace('var EZ_IMG = "/tmp/apl-ez-cam.jpg";','var EZ_IMG = "'+dir+'/cam.jpg";');
var posted=[];
var ctx={require:require,fs:fs,crypto:crypto,http:http,Buffer:Buffer,JSON:JSON,Date:Date,setInterval:setInterval,clearInterval:clearInterval,console:console,
 errorLog:[],noteBridgeError:function(){},packageRoots:function(){return["/opt/usr/apps/APLMusalla"];},
 forwardToVetro:function(m,p,b,t,cb){posted.push(JSON.parse(b).cmd);cb(null,200,"EZ_ID=77\n");}};
ctx.global=ctx;
vm.runInNewContext(block+"\n;this.ezTick=ezTick;this.ezStatus=ezStatus;",ctx);
var PORT=19555, CODE="482913";
fs.writeFileSync(path.join(dir,"ezviz.json"),JSON.stringify({enabled:true,port:PORT,hide:8,cooldown:0,image:true,code:CODE,codeExp:Date.now()+600000}));
ctx.ezTick();
setTimeout(function(){ console.log("ready on "+PORT+" cfg="+dir); },300);
setInterval(function(){},1000);
