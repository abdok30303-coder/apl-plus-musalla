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
        tasbih100: "Glory be to Allah, praise be to Allah, Allah is the Greatest. There is no deity but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. (one hundred times or more)",
        apIst: "I seek the forgiveness of Allah. (three times)",
        apSalam: "O Allah, You are Peace, and from You comes peace. Blessed are You, O Possessor of Majesty and Honor.",
        apMani: "There is no deity but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. O Allah, none can withhold what You give, none can give what You withhold, and the effort of the striver cannot benefit him against You.",
        apSub: "Glory be to Allah. (33 times)",
        apHam: "Praise be to Allah. (33 times)",
        apKab: "Allah is the Greatest. (33 times)",
        apTawhid: "There is no deity but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. (to complete the hundred)",
        apAin: "O Allah, help me to remember You, to thank You, and to worship You well.",
        apMuaw: "Recite Qul huwa Allahu ahad, Qul a'udhu bi rabbil-falaq and Qul a'udhu bi rabbin-nas.",
        apJubn: "O Allah, I seek refuge in You from cowardice, I seek refuge in You from being returned to the worst old age, I seek refuge in You from the trials of this world, and I seek refuge in You from the punishment of the grave.",
        slBismika: "In Your name, O Allah, I die and I live.",
        slQuls: "Recite Surat al-Ikhlas, al-Falaq and an-Nas, blow into the cupped hands, and wipe the body with them, starting with the head and face. (three times)",
        slBaq: "The Messenger believed in what was revealed to him from his Lord, and so did the believers. All of them believe in Allah, His angels, His books and His messengers: we make no distinction between any of His messengers. And they say: we hear and we obey. Your forgiveness, our Lord, and to You is the final return. Allah does not burden a soul beyond its capacity. It gets what it has earned and owes what it has earned. Our Lord, do not take us to task if we forget or make a mistake. Our Lord, do not lay on us a burden like the one You laid on those before us. Our Lord, do not burden us with what we cannot bear. Pardon us, forgive us and have mercy on us. You are our Protector, so help us against the disbelieving people.",
        slAslam: "O Allah, I submit my face to You, I entrust my affair to You, and I lean my back on You, in hope of You and fear of You. There is no refuge and no escape from You except to You. I believe in Your Book which You revealed and in Your Prophet whom You sent.",
        slKab: "Allah is the Greatest. (34 times)",
        slSub: "Glory be to Allah. (33 times)",
        slHam: "Praise be to Allah. (33 times)",
        slAte: "Praise be to Allah who fed us, gave us drink, sufficed us and gave us shelter. How many have no one to suffice them or give them shelter.",
        slWake: "On waking: Praise be to Allah who gave us life after He made us die, and to Him is the resurrection.",
        d1: "Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.",
        d2: "Our Lord, do not take us to task if we forget or make a mistake. Our Lord, do not lay on us a burden like the one You laid on those before us. Our Lord, do not burden us with what we cannot bear. Pardon us, forgive us and have mercy on us. You are our Protector, so help us against the disbelieving people.",
        d3: "Our Lord, we have wronged ourselves. If You do not forgive us and have mercy on us, we will surely be among the losers.",
        d4: "There is no deity but You, glory be to You. Indeed, I have been among the wrongdoers.",
        d5: "My Lord, expand for me my chest, ease my task for me, and untie the knot from my tongue, so that they may understand my speech.",
        d6: "My Lord, increase me in knowledge.",
        d7: "Our Lord, do not let our hearts deviate after You have guided us, and grant us mercy from Yourself. You are the Giver.",
        d8: "Our Lord, grant us from our spouses and offspring the comfort of our eyes, and make us leaders for the righteous.",
        d9: "Our Lord, forgive me, my parents and the believers on the Day the account is established.",
        d10: "O Allah, I ask You for guidance, piety, chastity and self-sufficiency.",
        d11: "O Allah, I seek refuge in You from worry and grief, from weakness and laziness, from cowardice and miserliness, and from the burden of debt and being overpowered by men."
    };

    /* virtue: [Arabic, English, reference Arabic, reference English] - only what the cited hadith itself says */
    var V = {
        kursi: ["من قرأها إذا أوى إلى فراشه ليلاً لم يزل عليه من الله حافظ، ولا يقربه شيطان حتى يصبح.", "Whoever recites it at night: a guardian from Allah stays with him, and no devil comes near him until morning.", "صحيح البخاري 2311", "Sahih al-Bukhari 2311"],
        fitra: ["ثبت عن النبي صلى الله عليه وسلم أنه قال هذا الذكر إذا أصبح.", "It is authentically reported that the Prophet (peace be upon him) said this when he reached the morning.", "مسند أحمد 15360 (صحيح)", "Musnad Ahmad 15360 (graded Sahih)"],
        ilm: ["كان النبي صلى الله عليه وسلم يقول هذا الدعاء إذا سلّم من صلاة الصبح.", "The Prophet (peace be upon him) used to say this supplication after the Salam of the Fajr prayer.", "سنن ابن ماجه 925", "Sunan Ibn Majah 925"],
        bika: ["كان النبي صلى الله عليه وسلم يعلّم أصحابه أن يقولوها إذا أصبحوا وإذا أمسوا.", "The Prophet (peace be upon him) used to teach his Companions to say it in the morning and in the evening.", "جامع الترمذي 3391، وسنن أبي داود 5068 (صححه الألباني)", "Jami' at-Tirmidhi 3391 and Sunan Abi Dawud 5068 (graded Sahih by al-Albani)"],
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
        istighfar: ["قال النبي صلى الله عليه وسلم: يا أيها الناس توبوا إلى الله، فإني أتوب إلى الله في اليوم مائة مرة.", "The Prophet (peace be upon him) said: O people, repent to Allah, for I repent to Him a hundred times a day.", "صحيح مسلم 2702", "Sahih Muslim 2702"],
        apIst: ["كان النبي صلى الله عليه وسلم إذا انصرف من صلاته استغفر ثلاثاً.", "When the Prophet (peace be upon him) finished his prayer, he asked forgiveness three times.", "صحيح مسلم 591", "Sahih Muslim 591"],
        apSalam: ["كان النبي صلى الله عليه وسلم يقول هذا الذكر بعد أن يستغفر ثلاثاً إذا انصرف من صلاته.", "The Prophet (peace be upon him) said this after asking forgiveness three times, when he finished his prayer.", "صحيح مسلم 591", "Sahih Muslim 591"],
        apMani: ["كان النبي صلى الله عليه وسلم يقول هذا الذكر في دبر كل صلاة مكتوبة.", "The Prophet (peace be upon him) used to say this after every obligatory prayer.", "صحيح البخاري 844", "Sahih al-Bukhari 844"],
        apFoam: ["من سبّح الله دبر كل صلاة ثلاثاً وثلاثين، وحمد الله ثلاثاً وثلاثين، وكبّر الله ثلاثاً وثلاثين، فتلك تسعة وتسعون، وقال تمام المائة: لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير، غُفرت خطاياه وإن كانت مثل زبد البحر.", "Whoever glorifies Allah 33 times after every prayer, praises Him 33 times and declares His greatness 33 times (99 in all), and says to complete the hundred: there is no deity but Allah alone, with no partner, His is the dominion and His is the praise, and He is able to do all things, his sins are forgiven even if they are like the foam of the sea.", "صحيح مسلم 597", "Sahih Muslim 597"],
        apAin: ["أوصى النبي صلى الله عليه وسلم معاذاً ألا يدع قول هذا الدعاء في دبر كل صلاة.", "The Prophet (peace be upon him) advised Mu'adh never to leave this supplication after every prayer.", "سنن أبي داود 1522 (صححه الألباني)", "Sunan Abi Dawud 1522 (graded Sahih by al-Albani)"],
        apMuaw: ["أمر النبي صلى الله عليه وسلم عقبة بن عامر أن يقرأ المعوذات دبر كل صلاة.", "The Prophet (peace be upon him) commanded 'Uqbah ibn 'Amir to recite the Mu'awwidhat after every prayer.", "سنن أبي داود 1523 (صححه الألباني)، وجامع الترمذي 2903 (حسن)", "Sunan Abi Dawud 1523 (Sahih per al-Albani); Jami' at-Tirmidhi 2903 (Hasan)"],
        apJubn: ["كان النبي صلى الله عليه وسلم يتعوذ بهذه الكلمات دبر الصلاة، كما علّمها سعد بن أبي وقاص لبنيه.", "The Prophet (peace be upon him) used to seek refuge with these words at the end of the prayer, as Sa'd taught them to his sons.", "صحيح البخاري 2822", "Sahih al-Bukhari 2822"],
        slBismika: ["كان النبي صلى الله عليه وسلم إذا أراد أن ينام قال هذا الذكر.", "Whenever the Prophet (peace be upon him) intended to go to bed, he said this.", "صحيح البخاري 6324", "Sahih al-Bukhari 6324"],
        slQuls: ["كان النبي صلى الله عليه وسلم إذا أوى إلى فراشه كل ليلة جمع كفيه ثم نفث فيهما وقرأ هذه السور، ثم مسح بهما ما استطاع من جسده، يفعل ذلك ثلاث مرات.", "Every night when the Prophet (peace be upon him) went to bed, he cupped his hands, blew into them after reciting these surahs, and wiped over his body as far as he could reach. He did that three times.", "صحيح البخاري 5017", "Sahih al-Bukhari 5017"],
        slBaq: ["من قرأ الآيتين من آخر سورة البقرة في ليلة كفتاه.", "Whoever recites the last two verses of Surat al-Baqarah at night, they will suffice him.", "صحيح البخاري 5009", "Sahih al-Bukhari 5009"],
        slAslam: ["قال النبي صلى الله عليه وسلم للبراء: إذا أخذت مضجعك فتوضأ وضوءك للصلاة ثم اضطجع على شقك الأيمن وقل هذا، واجعلهن آخر كلامك، فإن مُتَّ من ليلتك مُتَّ وأنت على الفطرة.", "The Prophet (peace be upon him) told al-Bara': when you go to bed, make wudu' as for prayer, lie on your right side and say this, and make it the last thing you say. If you die that night, you die upon the fitra.", "صحيح مسلم 2710", "Sahih Muslim 2710"],
        slTasbih: ["قال النبي صلى الله عليه وسلم لعلي وفاطمة: إذا أخذتما مضاجعكما تكبّرا أربعاً وثلاثين، وتسبّحا ثلاثاً وثلاثين، وتحمدا ثلاثاً وثلاثين، فهو خير لكما من خادم.", "The Prophet (peace be upon him) told Ali and Fatimah: when you go to bed, say Allahu akbar 34 times, Subhan Allah 33 times and Alhamdu lillah 33 times. That is better for you than a servant.", "صحيح البخاري 3705", "Sahih al-Bukhari 3705"],
        slAte: ["قال النبي صلى الله عليه وسلم: إذا أويت إلى فراشك فقل هذا.", "The Prophet (peace be upon him) said: when you go to bed, say this.", "صحيح مسلم 2715", "Sahih Muslim 2715"],
        slWake: ["كان النبي صلى الله عليه وسلم إذا استيقظ من نومه قال هذا الذكر.", "When the Prophet (peace be upon him) woke from his sleep, he said this.", "صحيح البخاري 6324", "Sahih al-Bukhari 6324"],
        dHasana: ["كان هذا أكثر دعاء النبي صلى الله عليه وسلم.", "This was the most frequent supplication of the Prophet (peace be upon him).", "صحيح البخاري 6389، والبقرة 201", "Sahih al-Bukhari 6389; Qur'an 2:201"],
        dTuakh: ["لما نزلت هذه الآية قال النبي صلى الله عليه وسلم: قولوا سمعنا وأطعنا وسلمنا، فأنزل الله هذا الدعاء، فقال الله: قد فعلت.", "When this verse was revealed, Allah said in reply to this supplication: I have done so.", "صحيح مسلم 126، والبقرة 286", "Sahih Muslim 126; Qur'an 2:286"],
        dAdam: ["دعاء آدم وحواء عليهما السلام في القرآن الكريم.", "The supplication of Adam and Hawwa (peace be upon them) in the Qur'an.", "الأعراف 23", "Qur'an 7:23"],
        dYunus: ["قال النبي صلى الله عليه وسلم: دعوة ذي النون إذ دعا وهو في بطن الحوت: لا إله إلا أنت سبحانك إني كنت من الظالمين، فإنه لم يدع بها رجل مسلم في شيء قط إلا استجاب الله له.", "The Prophet (peace be upon him) said: the supplication of Dhun-Nun when he called out in the belly of the whale. No Muslim ever supplicates with it for anything except that Allah responds to him.", "جامع الترمذي 3505 (صحيح)، والأنبياء 87", "Jami' at-Tirmidhi 3505 (Sahih); Qur'an 21:87"],
        dMusa: ["دعاء موسى عليه السلام في القرآن الكريم.", "The supplication of Musa (peace be upon him) in the Qur'an.", "طه 25-28", "Qur'an 20:25-28"],
        dZidni: ["أمر الله نبيه صلى الله عليه وسلم أن يقول هذا الدعاء.", "Allah commanded His Prophet (peace be upon him) to say this supplication.", "طه 114", "Qur'an 20:114"],
        dTuzigh: ["من دعاء الراسخين في العلم في القرآن الكريم.", "A supplication of those firmly grounded in knowledge, as mentioned in the Qur'an.", "آل عمران 8", "Qur'an 3:8"],
        dAzwaj: ["من صفات عباد الرحمن في القرآن الكريم.", "Mentioned in the Qur'an among the qualities of the servants of the Most Merciful.", "الفرقان 74", "Qur'an 25:74"],
        dIbrahim: ["دعاء إبراهيم عليه السلام في القرآن الكريم.", "The supplication of Ibrahim (peace be upon him) in the Qur'an.", "إبراهيم 41", "Qur'an 14:41"],
        dHuda: ["كان النبي صلى الله عليه وسلم يقول هذا الدعاء.", "The Prophet (peace be upon him) used to say this supplication.", "صحيح مسلم 2721", "Sahih Muslim 2721"],
        dHamm: ["كان النبي صلى الله عليه وسلم يقول هذا الدعاء.", "The Prophet (peace be upon him) used to say this supplication.", "صحيح البخاري 6369", "Sahih al-Bukhari 6369"]
    };

    /* the order of each list in adhkar.js: [English text id, virtue id] */
    var MORNING = [["kursi","kursi"],["fitraM","fitra"],["rida","rida"],["ilm","ilm"],["bikaM","bika"],["lailaha1","lailaha1"],["yahayy","yahayy"],["sayyid","sayyid"],["fatir","fatir"],["asbahnaM","asbahna"],["afw","afw"],["bismillah","bismillah"],["adad","adad"],["afini"],["quls","quls"],["hasbi"],["ushM"],["lailaha10","lailaha10"],["subhan100","subhan100"],["istighfar","istighfar"],["tasbih100"]];
    var EVENING = [["kursi","kursi"],["fitraE","fitra"],["rida","rida"],["bikaE","bika"],["lailaha1","lailaha1"],["yahayy","yahayy"],["sayyid","sayyid"],["fatir","fatir"],["asbahnaE","asbahna"],["afw","afw"],["bismillah","bismillah"],["audhu","audhu"],["afini"],["quls","quls"],["hasbi"],["ushE"],["lailaha10","lailaha10"],["subhan100","subhan100"],["istighfar","istighfar"],["tasbih100"]];

    var AFTERPRAYER = [["apIst","apIst"],["apSalam","apSalam"],["apMani","apMani"],["apSub","apFoam"],["apHam","apFoam"],["apKab","apFoam"],["apTawhid","apFoam"],["apAin","apAin"],["apMuaw","apMuaw"],["apJubn","apJubn"]];
    var SLEEP = [["slBismika","slBismika"],["slQuls","slQuls"],["slBaq","slBaq"],["slAslam","slAslam"],["slKab","slTasbih"],["slSub","slTasbih"],["slHam","slTasbih"],["slAte","slAte"],["slWake","slWake"]];
    var DUAS = [["d1","dHasana"],["d2","dTuakh"],["d3","dAdam"],["d4","dYunus"],["d5","dMusa"],["d6","dZidni"],["d7","dTuzigh"],["d8","dAzwaj"],["d9","dIbrahim"],["d10","dHuda"],["d11","dHamm"]];
    var LISTS = { morning: MORNING, evening: EVENING, afterprayer: AFTERPRAYER, sleep: SLEEP, dua: DUAS };

    var NAMES = [
        ["ومسلم", "and Muslim"], ["والبخاري", "and Al-Bukhari"],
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
        /* v8.7.90: library items and the extra quick-list items carry their own English, source and virtue (js/adhkar-more.js) */
        var own = (APL.adhkar && APL.adhkar[tab]) ? APL.adhkar[tab][idx] : null;
        if (own && typeof own.e === "string") {
            return { ar: own.text, en: own.e, srcAr: own.r ? own.r[0] : "", srcEn: own.r ? own.r[1] : "",
                v: own.v ? { ar: own.v[0], en: own.v[1], refAr: own.r ? own.r[0] : "", refEn: own.r ? own.r[1] : "" } : null };
        }
        var list = LISTS[tab] || MORNING, row = list[idx], src = (APL.adhkar && APL.adhkar[tab] && APL.adhkar[tab][idx]) ? APL.adhkar[tab][idx].text : "";
        if (!row) return { ar: clean(src), en: "", srcAr: srcAr(src), srcEn: srcEn(src), v: null };
        var v = row[1] ? V[row[1]] : null;
        return { ar: clean(src), en: (EN[row[0]] || "").replace(/\s*\((?:one|two|three|four|seven|ten)[^)]*\)\s*$/, ""), srcAr: srcAr(src), srcEn: srcEn(src), v: v ? { ar: v[0], en: v[1], refAr: v[2], refEn: v[3] } : null };
    }
    APL.adhkarInfo = { get: get, clean: clean };
})(window);
