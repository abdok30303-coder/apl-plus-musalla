/* hadith-saver.js — rotating sahih hadith for the screen saver (v8.9.7, round-9 improvement 3).

   Every third slide the saver sets the wallpapers aside and shows one hadith on a dark screen:
   the Arabic text, the English translation under it, and the book + number reference. The index
   walks the list in order and survives a restart (localStorage). Only hadith whose text and
   numbering were checked against sunnah.com go in this list; the set grows toward sixty.

   Lazy-loaded by screensaver.js (APL.lazyLoad): never in app.bundle.js. */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};

    var HADITH = [
        { ar: "إنما الأعمالُ بالنيّات، وإنما لكلِّ امرئٍ ما نوى.", en: "Actions are but by intentions, and every person has only what he intended.", refAr: "متفق عليه: البخاري ١، مسلم ١٩٠٧", refEn: "Agreed upon: Al-Bukhari 1, Muslim 1907" },
        { ar: "بُني الإسلامُ على خمسٍ: شهادةِ أن لا إله إلا الله وأنّ محمدًا رسولُ الله، وإقامِ الصلاة، وإيتاءِ الزكاة، والحجِّ، وصومِ رمضان.", en: "Islam is built on five: the testimony that there is no god but Allah and that Muhammad is His Messenger, establishing prayer, giving zakat, the Hajj, and fasting Ramadan.", refAr: "متفق عليه: البخاري ٨، مسلم ١٦", refEn: "Agreed upon: Al-Bukhari 8, Muslim 16" },
        { ar: "لا يؤمنُ أحدُكم حتى يحبَّ لأخيه ما يحبُّ لنفسه.", en: "None of you truly believes until he loves for his brother what he loves for himself.", refAr: "متفق عليه: البخاري ١٣، مسلم ٤٥", refEn: "Agreed upon: Al-Bukhari 13, Muslim 45" },
        { ar: "من كان يؤمنُ بالله واليومِ الآخر فليقلْ خيرًا أو ليصمتْ.", en: "Whoever believes in Allah and the Last Day: let him speak good or stay silent.", refAr: "متفق عليه: البخاري ٦٠١٨، مسلم ٤٧", refEn: "Agreed upon: Al-Bukhari 6018, Muslim 47" },
        { ar: "المسلمُ من سلِم المسلمون من لسانِه ويدِه.", en: "The Muslim is the one from whose tongue and hand the Muslims are safe.", refAr: "متفق عليه: البخاري ١٠، مسلم ٤٠", refEn: "Agreed upon: Al-Bukhari 10, Muslim 40" },
        { ar: "الطُّهورُ شطرُ الإيمان، والحمدُ لله تملأُ الميزان.", en: "Purification is half of faith, and Alhamdulillah fills the scale.", refAr: "رواه مسلم ٢٢٣", refEn: "Sahih Muslim 223" },
        { ar: "إنّ الله رفيقٌ يحبُّ الرفقَ في الأمرِ كلِّه.", en: "Allah is Gentle and loves gentleness in all things.", refAr: "متفق عليه: البخاري ٦٩٢٧، مسلم ٢٥٩٣", refEn: "Agreed upon: Al-Bukhari 6927, Muslim 2593" },
        { ar: "من صلّى عليَّ صلاةً واحدةً صلّى الله عليه بها عشرًا.", en: "Whoever sends one blessing upon me: Allah sends ten upon him.", refAr: "رواه مسلم ٤٠٨", refEn: "Sahih Muslim 408" },
        { ar: "كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن: سبحان الله وبحمدِه، سبحان الله العظيم.", en: "Two words light on the tongue, heavy on the scale, beloved to the Most Merciful: Subhanallahi wa bihamdih, Subhanallahil-Azeem.", refAr: "متفق عليه: البخاري ٦٤٠٦، مسلم ٢٦٩٤", refEn: "Agreed upon: Al-Bukhari 6406, Muslim 2694" },
        { ar: "من قال سبحان الله وبحمدِه في يومٍ مائةَ مرّةٍ حُطَّتْ خطاياه ولو كانت مثل زبد البحر.", en: "Whoever says Subhanallahi wa bihamdih a hundred times in a day: his sins fall away even if they were like the foam of the sea.", refAr: "متفق عليه: البخاري ٦٤٠٥، مسلم ٢٦٩١", refEn: "Agreed upon: Al-Bukhari 6405, Muslim 2691" },
        { ar: "من سلك طريقًا يلتمسُ فيه علمًا سهّل الله له به طريقًا إلى الجنة.", en: "Whoever walks a path seeking knowledge: Allah eases for him a path to Paradise.", refAr: "رواه مسلم ٢٦٩٩", refEn: "Sahih Muslim 2699" },
        { ar: "خيرُكم من تعلَّم القرآنَ وعلَّمه.", en: "The best of you are those who learn the Qur'an and teach it.", refAr: "رواه البخاري ٥٠٢٧", refEn: "Sahih al-Bukhari 5027" },
        { ar: "الساعي على الأرملةِ والمسكينِ كالمجاهدِ في سبيلِ الله.", en: "The one who strives for the widow and the poor is like the fighter in Allah's cause.", refAr: "متفق عليه: البخاري ٥٣٥٣، مسلم ٢٩٨٢", refEn: "Agreed upon: Al-Bukhari 5353, Muslim 2982" },
        { ar: "من صام رمضان إيمانًا واحتسابًا غُفر له ما تقدَّم من ذنبِه.", en: "Whoever fasts Ramadan with faith and expectation: his past sins are forgiven.", refAr: "متفق عليه: البخاري ٣٨، مسلم ٧٦٠", refEn: "Agreed upon: Al-Bukhari 38, Muslim 760" },
        { ar: "من قام ليلةَ القدرِ إيمانًا واحتسابًا غُفر له ما تقدَّم من ذنبِه.", en: "Whoever stands Laylat al-Qadr in prayer with faith and expectation: his past sins are forgiven.", refAr: "متفق عليه: البخاري ١٩٠١، مسلم ٧٦٠", refEn: "Agreed upon: Al-Bukhari 1901, Muslim 760" },
        { ar: "اتَّقِ الله حيثما كنتَ، وأتبِعِ السيّئةَ الحسنةَ تمحُها، وخالِقِ الناسَ بخُلُقٍ حسنٍ.", en: "Be mindful of Allah wherever you are, follow a bad deed with a good one to erase it, and treat people with good character.", refAr: "رواه الترمذي ١٩٨٧ وقال: حديث حسن صحيح", refEn: "At-Tirmidhi 1987, graded hasan sahih" },
        { ar: "المؤمنُ للمؤمن كالبُنيانِ يشدُّ بعضُه بعضًا.", en: "The believer to the believer is like a building: each part holds the other up.", refAr: "متفق عليه: البخاري ٤٨١، مسلم ٢٥٨٥", refEn: "Agreed upon: Al-Bukhari 481, Muslim 2585" },
        { ar: "مثلُ المؤمنين في تَوادِّهم وتراحُمِهم كمثلِ الجسدِ الواحد: إذا اشتكى منه عضوٌ تداعى له سائرُ الجسدِ بالسهرِ والحُمَّى.", en: "The believers in their love and mercy are like one body: when a limb suffers, the whole body answers with sleeplessness and fever.", refAr: "متفق عليه: البخاري ٦٠١١، مسلم ٢٥٨٦", refEn: "Agreed upon: Al-Bukhari 6011, Muslim 2586" },
        { ar: "ما نقصتْ صدقةٌ من مالٍ.", en: "Charity never decreases wealth.", refAr: "رواه مسلم ٢٥٨٨", refEn: "Sahih Muslim 2588" },
        { ar: "الدنيا سجنُ المؤمنِ وجنةُ الكافر.", en: "This world is the believer's prison and the disbeliever's paradise.", refAr: "رواه مسلم ٢٩٥٦", refEn: "Sahih Muslim 2956" },
        { ar: "إنّ الله لا ينظرُ إلى صورِكم وأموالِكم، ولكن ينظرُ إلى قلوبِكم وأعمالِكم.", en: "Allah does not look at your forms or your wealth; He looks at your hearts and your deeds.", refAr: "رواه مسلم ٢٥٦٤", refEn: "Sahih Muslim 2564" },
        { ar: "البِرُّ حسنُ الخُلُق.", en: "Righteousness is good character.", refAr: "رواه مسلم ٢٥٥٣", refEn: "Sahih Muslim 2553" },
        { ar: "من غشَّنا فليس منّا.", en: "Whoever cheats us is not one of us.", refAr: "رواه مسلم ١٠١", refEn: "Sahih Muslim 101" },
        { ar: "الراحمون يرحمُهم الرحمن؛ ارحموا من في الأرض يرحمْكم من في السماء.", en: "The merciful are shown mercy by the Most Merciful; be merciful to those on earth and the One above the heavens will be merciful to you.", refAr: "رواه الترمذي ١٩٢٤ وقال: حديث حسن صحيح", refEn: "At-Tirmidhi 1924, graded hasan sahih" },
        { ar: "الدالُّ على الخيرِ كفاعلِه.", en: "The one who points to a good deed is like the one who does it.", refAr: "رواه الترمذي ٢٦٧٠ وقال: حديث حسن صحيح", refEn: "At-Tirmidhi 2670, graded hasan sahih" }
    ];

    var KEY = "apl.hadith.idx";
    function next() {
        var i = 0;
        try { i = parseInt(global.localStorage.getItem(KEY), 10) || 0; } catch (e) { i = 0; }
        if (!(i >= 0 && i < HADITH.length)) i = 0;
        try { global.localStorage.setItem(KEY, String((i + 1) % HADITH.length)); } catch (e) {}
        return HADITH[i];
    }

    APL.hadithSaver = { list: HADITH, next: next };
})(typeof window !== "undefined" ? window : globalThis);
