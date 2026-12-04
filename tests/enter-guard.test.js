/* v8.9.108 (audit A9): two OK presses a few milliseconds apart must activate one row, not two. */
var fs=require('fs'), vm=require('vm');
var src=fs.readFileSync(__dirname+'/../app/js/navigation.js','utf8');
function noop(){}
var sandbox={console:console,Date:Date,Math:Math,setTimeout:setTimeout,clearTimeout:clearTimeout,setInterval:setInterval,clearInterval:clearInterval,
  requestAnimationFrame:function(f){},
  getComputedStyle:function(){return {overflowY:"visible"};},
  document:{addEventListener:noop,querySelector:function(){return null;},documentElement:{},body:{},hidden:false},
  addEventListener:noop,
  APL:{KEY:{LEFT:37,UP:38,RIGHT:39,DOWN:40,ENTER:13,RETURN:10009,MEDIA_PLAY:415,MEDIA_PLAY_PAUSE:10252,RED:403,GREEN:404,YELLOW:405,BLUE:406,INFO:457,ESC:27,BACKSPACE:8},sound:{select:noop,back:noop}}};
sandbox.window=sandbox; vm.createContext(sandbox); vm.runInContext(src,sandbox);
function tile(){ return {classList:{add:noop,remove:noop},getBoundingClientRect:function(){return {left:0,right:10,top:0,bottom:10,width:10,height:10};},parentElement:null,querySelector:function(){return null;}}; }
var hits=0, nav=new sandbox.APL.Nav({onSelect:function(){hits++;},onBack:noop});
nav.setTiles([tile(),tile()]); nav.focus(0);
function enter(){ nav.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop}); }
enter(); if(hits!==1) throw Error("first press must act, got "+hits);
enter(); if(hits!==1) throw Error("a bounce within 180ms must be swallowed, got "+hits);
var t0=Date.now(); while(Date.now()-t0<200){}
enter(); if(hits!==2) throw Error("a later press must act, got "+hits);
var holdHits=0, hn=new sandbox.APL.Nav({onSelect:function(){holdHits++;},onLongPress:noop,canHold:function(){return false;}});
hn.setTiles([tile()]); hn.focus(0);
hn.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
hn.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
if(holdHits<1) throw Error("long-press rows still act");
/* v8.9.108 (review 1): the guard belongs to one screen and one item, not to the whole app */
var aHits=0, bHits=0;
var na=new sandbox.APL.Nav({onSelect:function(){aHits++;},onBack:noop});
var nb=new sandbox.APL.Nav({onSelect:function(){bHits++;},onBack:noop});
na.setTiles([tile(),tile()]); nb.setTiles([tile()]); na.focus(0); nb.focus(0);
na.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
nb.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
if(aHits!==1||bHits!==1) throw Error("an OK on another screen must not be swallowed, got "+aHits+"/"+bHits);
var cHits=0, nc=new sandbox.APL.Nav({onSelect:function(){cHits++;},onBack:noop});
nc.setTiles([tile(),tile()]); nc.focus(0);
nc.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
nc.focus(1);
nc.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
if(cHits!==2) throw Error("a press on a different item must act, got "+cHits);
var dHits=0, nd=new sandbox.APL.Nav({onSelect:function(){dHits++;},onLongPress:noop,canHold:function(){return true;}});
nd.setTiles([tile()]); nd.focus(0);
nd.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
nd.handleKey({keyCode:13,preventDefault:noop,stopPropagation:noop});
if(!nd._hold) throw Error("a holdable tile starts its hold on the first press");
if(nd._enterAt===undefined) throw Error("and the bounce guard is armed for holdable tiles too");
console.log("PASS: a repeated OK inside 180ms activates one row; a later press and long-press rows still work");
