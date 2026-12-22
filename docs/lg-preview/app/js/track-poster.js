/* Original offline 40-day poster renderer. No external images, requests or uploads.
   Call after local Arabic fonts load. Cells are keyed day-prayer ("0-0" to "39-4", zero based), as in the view() result of track-store. */
(function (g) {
    'use strict';
    var APL = g.APL; if (!APL) return;
    function digits(v) { return String(v).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+d); }); }
    function canvas(s, demo) {
        s = s || {}; var done = s.done || {}, cv = document.createElement('canvas'); cv.width = 1800; cv.height = 2600;
        var c = cv.getContext('2d'), navy = '#244c60', gold = '#b69251', ink = '#172c38', cream = '#f7f0df', i, p, count = 0;
        function rect(x,y,w,h,fill,stroke) { if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.strokeRect(x,y,w,h);} }
        function text(v,x,y,size,color,bold) { c.fillStyle=color||ink;c.font=(bold?'bold ':'')+size+'px APLPoster, Arial';c.textAlign='center';c.textBaseline='middle';c.direction='rtl';c.fillText(v,x,y); }
        function diamond(x,y,r) { c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();c.stroke(); }
        rect(0,0,1800,2600,cream);
        var wash=c.createLinearGradient(0,0,1800,2600);wash.addColorStop(0,'#ece0c9');wash.addColorStop(.45,'#fff8e9');wash.addColorStop(1,'#e8d8bd');c.fillStyle=wash;c.fillRect(0,0,1800,2600);
        /* Deterministic fine paper grain. */
        var seed=41;for(var dot=0;dot<42000;dot++){seed=(seed*16807)%2147483647;var dx=seed%1800;seed=(seed*16807)%2147483647;c.fillStyle='rgba(111,79,37,.035)';c.fillRect(dx,seed%2600,1,1);}
        function star(x,y,r,n,fill,stroke) {c.beginPath();for(var j=0;j<n*2;j++){var an=j*Math.PI/n-Math.PI/2,rr=j%2?r*.46:r;c.lineTo(x+Math.cos(an)*rr,y+Math.sin(an)*rr);}c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}}
        function mosaic(x,y,w,h){c.save();c.beginPath();c.rect(x,y,w,h);c.clip();rect(x,y,w,h,'#315769');for(var yy=y-20;yy<y+h+60;yy+=65)for(var xx=x-20;xx<x+w+60;xx+=65){star(xx,yy,42,8,null,'#e5d7b7');c.strokeStyle='#b99559';diamond(xx+32,yy+32,20);}c.restore();}
        mosaic(0,0,1800,185);mosaic(0,0,95,530);mosaic(1705,0,95,530);mosaic(0,2450,200,150);mosaic(1600,2450,200,150);
        /* A scalloped arch surrounding the heading, original paths. */
        function arch(){c.beginPath();c.moveTo(72,570);c.lineTo(72,280);c.quadraticCurveTo(55,215,135,211);c.quadraticCurveTo(145,130,260,141);c.quadraticCurveTo(280,65,440,91);c.quadraticCurveTo(550,10,692,58);c.quadraticCurveTo(900,-70,1108,58);c.quadraticCurveTo(1250,10,1360,91);c.quadraticCurveTo(1520,65,1540,141);c.quadraticCurveTo(1655,130,1665,211);c.quadraticCurveTo(1745,215,1728,280);c.lineTo(1728,570);c.closePath();}
        arch();c.fillStyle='#f9f1df';c.fill();c.strokeStyle=gold;c.lineWidth=6;c.stroke();c.save();c.translate(900,300);c.scale(.985,.96);c.translate(-900,-300);arch();c.lineWidth=2;c.strokeStyle='#315769';c.stroke();c.restore();
        function lantern(x,y,scale,noChain){c.save();c.translate(x,y);c.scale(scale,scale);var glow=c.createRadialGradient(0,110,5,0,110,145);glow.addColorStop(0,'rgba(255,208,91,.55)');glow.addColorStop(1,'rgba(255,208,91,0)');c.fillStyle=glow;c.fillRect(-150,-20,300,290);c.strokeStyle='#72552d';c.lineWidth=4;if(!noChain){c.beginPath();c.moveTo(0,-170);c.lineTo(0,-22);c.stroke();}c.beginPath();c.arc(0,-10,10,0,Math.PI*2);c.stroke();var metal=c.createLinearGradient(-45,0,45,0);metal.addColorStop(0,'#553c22');metal.addColorStop(.45,'#b79b5c');metal.addColorStop(.7,'#6e512b');metal.addColorStop(1,'#c5a567');c.fillStyle=metal;c.beginPath();c.moveTo(-55,45);c.quadraticCurveTo(-48,10,0,0);c.quadraticCurveTo(48,10,55,45);c.closePath();c.fill();rect(-55,45,110,155,metal,'#5d4528');var light=c.createLinearGradient(-35,0,35,0);light.addColorStop(0,'#d6a03c');light.addColorStop(.5,'#fff9be');light.addColorStop(1,'#e6b14f');rect(-42,59,84,126,light);c.strokeStyle='#7c5d32';c.lineWidth=5;for(var j=-1;j<=1;j++){c.beginPath();c.moveTo(j*30,58);c.lineTo(j*30,185);c.stroke();}c.lineWidth=2;for(j=0;j<4;j++){c.beginPath();c.moveTo(-43,65+j*32);c.lineTo(43,94+j*27);c.moveTo(43,65+j*32);c.lineTo(-43,94+j*27);c.stroke();}rect(-61,194,122,13,metal);c.beginPath();c.moveTo(-48,207);c.quadraticCurveTo(0,238,48,207);c.fillStyle=metal;c.fill();c.restore();}
        lantern(133,205,.9);lantern(250,248,.65);
        function mosque(x,y,z){c.save();c.translate(x,y);c.scale(z,z);var blue=c.createLinearGradient(0,-150,0,40);blue.addColorStop(0,'#819eaf');blue.addColorStop(1,'#274e66');rect(-86,-40,172,100,'#b5bec0');c.fillStyle=blue;c.beginPath();c.moveTo(-90,-40);c.bezierCurveTo(-100,-115,-20,-108,0,-168);c.bezierCurveTo(20,-108,100,-115,90,-40);c.fill();for(var j=-2;j<=2;j++){c.fillStyle='#365367';c.beginPath();c.arc(j*30,0,9,Math.PI,0);c.lineTo(j*30+9,45);c.lineTo(j*30-9,45);c.fill();}for(j=-1;j<=1;j+=2){rect(j*135-12,-170,24,230,'#7b96a8');rect(j*135-20,-110,40,9,'#31566d');c.fillStyle=blue;c.beginPath();c.moveTo(j*135-16,-170);c.quadraticCurveTo(j*135-19,-199,j*135,-220);c.quadraticCurveTo(j*135+19,-199,j*135+16,-170);c.fill();}c.restore();}
        mosque(1572,450,.82);
        /* Crescent, built from a cut-out disk. */
        c.fillStyle=gold;c.beginPath();c.arc(390,237,44,.5,5.7);c.quadraticCurveTo(363,239,420,262);c.closePath();c.fill();
        /* Small original sun, horizon and crescent icons, no image assets. */
        function prayerIcon(n,x,y) {
            var color=['#d69b36','#e4ac32','#c38538','#b25c57','#355b79'][n];
            c.save();c.translate(x,y);c.strokeStyle=color;c.fillStyle=color;c.lineWidth=2;
            if(n===4){c.beginPath();c.arc(0,0,12,.4,5.9);c.quadraticCurveTo(-1,-3,7,-10);c.quadraticCurveTo(-6,-6,-3,4);c.quadraticCurveTo(0,10,11,5);c.closePath();c.fill();}
            else {
                if(n===0||n===3){c.beginPath();c.arc(0,3,7,Math.PI,0);c.fill();c.beginPath();c.moveTo(-14,4);c.lineTo(14,4);c.moveTo(-10,9);c.lineTo(10,9);c.stroke();}
                else {c.beginPath();c.arc(0,0,6,0,Math.PI*2);c.fill();}
                for(var a=0;a<8;a++){var an=a*Math.PI/4;if((n===0||n===3)&&Math.sin(an)>.1)continue;c.beginPath();c.moveTo(Math.cos(an)*10,Math.sin(an)*10);c.lineTo(Math.cos(an)*14,Math.sin(an)*14);c.stroke();}
            }
            c.restore();
        }
        text('جدول متابعة الصلوات',950,238,78,ink,true);
        text('٤٠ يوماً لمتابعة الصلوات الخمس',900,355,43,navy,true);
        text('﴿ وَأَقِمِ الصَّلَاةَ إِنَّ الصَّلَاةَ تَنْهَىٰ عَنِ الْفَحْشَاءِ وَالْمُنكَرِ ﴾',900,460,33);
        text('[العنكبوت: ٤٥]',900,511,28,navy);
        for(i=0;i<40;i++)for(p=0;p<5;p++)if(done[i+'-'+p])count++;
        text((demo?'معاينة ببيانات تجريبية · ':'')+'تم تسجيل '+digits(count)+' من ٢٠٠ صلاة',900,612,30,navy,true);
        var rowColors=['#fff0c9','#fff4d8','#f4e8d4','#f5dfd9','#e1e9f2'];
        var names=['الفجر','الظهر','العصر','المغرب','العشاء'], x0=365, y0=660, cw=178, ch=263, gap=12;
        for(i=0;i<40;i++) {
            var row=Math.floor(i/7), col=i%7, x=x0+(6-col-(row===5?2:0))*(cw+gap), y=y0+row*(ch+19);
            c.fillStyle='rgba(66,51,29,.12)';c.fillRect(x+4,y+5,cw,ch);rect(x,y,cw,ch,'#fffcf4',gold);rect(x+4,y+4,cw-8,ch-8,null,'#d9c9a6');var hd=c.createLinearGradient(x,y,x+cw,y+44);hd.addColorStop(0,'#234a61');hd.addColorStop(1,'#36768a');rect(x,y,cw,44,hd);
            text('اليوم '+digits(i+1),x+cw/2,y+23,30,'#ffffff',true);
            for(p=0;p<5;p++){
                var yy=y+74+p*40, on=!!done[i+'-'+p];
                c.fillStyle=on?'#deecdf':rowColors[p];c.fillRect(x+7,yy-17,cw-14,34);
                c.textAlign='right';c.direction='rtl';c.font='25px APLPoster, Arial';c.fillStyle=ink;c.fillText(names[p],x+cw-14,yy+1);
                prayerIcon(p,x+61,yy);
                rect(x+13,yy-12,24,24,on?'#2e685a':null,on?'#2e685a':'#a69e8b');
                if(on){c.strokeStyle='#ffffff';c.lineWidth=3;c.beginPath();c.moveTo(x+18,yy);c.lineTo(x+23,yy+5);c.lineTo(x+32,yy-6);c.stroke();}
            }
        }
        var heads=['الأيام ١ إلى ٧','الأيام ٨ إلى ١٤','الأيام ١٥ إلى ٢١','الأيام ٢٢ إلى ٢٨','الأيام ٢٩ إلى ٣٥','الأيام ٣٦ إلى ٤٠'];
        var notes=[['ابدأ بخطوة','واستعن بالله'],['واصل طريقك','ولا تيأس'],['كل صلاة','خطوة إلى الخير'],['اجعل الصلاة','جزءًا من يومك'],['حافظ على','ما بدأت'],['اللهم ثبّتنا','على الصلاة']];
        function noteFrame(x,y,w,h){c.beginPath();c.moveTo(x+w*.5,y-10);c.quadraticCurveTo(x+w*.75,y-7,x+w*.8,y+10);c.quadraticCurveTo(x+w+10,y+5,x+w,y+60);c.quadraticCurveTo(x+w+22,y+h*.5,x+w,y+h-60);c.quadraticCurveTo(x+w+10,y+h-5,x+w*.8,y+h-10);c.quadraticCurveTo(x+w*.5,y+h+27,x+w*.2,y+h-10);c.quadraticCurveTo(x-10,y+h-5,x,y+h-60);c.quadraticCurveTo(x-22,y+h*.5,x,y+60);c.quadraticCurveTo(x-10,y+5,x+w*.2,y+10);c.quadraticCurveTo(x+w*.25,y-7,x+w*.5,y-10);c.closePath();c.fillStyle='#f7efdd';c.fill();c.strokeStyle=gold;c.lineWidth=3;c.stroke();}
        for(i=0;i<6;i++){var sy=y0+i*(ch+19);noteFrame(120,sy,210,ch);star(225,sy+34,18,i===4?5:8,navy);text(heads[i],225,sy+76,23,navy,true);text(notes[i][0],225,sy+132,28);text(notes[i][1],225,sy+173,28);text('♥',225,sy+226,26,navy);}
        /* Original closed Quran and prayer beads in the final open corner. */
        c.save();c.translate(1490,2240);c.rotate(-.19);rect(-138,-83,276,178,'#bba16b','#264a5b');rect(-145,-98,286,177,'#214c64',gold);rect(-129,-83,254,147,null,gold);rect(-121,-75,238,131,null,gold);c.strokeStyle=gold;for(var v=-100;v<120;v+=25){diamond(v,-59,10);diamond(v,38,10);}c.save();c.scale(1.5,1);star(0,-7,40,8,null,gold);c.restore();text('القرآن الكريم',0,-8,23,'#e8d59b',true);c.restore();
        lantern(1640,2125,.72,true);c.strokeStyle='#6e593d';c.beginPath();for(var bead=0;bead<23;bead++){var angle=bead/22*Math.PI*1.8,bx=1440+Math.cos(angle)*128,by=2340+Math.sin(angle)*32;if(bead===0)c.moveTo(bx,by);else c.lineTo(bx,by);}c.stroke();for(bead=0;bead<23;bead++){angle=bead/22*Math.PI*1.8;bx=1440+Math.cos(angle)*128;by=2340+Math.sin(angle)*32;c.fillStyle=bead%2?'#2a4d5a':'#456f79';c.beginPath();c.arc(bx,by,9,0,Math.PI*2);c.fill();}
        noteFrame(340,2390,1320,87);
        text('اللهم اجعل هذه الأيام بداية للمحافظة على الصلاة مدى الحياة',1000,2428,32,navy,true);
        text('سجل شخصي من إدخال صاحبه، وليس شهادة رسمية أو حكماً على أداء الصلاة.',900,2512,23);
        return cv;
    }
    APL.trackPoster={canvas:canvas};
}(window));
