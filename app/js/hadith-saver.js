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
        { ar: "إنّ الله لا ينظرُ إلى صورِكم وأموالِكم، ولكن ينظرُ إلى قلوبِكم وأعمالِكم.", en: "Allah does not look at your forms or your wealth; He looks at your hearts and your deeds.", refAr: "رواه مسلم ٢٥٦٤ (ج)", refEn: "Sahih Muslim 2564c" },
        { ar: "البِرُّ حسنُ الخُلُق.", en: "Righteousness is good character.", refAr: "رواه مسلم ٢٥٥٣", refEn: "Sahih Muslim 2553" },
        { ar: "من غشَّنا فليس منّا.", en: "Whoever cheats us is not one of us.", refAr: "رواه مسلم ١٠١", refEn: "Sahih Muslim 101" },
        { ar: "الراحمون يرحمُهم الرحمن؛ ارحموا من في الأرض يرحمْكم من في السماء.", en: "The merciful are shown mercy by the Most Merciful; be merciful to those on earth and the One above the heavens will be merciful to you.", refAr: "رواه الترمذي ١٩٢٤ وقال: حديث حسن صحيح", refEn: "At-Tirmidhi 1924, graded hasan sahih" },
        { ar: "الدالُّ على الخيرِ كفاعلِه.", en: "The one who points to a good deed is like the one who does it.", refAr: "رواه الترمذي ٢٦٧٠ وقال: حديث حسن صحيح", refEn: "At-Tirmidhi 2670, graded hasan sahih" },
        { ar: "اللهمَّ أنتَ ربّي لا إلهَ إلا أنتَ، خلقتَني وأنا عبدُك، وأنا على عهدِك ووعدِك ما استطعتُ... من قالها من النهارِ موقنًا بها فمات من يومِه قبل أن يُمسيَ فهو من أهلِ الجنّةِ.", en: "O Allah, You are my Lord, there is no god but You; You created me and I am Your servant... whoever says it during the day, certain of it, and dies that day before evening is among the people of Paradise.", refAr: "رواه البخاري ٦٣٠٦", refEn: "Sahih al-Bukhari 6306" },
        { ar: "واللهِ إنّي لأستغفرُ اللهَ وأتوبُ إليه في اليومِ أكثرَ من سبعين مرّةً.", en: "By Allah, I seek Allah's forgiveness and turn to Him more than seventy times a day.", refAr: "رواه البخاري ٦٣٠٧", refEn: "Sahih al-Bukhari 6307" },
        { ar: "من قال: لا إلهَ إلا اللهُ وحدَه لا شريكَ له، له المُلكُ وله الحمدُ وهو على كلِّ شيءٍ قديرٌ، في يومٍ مائةَ مرّةٍ، كانت له عدلَ عشرِ رقابٍ، وكُتبت له مائةُ حسنةٍ، ومُحيت عنه مائةُ سيّئةٍ...", en: "Whoever says La ilaha illallah, alone, without partner, His is the dominion and the praise, and He is over all things able, a hundred times a day: the reward of freeing ten slaves, a hundred good deeds written, a hundred sins erased...", refAr: "متفق عليه: مسلم ٢٦٩١، البخاري ٦٤٠٣", refEn: "Agreed upon: Muslim 2691, Al-Bukhari 6403" },
        { ar: "قال لأبيِّ بنِ كعبٍ: أتدري أيُّ آيةٍ في كتابِ اللهِ أعظمُ؟ قال: اللهُ لا إلهَ إلا هو الحيُّ القيّومُ...", en: "He asked Ubayy ibn Ka'b: do you know which verse in Allah's Book is the greatest? He said: Allah, there is no god but He, the Ever-Living, the Sustainer...", refAr: "رواه مسلم ٨١٠", refEn: "Sahih Muslim 810" },
        { ar: "من قرأ حرفًا من كتابِ اللهِ فله به حسنةٌ، والحسنةُ بعشرِ أمثالِها.", en: "Whoever reads one letter of Allah's Book has a good deed for it, and a good deed is multiplied tenfold.", refAr: "رواه الترمذي ٢٩١٠ وقال: حديث حسن صحيح", refEn: "At-Tirmidhi 2910, graded hasan sahih" },
        { ar: "لا تحاسَدوا ولا تباغَضوا ولا تدابَروا، وكونوا عبادَ اللهِ إخوانًا.", en: "Do not envy one another, hate one another, or shun one another; be Allah's servants, brothers.", refAr: "متفق عليه: البخاري ٦٠٦٤، مسلم ٢٥٥٩", refEn: "Agreed upon: Al-Bukhari 6064, Muslim 2559" },
        { ar: "المسلمُ أخو المسلمِ: لا يظلمُه ولا يخذلُه ولا يحقرُه.", en: "The Muslim is the Muslim's brother: he does not wrong him, forsake him, or despise him.", refAr: "رواه مسلم ٢٥٦٤ (أ)", refEn: "Sahih Muslim 2564a" },
        { ar: "لا يؤمنُ أحدُكم حتى أكونَ أحبَّ إليه من والدِه وولدِه والناسِ أجمعينَ.", en: "None of you truly believes until I am dearer to him than his father, his child, and all people.", refAr: "متفق عليه: البخاري ١٥، مسلم ٤٤", refEn: "Agreed upon: Al-Bukhari 15, Muslim 44" },
        { ar: "الإيمانُ بضعٌ وسبعون شعبةً... والحياءُ شعبةٌ من الإيمانِ.", en: "Faith has seventy-some branches... and modesty is a branch of faith.", refAr: "رواه مسلم ٣٥ (بضع وسبعون)، والبخاري ٩ (بضع وستون)", refEn: "Sahih Muslim 35 (seventy-some); Al-Bukhari 9 (sixty-some)" },
        { ar: "إنّ ممّا أدركَ الناسُ من كلامِ النبوّةِ الأولى: إذا لم تستحِ فاصنعْ ما شئتَ.", en: "Among what people caught of the words of the first prophethood: if you feel no shame, do as you wish.", refAr: "رواه البخاري ٣٤٨٣", refEn: "Sahih al-Bukhari 3483" },
        { ar: "ما زال جبريلُ يوصيني بالجارِ حتى ظننتُ أنّه سيُورِّثُه.", en: "Jibril kept urging me about the neighbor until I thought he would make him an heir.", refAr: "متفق عليه: البخاري ٦٠١٤، مسلم ٢٦٢٤", refEn: "Agreed upon: Al-Bukhari 6014, Muslim 2624" },
        { ar: "تبسُّمُك في وجهِ أخيك صدقةٌ.", en: "Your smile in your brother's face is charity.", refAr: "رواه الترمذي ١٩٥٦ وقال: حديث حسن", refEn: "At-Tirmidhi 1956, graded hasan" },
        { ar: "لا تدخلونَ الجنّةَ حتى تؤمنوا، ولا تؤمنونَ حتى تحابُّوا؛ أفشوا السلامَ بينكم.", en: "You will not enter Paradise until you believe, and you will not believe until you love one another; spread the salam among you.", refAr: "رواه مسلم ٥٤", refEn: "Sahih Muslim 54" },
        { ar: "من حُسنِ إسلامِ المرءِ تركُه ما لا يعنيهِ.", en: "Part of the goodness of a person's Islam is leaving what does not concern him.", refAr: "رواه الترمذي ٢٣١٧ وقال: حديث حسن", refEn: "At-Tirmidhi 2317, graded hasan" },
        { ar: "يسِّروا ولا تعسِّروا، وبشِّروا ولا تنفِّروا.", en: "Make things easy, not hard; give glad tidings, do not drive people away.", refAr: "متفق عليه: مسلم ١٧٣٤، البخاري ٦٩", refEn: "Agreed upon: Muslim 1734, Al-Bukhari 69" },
        { ar: "إنّ اللهَ كتبَ الإحسانَ على كلِّ شيءٍ.", en: "Allah has prescribed excellence in everything.", refAr: "رواه مسلم ١٩٥٥", refEn: "Sahih Muslim 1955" },
        { ar: "ما من مسلمٍ يغرسُ غرسًا أو يزرعُ زرعًا فيأكلُ منه طيرٌ أو إنسانٌ أو بهيمةٌ إلا كان له به صدقةٌ.", en: "No Muslim plants a tree or sows a crop from which a bird, person, or beast eats, without it being charity for him.", refAr: "متفق عليه: البخاري ٢٣٢٠، مسلم ١٥٥٣", refEn: "Agreed upon: Al-Bukhari 2320, Muslim 1553" },
        { ar: "أحبُّ الأعمالِ إلى اللهِ أدومُها وإن قلَّ.", en: "The most beloved deeds to Allah are the most constant, even if small.", refAr: "متفق عليه: مسلم ٧٨٣ (ب)، البخاري ٦٤٦٤", refEn: "Agreed upon: Muslim 783b, Al-Bukhari 6464" },
        { ar: "أحبُّ الصلاةِ إلى اللهِ صلاةُ داودَ، وأحبُّ الصيامِ إلى اللهِ صيامُ داودَ.", en: "The most beloved prayer to Allah is Dawud's prayer, and the most beloved fasting to Allah is Dawud's fasting.", refAr: "متفق عليه: مسلم ١١٥٩، البخاري ٣٤٢٠", refEn: "Agreed upon: Muslim 1159, Al-Bukhari 3420" },
        { ar: "الصيامُ جُنّةٌ.", en: "Fasting is a shield.", refAr: "متفق عليه: مسلم ١١٥١، البخاري ١٨٩٤", refEn: "Agreed upon: Muslim 1151, Al-Bukhari 1894" },
        { ar: "من لم يدعْ قولَ الزورِ والعملَ به فليس للهِ حاجةٌ في أن يدعَ طعامَه وشرابَه.", en: "Whoever does not give up false speech and acting on it: Allah has no need of his giving up food and drink.", refAr: "رواه البخاري ١٩٠٣", refEn: "Sahih al-Bukhari 1903" },
        { ar: "إذا جاءَ رمضانُ فُتِّحت أبوابُ الجنّةِ، وأُغلِقت أبوابُ النارِ، وصُفِّدت الشياطينُ.", en: "When Ramadan comes, the gates of Paradise are opened, the gates of the Fire are shut, and the devils are chained.", refAr: "متفق عليه: البخاري ٣٢٧٧، مسلم ١٠٧٩", refEn: "Agreed upon: Al-Bukhari 3277, Muslim 1079" },
        { ar: "أفطرَ عندَكم الصائمونَ، وأكلَ طعامَكم الأبرارُ، وصلّت عليكمُ الملائكةُ.", en: "The fasting broke their fast with you, the righteous ate your food, and the angels prayed for you.", refAr: "رواه أبو داود ٣٨٥٤ وصحّحه أهل العلم", refEn: "Abu Dawud 3854, graded sahih" },
        { ar: "الصلواتُ الخمسُ، والجمعةُ إلى الجمعةِ، كفّارةٌ لما بينهنَّ ما لم تُغشَ الكبائرُ.", en: "The five prayers, and Friday to Friday, erase what is between them, so long as major sins are avoided.", refAr: "رواه مسلم ٢٣٣ (أ)", refEn: "Sahih Muslim 233a" },
        { ar: "أرأيتُم لو أنّ نهرًا ببابِ أحدِكم يغتسلُ منه كلَّ يومٍ خمسَ مرّاتٍ، هل يبقى من دَرَنِه شيءٌ؟ ذلك مثلُ الصلواتِ الخمسِ.", en: "If there were a river at your door and you bathed in it five times a day, would any filth remain? That is the likeness of the five prayers.", refAr: "متفق عليه: البخاري ٥٢٨، مسلم ٦٦٧", refEn: "Agreed upon: Al-Bukhari 528, Muslim 667" },
        { ar: "أقربُ ما يكونُ العبدُ من ربِّه وهو ساجدٌ، فأكثِروا الدعاءَ.", en: "The closest a servant is to his Lord is while prostrating, so make much dua.", refAr: "رواه مسلم ٤٨٢", refEn: "Sahih Muslim 482" },
        { ar: "من توضّأَ فأحسنَ الوضوءَ خرجتْ خطاياه من جسدِه حتى تخرجَ من تحتِ أظفارِه.", en: "Whoever performs wudu well: his sins leave his body until they come out from under his nails.", refAr: "رواه مسلم ٢٤٥", refEn: "Sahih Muslim 245" },
        { ar: "من صلّى البردينِ دخلَ الجنّةَ.", en: "Whoever prays the two cool-time prayers (Fajr and Asr) enters Paradise.", refAr: "متفق عليه: البخاري ٥٧٤، مسلم ٦٣٥", refEn: "Agreed upon: Al-Bukhari 574, Muslim 635" },
        { ar: "من صلّى ثنتَي عشرةَ ركعةً في يومٍ وليلةٍ بُنيَ له بهنَّ بيتٌ في الجنّةِ.", en: "Whoever prays twelve rak'ahs in a day and night: a house is built for him in Paradise.", refAr: "رواه مسلم ٧٢٨", refEn: "Sahih Muslim 728" },
        { ar: "الحجُّ عرفةُ.", en: "Hajj is Arafah.", refAr: "رواه الترمذي ٨٨٩ وقال: حديث حسن صحيح", refEn: "At-Tirmidhi 889, graded hasan sahih" },
        { ar: "العمرةُ إلى العمرةِ كفّارةٌ لما بينهما، والحجُّ المبرورُ ليس له جزاءٌ إلا الجنّةُ.", en: "Umrah to Umrah erases what is between them, and an accepted Hajj has no reward but Paradise.", refAr: "متفق عليه: البخاري ١٧٧٣، مسلم ١٣٤٩", refEn: "Agreed upon: Al-Bukhari 1773, Muslim 1349" },
        { ar: "إنّ اللهَ يبعثُ لهذه الأمّةِ على رأسِ كلِّ مائةِ سنةٍ من يجدِّدُ لها دينَها.", en: "Allah raises for this ummah, at the head of every hundred years, one who renews its religion.", refAr: "رواه أبو داود ٤٢٩١ وصحّحه أهل العلم", refEn: "Abu Dawud 4291, graded sahih" },
        { ar: "لا يزالُ الناسُ بخيرٍ ما عجّلوا الفطورَ.", en: "People remain in goodness as long as they hasten the iftar.", refAr: "متفق عليه: البخاري ١٩٥٧، مسلم ١٠٩٨", refEn: "Agreed upon: Al-Bukhari 1957, Muslim 1098" },
        { ar: "تسحَّروا فإنّ في السحورِ بركةً.", en: "Take suhoor, for there is blessing in suhoor.", refAr: "متفق عليه: البخاري ١٩٢٣، مسلم ١٠٩٥", refEn: "Agreed upon: Al-Bukhari 1923, Muslim 1095" },
        { ar: "من أحبَّ أن يُبسَطَ له في رزقِه، ويُنسأَ له في أثرِه، فليصلْ رحمَه.", en: "Whoever would like his provision expanded and his life extended: let him keep ties of kinship.", refAr: "متفق عليه: البخاري ٥٩٨٦، مسلم ٢٥٥٧", refEn: "Agreed upon: Al-Bukhari 5986, Muslim 2557" }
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
