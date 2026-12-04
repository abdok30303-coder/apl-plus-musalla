/* Extracts the real audioNow/tickAudioBadge from launcher.js and runs them on stub players. */
var fs=require('fs'), src=fs.readFileSync(__dirname+'/../app/js/launcher.js','utf8');
var body=src.match(/function audioNow\(\)[\s\S]*?function tickAudioBadge\(\)[\s\S]*?\n    \}/)[0];
function run(players, el){
    var APL={t:function(s){return s;},quranAudio:players.q,radio:players.r,audioPack:players.p};
    var document={getElementById:function(){return el;}};
    var f=new Function('APL','document', body+'; return {audioNow:audioNow,tickAudioBadge:tickAudioBadge};');
    return f(APL,document);
}
var el={hidden:true,textContent:""};
var M=run({q:{isPlaying:function(){return false;}},r:{isPlaying:function(){return false;}},p:{isPlaying:function(){return false;}}}, el);
if(M.audioNow()!=="")throw Error("nothing playing must give an empty label");
M.tickAudioBadge(); if(el.hidden!==true)throw Error("badge must stay hidden when nothing plays");

M=run({q:{isPlaying:function(){return true;}},r:{isPlaying:function(){return true;}},p:{isPlaying:function(){return true;}}}, el);
if(M.audioNow()!=="Quran recitation")throw Error("recitation wins over the radio");
M.tickAudioBadge(); if(el.hidden||el.textContent!=="\u266a Quran recitation")throw Error("badge text "+el.textContent);

M=run({r:{isPlaying:function(){return true;}},p:{isPlaying:function(){return true;}}}, el);
if(M.audioNow()!=="Radio")throw Error("radio second");
M=run({p:{isPlaying:function(){return true;}}}, el);
if(M.audioNow()!=="Sound playing")throw Error("sound pack third");
/* a player that throws must not stop the badge */
M=run({q:{isPlaying:function(){throw new Error("boom");}},r:{isPlaying:function(){return true;}}}, el);
if(M.audioNow()!=="Radio")throw Error("a throwing player is skipped");
/* stopping turns it off again */
M=run({q:{isPlaying:function(){return false;}}}, el); M.tickAudioBadge();
if(el.hidden!==true)throw Error("badge hides when the sound stops");
console.log("PASS: home sound badge follows recitation, radio and sound packs, and hides when they stop");
