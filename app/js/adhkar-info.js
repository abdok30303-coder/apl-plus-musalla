/* adhkar-info.js - English text, virtue and source of each morning/evening dhikr (v8.7.69).
   The Arabic texts stay in adhkar.js. The virtues below are only ones that a named hadith states; a dhikr with none gets no virtue line. */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};

    var EN = {
        kursi: "Allah! There is no deity except Him, the Ever-Living, the Sustainer of all existence. Neither drowsiness overtakes Him nor sleep. To Him belongs whatever is in the heavens and whatever is on the earth. Who is there that can intercede with Him except by His permission? He knows what is before them and what will be after them, and they encompass nothing of His knowledge except for what He wills. His Kursi extends over the heavens and the earth, and their preservation tires Him not. And He is the Most High, the Most Great. (Al-Baqarah 2:255)",
        fitraM: "We have reached the morning upon the natural religion of Islam, the word of sincere devotion, the religion of our Prophet Muhammad (peace be upon him) and the creed of our father Ibrahim, upright and Muslim, and he was not of the polytheists.",
        fitraE: "We have reached the evening upon the natural religion of Islam, the word of sincere devotion, the religion of our Prophet Muhammad (peace be upon him) and the creed of our father Ibrahim, upright and Muslim, and he was not of the polytheists.",
        rida: "I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad (peace be upon him) as my Prophet.",
        ilm: "O Allah, I ask You for beneficial knowledge, good provision, and accepted deeds.",
        bikaM: "O Allah, by You we have reached the morning, and by You we reach the evening; by You we live and by You we die, and to You is the resurrection.",
        bikaE: "O Allah, by You we have reached the evening, and by You we reach the morning; by You we live and by You we die, and to You is the final return.",
        lailaha1: "There is no deity but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things.",
        yahayy: "O Ever-Living, O Sustainer, in Your mercy I seek relief. Set right all my affairs, and do not leave me to myself even for the blink of an eye.",
        sayyid: "O Allah, You are my Lord; there is no deity but You. You created me and I am Your servant, and I keep Your covenant and promise as best I can. I seek refuge in You from the evil of what I have done. I acknowledge Your favor upon me and I acknowledge my sin, so forgive me, for none forgives sins but You.",
        fatir: "O Allah, Originator of the heavens and the earth, Knower of the unseen and the seen, Lord and Sovereign of all things: I bear witness that there is no deity but You. I seek refuge in You from the evil of my soul, from the evil of Satan and his polytheism, and from bringing harm upon myself or bringing it upon a Muslim.",
        asbahnaM: "We have reached the morning and the dominion belongs to Allah. Praise is to Allah; there is no deity but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. I ask You for the good of this day and the good of what follows it, and I seek refuge in You from the evil of this day and the evil of what follows it. I seek refuge in You from laziness and the evil of old age, and from the punishment of the Fire and the punishment of the grave.",
        asbahnaE: "We have reached the evening and the dominion belongs to Allah. Praise is to Allah; there is no deity but Allah alone, with no partner. O Allah, I ask You for the good of this night and the good of what follows it, and I seek refuge in You from the evil of this night and the evil of what follows it. O Allah, I seek refuge in You from laziness and the evil of old age, and from punishment in the Fire and punishment in the grave.",
        afw: "O Allah, I ask You for pardon and well-being in this world and the Hereafter. O Allah, I ask You for pardon and well-being in my religion, my worldly affairs, my family and my wealth. O Allah, conceal my faults and calm my fears. O Allah, protect me from before me and behind me, from my right and my left, and from above me, and I seek refuge in Your greatness from being struck down from beneath me.",
        bismillah: "In the name of Allah, with whose name nothing on the earth or in the heavens can cause harm, and He is the All-Hearing, the All-Knowing. (three times)",
        adad: "Glory be to Allah as many times as His creation, Glory be to Allah as much as pleases Him, Glory be to Allah as much as the weight of His Throne, Glory be to Allah as much as the ink of His words. (three times)",
        audhu: "I seek refuge in the perfect words of Allah from the evil of what He has created. (three times)",
        afini: "O Allah, grant me health in my body. O Allah, grant me health in my hearing. O Allah, grant me health in my sight. There is no deity but You. O Allah, I seek refuge in You from disbelief and poverty. O Allah, I seek refuge in You from the punishment of the grave. There is no deity but You. (three times)",
        quls: "Recite the surahs Al-Ikhlas, Al-Falaq and An-Nas. (three times)",
        hasbi: "Sufficient for me is Allah; there is no deity except Him. On Him I have relied, and He is the Lord of the Great Throne. (At-Tawbah 9:129) (seven times)",
        ushM: "O Allah, I have reached the morning calling You to witness, and calling to witness the bearers of Your Throne, Your angels and all Your creation, that You are Allah, there is no deity but You alone, with no partner, and that Muhammad is Your servant and Messenger. (four times)",
        ushE: "O Allah, I have reached the evening calling You to witness, and calling to witness the bearers of Your Throne, Your angels and all Your creation, that You are Allah, there is no deity but You alone, with no partner, and that Muhammad is Your servant and Messenger. (four times)",
        lailaha10: "There is no deity but Allah alone, with no partner. His is the dominion and His is the praise; He gives life and causes death, and He is able to do all things. (ten times)",
        subhan100: "Glory be to Allah and praise Him. Or: Glory be to Allah the Magnificent and praise Him. (one hundred times or more)",
        istighfar: "I seek the forgiveness of Allah. (one hundred times)",
        tasbih100: "Glory be to Allah, praise be to Allah, Allah is the Greatest. There is no deity but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. (one hundred times or more)"
    };

    /* virtue: [Arabic, English, reference Arabic, reference English] - only what the cited hadith itself says */
    var V = {
        kursi: ["من قرأها إذا أوى إلى فراشه ليلاً لم يزل عليه من الله حافظ، ولا يقربه شيطان حتى يصبح.", "Whoever recites it at night: a guardian from Allah stays with him, and no devil comes near him until morning.", "صحيح البخاري 2311", "Sahih al-Bukhari 2311"],
        rida: ["من رضي بالله رباً وبالإسلام ديناً وبمحمد صلى الله عليه وسلم رسولاً وجبت له الجنة.", "Whoever is pleased with Allah as Lord, Islam as religion and Muhammad (peace be upon him) as Messenger, Paradise becomes due for him.", "صحيح مسلم 1884", "Sahih Muslim 1884"],
        lailaha1: ["كان له مثل أجر من أعتق رقبة من ولد إسماعيل، وكُتبت له عشر حسنات، وحُطّت عنه عشر سيئات، ورُفع عشر درجات، وكان في حرز من الشيطان حتى يمسي. ومن قالها إذا أمسى فمثل ذلك حتى يصبح.", "He gets the reward of freeing a slave from the descendants of Isma'il, ten good deeds are written for him, ten sins are removed, he is raised ten degrees, and he is guarded from Satan until evening. Whoever says it in the evening gets the same until morning.", "سنن أبي داود 5077 (صححه الألباني)", "Sunan Abi Dawud 5077 (graded Sahih by al-Albani)"],
        yahayy: ["أوصى بها النبي صلى الله عليه وسلم ابنته فاطمة رضي الله عنها أن تقولها إذا أصبحت وإذا أمست.", "The Prophet (peace be upon him) advised his daughter Fatimah to say it every morning and evening.", "السنن الكبرى للنسائي (حسّنه الألباني في الصحيحة 227)", "An-Nasa'i, as-Sunan al-Kubra (graded Hasan by al-Albani, as-Sahihah 227)"],
        sayyid: ["من قالها من النهار موقناً بها فمات من يومه قبل أن يمسي فهو من أهل الجنة، ومن قالها من الليل وهو موقن بها فمات قبل أن يصبح فهو من أهل الجنة.", "Whoever says it during the day with firm faith and dies that day before evening is among the people of Paradise; and whoever says it at night with firm faith and dies before morning is among the people of Paradise.", "صحيح البخاري 6306", "Sahih al-Bukhari 6306"],
        fatir: ["أمر النبي صلى الله عليه وسلم أبا بكر رضي الله عنه أن يقولها إذا أصبح وإذا أمسى وإذا أخذ مضجعه.", "The Prophet (peace be upon him) told Abu Bakr to say it in the morning, in the evening and when going to bed.", "سنن أبي داود 5067 (صححه الألباني)، وجامع الترمذي 3392", "Sunan Abi Dawud 5067 (graded Sahih by al-Albani) and Jami' at-Tirmidhi 3392"],
        asbahna: ["كان النبي صلى الله عليه وسلم يقولها إذا أمسى، وكان يقولها أيضاً إذا أصبح.", "The Prophet (peace be upon him) used to say it in the evening, and he used to say it in the morning as well.", "صحيح مسلم 2723", "Sahih Muslim 2723"],
        afw: ["قال ابن عمر: لم يكن رسول الله صلى الله عليه وسلم يدع هؤلاء الكلمات حين يمسي وحين يصبح.", "Ibn Umar said: the Messenger of Allah (peace be upon him) never gave up these words, in the evening and in the morning.", "سنن أبي داود 5074 (صححه الألباني)، وسنن ابن ماجه 3871", "Sunan Abi Dawud 5074 (graded Sahih by al-Albani) and Sunan Ibn Majah 3871"],
        bismillah: ["من قالها ثلاثاً حين يمسي لم تصبه فجأة بلاء حتى يصبح، ومن قالها ثلاثاً حين يصبح لم تصبه فجأة بلاء حتى يمسي.", "Whoever says it three times in the evening, no sudden affliction will strike him until morning; and whoever says it three times in the morning, none will strike him until evening.", "سنن أبي داود 5088 (صححه الألباني)", "Sunan Abi Dawud 5088 (graded Sahih by al-Albani)"],
        adad: ["قال النبي صلى الله عليه وسلم لجويرية رضي الله عنها: لقد قلتُ بعدك أربع كلمات ثلاث مرات، لو وُزنت بما قلتِ منذ اليوم لوزنتهن.", "The Prophet (peace be upon him) told Juwayriyah: I said four words three times after I left you; if they were weighed against what you have said since this morning, they would outweigh it.", "صحيح مسلم 2726", "Sahih Muslim 2726"],
        audhu: ["قال النبي صلى الله عليه وسلم لمن لدغته عقرب ليلاً: أما لو قلتَ حين أمسيتَ: أعوذ بكلمات الله التامات من شر ما خلق، لم تضرك.", "The Prophet (peace be upon him) said to a man who was stung by a scorpion at night: had you said, when evening came, 'I seek refuge in the perfect words of Allah from the evil of what He has created', it would not have harmed you.", "صحيح مسلم 2709", "Sahih Muslim 2709"],
        quls: ["قال النبي صلى الله عليه وسلم: اقرأ قل هو الله أحد والمعوذتين حين تمسي وحين تصبح ثلاث مرات تكفيك من كل شيء.", "The Prophet (peace be upon him) said: recite Qul huwa Allahu ahad and the two Mu'awwidhat three times in the evening and in the morning; they will suffice you against everything.", "سنن أبي داود 5082 (حسّنه الألباني)", "Sunan Abi Dawud 5082 (graded Hasan by al-Albani)"],
        lailaha10: ["من قالها عشر مرات كان كمن أعتق أربعة أنفس من ولد إسماعيل.", "Whoever says it ten times is like one who freed four people from the descendants of Isma'il.", "صحيح مسلم 2693", "Sahih Muslim 2693"],
        subhan100: ["من قالها حين يصبح وحين يمسي مائة مرة لم يأتِ أحد يوم القيامة بأفضل مما جاء به إلا أحد قال مثل ما قال أو زاد عليه. ومن قالها في اليوم مائة مرة حُطّت خطاياه وإن كانت مثل زبد البحر.", "Whoever says it a hundred times in the morning and in the evening, no one will come on the Day of Resurrection with anything better, except one who said the same or more. Whoever says it a hundred times in a day, his sins are wiped away even if they are like the foam of the sea.", "صحيح مسلم 2692، وصحيح البخاري 6405", "Sahih Muslim 2692 and Sahih al-Bukhari 6405"],
        istighfar: ["قال النبي صلى الله عليه وسلم: يا أيها الناس توبوا إلى الله، فإني أتوب إلى الله في اليوم مائة مرة.", "The Prophet (peace be upon him) said: O people, repent to Allah, for I repent to Him a hundred times a day.", "صحيح مسلم 2702", "Sahih Muslim 2702"]
    };

    /* the order of each list in adhkar.js: [English text id, virtue id] */
    var MORNING = [["kursi","kursi"],["fitraM"],["rida","rida"],["ilm"],["bikaM"],["lailaha1","lailaha1"],["yahayy","yahayy"],["sayyid","sayyid"],["fatir","fatir"],["asbahnaM","asbahna"],["afw","afw"],["bismillah","bismillah"],["adad","adad"],["afini"],["quls","quls"],["hasbi"],["ushM"],["lailaha10","lailaha10"],["subhan100","subhan100"],["istighfar","istighfar"],["tasbih100"]];
    var EVENING = [["kursi","kursi"],["fitraE"],["rida","rida"],["bikaE"],["lailaha1","lailaha1"],["yahayy","yahayy"],["sayyid","sayyid"],["fatir","fatir"],["asbahnaE","asbahna"],["afw","afw"],["bismillah","bismillah"],["audhu","audhu"],["afini"],["quls","quls"],["hasbi"],["ushE"],["lailaha10","lailaha10"],["subhan100","subhan100"],["istighfar","istighfar"],["tasbih100"]];

    var NAMES = [
        ["أصحاب السنن عدا النسائي", "the Sunan compilers except An-Nasa'i"], ["أصحاب السنن", "the four Sunan compilers"],
        [/والطبراني في ["“]?الدعاء["”]?/, "and At-Tabarani in ad-Du'a"],
        ["وابن أبي شيبة", "and Ibn Abi Shayba"], ["ابن أبي شيبة", "Ibn Abi Shayba"],
        ["وابن ماجه", "and Ibn Majah"], ["وابن حبان", "and Ibn Hibban"], ["والترمذي", "and At-Tirmidhi"],
        ["أبو داود", "Abu Dawud"], ["الترمذي", "At-Tirmidhi"], ["ابن ماجه", "Ibn Majah"], ["ابن حبان", "Ibn Hibban"],
        ["الحاكم", "Al-Hakim"], ["البزار", "Al-Bazzar"], ["البخاري", "Al-Bukhari"], ["مسلم", "Muslim"], ["أحمد", "Ahmad"], ["النسائي", "An-Nasa'i"]
    ];

    /* the Arabic text without the narrator tail and the repeat count (those show in the long-press view and the counter) */
    function clean(t) {
        var s = String(t || "");
        s = s.replace(/[،\s]*رواه[^.]*\.?\s*$/, "").replace(/\s*أبو داود والترمذي\.\s*$/, "");
        s = s.replace(/\s*\([^)]*(?:مرات|مرة|مرّات|مرّةٍ)[^)]*\)\.?/g, "").replace(/\s*ثلاث مرّات\.?/g, "");
        return s.replace(/\s+$/, "");
    }
    /* the narrator tail in Arabic and in English */
    function srcAr(t) {
        var m = String(t || "").match(/(رواه[^.]*|أبو داود والترمذي)\.?\s*$/);
        if (!m) return "";
        return m[1].indexOf("رواه") === 0 ? m[1] : "رواه " + m[1];
    }
    function srcEn(t) {
        var a = srcAr(t), i, n;
        if (!a) return "";
        a = a.replace(/^رواه\s*/, "");
        for (i = 0; i < NAMES.length; i++) {
            n = NAMES[i];
            a = typeof n[0] === "string" ? a.split(n[0]).join(n[1]) : a.replace(n[0], n[1]);
        }
        return "Narrated by " + a;
    }
    function get(tab, idx) {
        var list = tab === "evening" ? EVENING : MORNING, row = list[idx], src = (APL.adhkar && APL.adhkar[tab] && APL.adhkar[tab][idx]) ? APL.adhkar[tab][idx].text : "";
        if (!row) return { ar: clean(src), en: "", srcAr: srcAr(src), srcEn: srcEn(src), v: null };
        var v = row[1] ? V[row[1]] : null;
        return { ar: clean(src), en: (EN[row[0]] || "").replace(/\s*\((?:one|two|three|four|seven|ten)[^)]*\)\s*$/, ""), srcAr: srcAr(src), srcEn: srcEn(src), v: v ? { ar: v[0], en: v[1], refAr: v[2], refEn: v[3] } : null };
    }
    APL.adhkarInfo = { get: get, clean: clean };
})(window);
