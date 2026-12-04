/* Error Log: "Cannot read property 'indexOf' of undefined" (navigation.js click/contextmenu). A screen pushed as a plain object
   (quran-audio.js qaNav) has no tiles; a click or right-click on it must not throw. A normal Nav still reacts. */
var fs=require('fs'), vm=require('vm');
var src=fs.readFileSync(__dirname+'/../app/js/navigation.js','utf8');
function noop(){}
var L={};
var sandbox={console:console,Date:Date,Math:Math,setTimeout:setTimeout,clearTimeout:clearTimeout,setInterval:setInterval,clearInterval:clearInterval,
  requestAnimationFrame:noop,getComputedStyle:function(){return {overflowY:"visible"};},
  document:{addEventListener:noop,querySelector:function(){return null;},documentElement:{},body:{},hidden:false},
  addEventListener:function(n,f){ (L[n]=L[n]||[]).push(f); },
  APL:{KEY:{LEFT:37,UP:38,RIGHT:39,DOWN:40,ENTER:13,RETURN:10009,MEDIA_PLAY:415,MEDIA_PLAY_PAUSE:10252,RED:403,GREEN:404,YELLOW:405,BLUE:406,INFO:457,ESC:27,BACKSPACE:8},sound:{select:noop,back:noop}}};
sandbox.window=sandbox; vm.createContext(sandbox); vm.runInContext(src,sandbox);
function fire(n,ev){ (L[n]||[]).forEach(function(f){ f(ev); }); }
var target={parentNode:null};
var qa={handleKey:noop,rawArrowKeys:true, onLongPress:noop};
sandbox.APL.pushNav(qa);
fire("click",{target:target,preventDefault:noop});
fire("contextmenu",{target:target,preventDefault:noop});
var hits=0, nav=new sandbox.APL.Nav({onSelect:function(){hits++;},onBack:noop});
var el={classList:{add:noop,remove:noop},getBoundingClientRect:function(){return {left:0,right:10,top:0,bottom:10,width:10,height:10};},parentElement:null,parentNode:null,querySelector:function(){return null;}};
nav.setTiles([el]); sandbox.APL.pushNav(nav);
fire("click",{target:el,preventDefault:noop});
if(hits!==1) throw Error("a click on a tile of a normal screen must still select it, got "+hits);
console.log("PASS: click/right-click on a tile-less screen does not throw; normal screens still react");
