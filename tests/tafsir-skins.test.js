/* Tafsir window: four looks under one saved key, a bottom button bar, and no four-point diamond ornaments anywhere. */
var fs=require('fs'), path=require('path'), root=path.join(__dirname,'..','app');
var q=fs.readFileSync(path.join(root,'js','quran.js'),'utf8'), css=fs.readFileSync(path.join(root,'css','custom.css'),'utf8'), hk=fs.readFileSync(path.join(root,'js','hikam.js'),'utf8');
if(q.indexOf('apl.tafsir.skin.v1')<0||q.indexOf('TAF_SKINS = 4')<0) throw Error('tafsir skin key/count missing');
[1,2,3].forEach(function(n){ if(css.indexOf('.mq__tf-s'+n+' ')<0) throw Error('skin '+n+' css missing'); });
if(q.indexOf('mq__tf-btns')>=0) throw Error('the tafsir window has no button bar, only the hint line');
if(q.indexOf('code === 427 || code === 428) { cycleTafSkin')<0) throw Error('CH must change the tafsir look');
if(hk.indexOf('2756')>=0||hk.indexOf('M130 3l12 12')>=0) throw Error('diamond ornament in hikam.js');
if(/\.mq__tf-orn\s*\{[^}]*rotate\(45deg\)/.test(css)) throw Error('diamond ornament in tafsir css');
if(hk.indexOf('c === K.LEFT || c === 427 || c === 428')<0) throw Error('CH must change the wisdom look');
console.log('ok');
