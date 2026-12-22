/* ============================================================
   radio-stations.js: the Quran radio stations of MP3Quran.net (qurango.net).
   v8.7.65: the list a long press on the Radio tile opens. Each station is a
   public MP3 stream: https://qurango.net/radio/<id> (fallback host
   https://backup.qurango.net/radio/<id>). Source: the public MP3Quran radio
   list (https://www.mp3quran.net/api/radio/). Cairo stays the default.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    var CATS = {"kids": ["قصص وحكايات الأطفال", "Kids stories"], "quran": ["تلاوات القرآن الكريم", "Quran recitations"], "translation": ["ترجمات معاني القرآن", "Quran translations"], "tafseer": ["التفسير", "Tafsir"], "adhkar": ["الأذكار", "Adhkar"], "biography_of_the_prophet": ["السيرة النبوية", "Prophet's biography"], "roqyah": ["الرقية الشرعية", "Ruqyah"], "fatwas": ["الفتاوى", "Fatwas"], "others": ["إذاعات متنوعة", "Other stations"]};
    var ROWS = [
        ["kids", "kids_mamaroza", "حكايات ماما روزا (للأطفال)", "Mama Roza Stories (kids, Arabic)"],
        ["kids", "kids_granny", "حكايات جدتي (للأطفال)", "Granny's Tales (kids, Arabic)"],
        ["kids", "kids_kalila", "كليلة ودمنة", "Kalila wa-Dimna"],
        ["kids", "kids_bedtime_en", "قصص ما قبل النوم للأطفال (بالإنجليزية)", "Kids Bedtime Stories (live, English)"],
        ["quran", "ahmad_alhawashi", "أحمد الحواشي", "Ahmad Al-Hawashi"],
        ["quran", "ahmed_altrabulsi", "أحمد الطرابلسي", "Ahmed Al-trabulsi"],
        ["quran", "ahmad_khader_altarabulsi", "أحمد الطرابلسي - رواية قالون عن نافع", "Ahmad Khader Al-Tarabulsi - Rewayat Qalon A'n Nafi'"],
        ["quran", "ahmad_alajmy", "أحمد بن علي العجمي", "Ahmad Al-Ajmy"],
        ["quran", "ahmad_shaheen", "أحمد خليل شاهين", "Ahmad Shaheen"],
        ["quran", "ahmad_deban", "أحمد ديبان", "Ahmad Deban"],
        ["quran", "ahmad_saber", "أحمد صابر", "Ahmad Saber"],
        ["quran", "ahmed_amer", "أحمد عامر", "Ahmed Amer"],
        ["quran", "ahmad_nauina", "أحمد نعينع", "Ahmad Nauina"],
        ["quran", "akram_alalaqmi", "أكرم العلاقمي", "Akram Alalaqmi"],
        ["quran", "ibrahim_alakdar", "إبراهيم الأخضر", "Ibrahim Al-Akdar"],
        ["quran", "idrees_abkr", "إدريس أبكر", "Idrees Abkr"],
        ["quran", "ibrahim_aldosari", "ابراهيم الدوسري - رواية ورش عن نافع", "Ibrahim Aldosari - Rewaya Warsh A'n Nafi'"],
        ["quran", "addokali_mohammad_alalim", "الدوكالي محمد العالم - رواية قالون عن نافع", "Addokali Mohammad Alalim - Rewaya Qalon A'n Nafi'"],
        ["quran", "alzain_mohammad_ahmad", "الزين محمد أحمد", "Alzain Mohammad Ahmad"],
        ["quran", "aloyoon_alkoshi", "العيون الكوشي - رواية ورش عن نافع", "Aloyoon Al-Koshi - Rewaya Warsh A'n Nafi'"],
        ["quran", "alfateh_alzubair", "الفاتح محمد الزبير- رواية الدوري عن أبي عمرو", "Alfateh Alzubair- Rewayat Aldori A'n Abi Amr"],
        ["quran", "alqaria_yassen", "القارئ ياسين- رواية ورش عن نافع", "Al-Qaria Yassen - Rewaya Warsh A'n Nafi'"],
        ["quran", "bandar_balilah", "بندر بليله", "Bandar Balilah"],
        ["quran", "tawfeeq_assayegh", "توفيق الصايغ", "Tawfeeq As-Sayegh"],
        ["quran", "jamal_shaker_abdullah", "جمال شاكر عبدالله", "Jamal Shaker Abdullah"],
        ["quran", "jamaan_alosaimi", "جمعان العصيمي", "Jamaan Alosaimi"],
        ["quran", "hatem_fareed_alwaer", "حاتم فريد الواعر", "Hatem Fareed Al-Waer"],
        ["quran", "khalid_aljileel", "خالد الجليل", "Khalid Al-Jileel"],
        ["quran", "khaled_alqahtani", "خالد القحطاني", "Khaled Al-Qahtani"],
        ["quran", "khalid_almohana", "خالد المهنا", "Khalid Almohana"],
        ["quran", "khalid_abdulkafi", "خالد عبدالكافي", "Khalid Abdulkafi"],
        ["quran", "khalifa_altunaiji", "خليفة الطنيجي", "Khalifa Altunaiji"],
        ["quran", "zaki_daghistani", "زكي داغستاني", "Zaki Daghistani"],
        ["quran", "saad_alghamdi", "سعد الغامدي", "Saad Al-Ghamdi"],
        ["quran", "saud_alshuraim", "سعود الشريم", "Saud Al-Shuraim"],
        ["quran", "sahl_yassin", "سهل ياسين", "Sahl Yassin"],
        ["quran", "sayeed_ramadan", "سيد رمضان", "Sayeed Ramadan"],
        ["quran", "shaik_abu_bakr_al_shatri", "شيخ أبو بكر الشاطري", "Shaik Abu Bakr Al Shatri"],
        ["quran", "shirazad_taher", "شيرزاد عبدالرحمن طاهر", "Shirazad Taher"],
        ["quran", "saber_abdulhakm", "صابر عبدالحكم", "Saber Abdulhakm"],
        ["quran", "salah_albudair", "صلاح البدير", "Salah Albudair"],
        ["quran", "salah_alhashim", "صلاح الهاشم", "Salah Alhashim"],
        ["quran", "slaah_bukhatir", "صلاح بو خاطر", "Slaah Bukhatir"],
        ["quran", "tareq_abdulgani_daawob", "طارق دعوب - رواية قالون عن نافع", "Tareq Abdulgani daawob - Rewaya Qalon A'n Nafi'"],
        ["quran", "adel_alkhalbany", "عادل الكلباني", "Adel Al-Khalbany"],
        ["quran", "adel_ryyan", "عادل ريان", "Adel Ryyan"],
        ["quran", "abdelbari_altoubayti", "عبدالبارئ الثبيتي", "Abdelbari Al-Toubayti"],
        ["quran", "abdulbari_mohammad", "عبدالبارئ محمد", "Abdulbari Mohammad"],
        ["quran", "abdulbasit_abdulsamad", "عبدالباسط عبدالصمد", "Abdulbasit Abdulsamad"],
        ["quran", "abdulbasit_abdulsamad_mojawwad", "عبدالباسط عبدالصمد - مجود", "Abdulbasit Abdulsamad - Mojawwad"],
        ["quran", "abdulbasit_abdulsamad_warsh", "عبدالباسط عبدالصمد - رواية ورش عن نافع", "Abdulbasit Abdulsamad - Warsh"],
        ["quran", "abdulrahman_alsudaes", "عبدالرحمن السديس", "Abdulrahman Alsudaes"],
        ["quran", "abdulrahman_almajed", "عبدالرحمن الماجد", "Abdulrahman Al-Majed"],
        ["quran", "abdulrasheed_soufi_assosi", "عبدالرشيد صوفي - رواية السوسي عن أبي عمرو", "Abdulrasheed Soufi - Rewayat Assosi A'n Abi Amr"],
        ["quran", "abdulrasheed_soufi_khalaf", "عبدالرشيد صوفي - رواية خلف عن حمزة", "Abdulrasheed Soufi - Rewaya Khalaf A'n Hamzah"],
        ["quran", "abdul_aziz_alahmad", "عبدالعزيز الأحمد", "Abdul Aziz Al-Ahmad"],
        ["quran", "abdullah_alkhalaf", "عبدالله الخلف", "Abdullah Al-Khalaf"],
        ["quran", "abdullah_alkandari", "عبدالله الكندري", "Abdullah Al-Kandari"],
        ["quran", "abdullah_almattrod", "عبدالله المطرود", "Abdullah Al-Mattrod"],
        ["quran", "abdullah_almousa", "عبدالله الموسى", "Abdullah Al-Mousa"],
        ["quran", "abdullah_basfer", "عبدالله بصفر", "Abdullah Basfer"],
        ["quran", "abdullah_khayyat", "عبدالله خياط", "Abdullah Khayyat"],
        ["quran", "abdullah_aljohany", "عبدالله عواد الجهني", "Abdullah Al-Johany"],
        ["quran", "abdulmohsin_alharthy", "عبدالمحسن الحارثي", "Abdulmohsin Al-Harthy"],
        ["quran", "abdulmohsin_alobaikan", "عبدالمحسن العبيكان", "Abdulmohsin Al-Obaikan"],
        ["quran", "abdulmohsen_alqasim", "عبدالمحسن القاسم", "Abdulmohsen Al-Qasim"],
        ["quran", "abdulhadi_kanakeri", "عبدالهادي أحمد كناكري", "Abdulhadi Kanakeri"],
        ["quran", "abdulwadood_haneef", "عبدالودود حنيف", "Abdulwadood Haneef"],
        ["quran", "ali_alhuthaifi", "علي الحذيفي", "Ali Alhuthaifi"],
        ["quran", "ali_jaber", "علي جابر", "Ali Jaber"],
        ["quran", "ali_hajjaj_alsouasi", "علي حجاج السويسي", "Ali Hajjaj Alsouasi"],
        ["quran", "emad_hafez", "عماد زهير حافظ", "Emad Hafez"],
        ["quran", "omar_alqazabri", "عمر القزابري - رواية ورش عن نافع", "Omar Al-Qazabri - Rewaya Warsh A'n Nafi'"],
        ["quran", "fares_abbad", "فارس عباد", "Fares Abbad"],
        ["quran", "majed_alzamel", "ماجد الزامل", "Majed Al-Zamil"],
        ["quran", "maher", "ماهر المعيقلي", "Maher Al Meaqli"],
        ["quran", "maher_shakhashero", "ماهر شخاشيرو", "Maher Shakhashero"],
        ["quran", "mohammed_ayyub", "1 محمد أيوب", "Mohammed Ayyub 1"],
        ["quran", "ayyoub2", "2 محمد أيوب", "Mohammed Ayyub 2"],
        ["quran", "refaat_mp3islam", "محمد رفعت (إذاعة mp3islam)", "Mohammad Refaat (mp3islam radio)"],
        ["quran", "mohammad_altablaway", "محمد الطبلاوي", "Mohammad Al-Tablaway"],
        ["quran", "mohammed_allohaidan", "محمد اللحيدان", "Mohammed Al-Lohaidan"],
        ["quran", "mohammed_jibreel", "محمد جبريل", "Mohammed Jibreel"],
        ["quran", "mohammad_rashad_alshareef", "محمد رشاد الشريف", "Mohammad Rashad Alshareef"],
        ["quran", "mohammad_saleh_alim_shah", "محمد صالح عالم شاه", "Mohammad Saleh Alim Shah"],
        ["quran", "mohammed_siddiq_alminshawi", "محمد صديق المنشاوي", "Mohammed Siddiq Al-Minshawi"],
        ["quran", "mohammed_siddiq_alminshawi_mojawwad", "محمد صديق المنشاوي - مجود", "Mohammed Siddiq Al-Minshawi - Mojawwad"],
        ["quran", "mohammad_alabdullah_albizi", "محمد عبدالحكيم العبدالله - رواية البزي وقنبل عن ابن كثير", "Mohammad Al-Abdullah- Rewayat Albizi and Qunbol A'n Ibn Katheer"],
        ["quran", "mohammad_alabdullah_aldorai", "محمد عبدالحكيم العبدالله - رواية الدوري عن الكسائي", "Mohammad Al-Abdullah- Rewayat AlDorai A'n Al-Kisa'ai"],
        ["quran", "mohammad_abdullkarem", "محمد عبدالكريم", "Mohammad Abdullkarem"],
        ["quran", "mohammad_abdullkarem_alasbahani", "محمد عبدالكريم - رواية ورش عن نافع من طريق أبي بكر الأصبهاني", "Mohammad Abdullkarem - Rewayat Warsh A'n Nafi' Men  Tariq Abi Baker Alasbahani"],
        ["quran", "mohammed_osman_khan", "محمد عثمان خان ( من الهند )", "Mohammed Osman Khan (from India)"],
        ["quran", "mahmood_al_rifai", "محمود الرفاعي", "Mahmood Al rifai"],
        ["quran", "mahmood_alsheimy", "محمود الشيمي - رواية الدوري عن الكسائي", "Mahmood AlSheimy - Rewayat Aldorai A'n Al-Kisa'ai"],
        ["quran", "mahmoud_khalil_alhussary", "محمود خليل الحصري", "Mahmoud Khalil Al-Hussary"],
        ["quran", "mahmoud_khalil_alhussary_mojawwad", "محمود خليل الحصري - مجود", "Mahmoud Khalil AlHussary - Mojawwad"],
        ["quran", "mahmoud_khalil_alhussary_warsh", "محمود خليل الحصري - رواية ورش عن نافع", "Mahmoud Khalil Al-Hussary - Rewaya Warsh A'n Nafi'"],
        ["quran", "mahmoud_ali__albanna", "محمود علي البنا", "Mahmoud Ali Albanna"],
        ["quran", "mahmoud_ali__albanna_mojawwad", "محمود علي البنا - مجود", "Mahmoud Ali Albanna - Mojawwad"],
        ["quran", "mishary_alafasi", "مشاري العفاسي", "Mishary Alafasi"],
        ["quran", "mustafa_ismail", "مصطفى إسماعيل", "Mustafa Ismail"],
        ["quran", "mustafa_allahoni", "مصطفى اللاهوني", "Mustafa Al-Lahoni"],
        ["quran", "mustafa_raad_alazawy", "مصطفى رعد العزاوي", "Mustafa raad Alazawy"],
        ["quran", "moeedh_alharthi", "معيض الحارثي", "Moeedh Alharthi"],
        ["quran", "muftah_alsaltany_ibn_thakwan_an_ibn_amr", "مفتاح السلطني - رواية ابن ذكوان عن ابن عامر", "Muftah Alsaltany - Rewayat Ibn Thakwan A'n Ibn Amer"],
        ["quran", "muftah_alsaltany_aldori_an_abi_amr", "مفتاح السلطني - رواية الدوري عن أبي عمرو", "Muftah Alsaltany - Rewayat Aldori A'n Abi Amr"],
        ["quran", "muftah_alsaltany_aldorai", "مفتاح السلطني - رواية الدوري عن الكسائي", "Muftah Alsaltany - Rewayat Aldorai A'n Al-Kisa'ai"],
        ["quran", "mousa_bilal", "موسى بلال", "Mousa Bilal"],
        ["quran", "nasser_alosfor", "ناصر العصفور", "Nasser Alosfor"],
        ["quran", "nasser_alqatami", "ناصر القطامي", "Nasser Alqatami"],
        ["quran", "nasser_almajed", "ناصر الماجد", "Nasser Almajed"],
        ["quran", "nabil_al_rifay", "نبيل الرفاعي", "Nabil Al Rifay"],
        ["quran", "neamah_alhassan", "نعمة الحسان", "Neamah Al-Hassan"],
        ["quran", "hani_arrifai", "هاني الرفاعي", "Hani Arrifai"],
        ["quran", "hitham_aljadani", "هيثم الجدعاني", "Hitham Aljadani"],
        ["quran", "waleed_alnaehi", "وليد النائحي - رواية قالون عن نافع من طريق أبي نشيط", "Waleed Alnaehi - Rewayat Qalon A'n Nafi' Men Tariq Abi Nasheet"],
        ["quran", "yasser_aldosari", "ياسر الدوسري", "Yasser Al-Dosari"],
        ["quran", "yasser_alqurashi", "ياسر القرشي", "Yasser Al-Qurashi"],
        ["quran", "yasser_almazroyee", "ياسر المزروعي - قراءة يعقوب الحضرمي بروايتي رويس وروح", "Yasser Al-Mazroyee - Rowis and Rawh A'n Yakoob Al Hadrami"],
        ["quran", "yahya_hawwa", "يحيى حوا", "Yahya Hawwa"],
        ["quran", "yousef_alshoaey", "يوسف الشويعي", "Yousef Alshoaey"],
        ["quran", "yousef_bin_noah_ahmad", "يوسف بن نوح أحمد", "Yousef Bin Noah Ahmad"],
        ["quran", "a_alshahhat", "عبدالرحمن الشحات", "Abdurrahman Alshahhat"],
        ["quran", "sneineh", "محمد أبوسنينة", "Muhammad Abu Sunaynah"],
        ["quran", "qeniwa", "محمد الأمين قنيوة", "Muhammad Al-Amin Qaniwah"],
        ["quran", "a_sheim", "عبدالعزيز سحيم", "Abdul Aziz Suhaim"],
        ["quran", "saleh_alhabdan", "صالح الهبدان", "Saleh Al-Habdan"],
        ["quran", "buajan", "عبدالله البعيجان", "Abdullah Al-Bu'ayjan"],
        ["quran", "a_binhameed", "أحمد طالب بن حميد", "Ahmad Talib bin Humaid"],
        ["quran", "bader", "بدر التركي", "Badr Al-Turki"],
        ["quran", "hazza", "هزاع البلوشي", "Hazza Al-Balushi"],
        ["quran", "Surah_Al-Mulk", "سورة الملك", "Surah Al-Mulk"],
        ["translation", "translation_quran_urdu_basit", "ترجمة معاني القرآن الكريم باللغة الأوردية - القارئ عبدالباسط عبدالصمد", "Translation of the meanings of the Noble Qur’an in the urdu language - Abdulbasit Abdulsamad"],
        ["translation", "translation_quran_spanish_afs", "ترجمة معاني القرآن باللغة الأسبانية", "Translation of the meanings of the Noble Qur’an in the spanish language"],
        ["translation", "translation_quran_albanian", "ترجمة معاني القرآن باللغة الألبانية", "Translation of the meanings of the Noble Qur’an in the albanian language"],
        ["translation", "translation_quran_german", "ترجمة معاني القرآن باللغة الألمانية", "Translation of the meanings of the Noble Qur’an in the german language"],
        ["translation", "translation_quran_tamazight", "ترجمة معاني القرآن باللغة الأمازيغية", "Translation of the meanings of the Noble Qur’an in the tamazight language"],
        ["translation", "translation_quran_urdu_sds_shur", "ترجمة معاني القرآن باللغة الأوردية - القارئ عبدالرحمن السديس و سعود الشريم", "Translation of the meanings of the Noble Qur’an in the urdu language - Abdulrahman Alsudais and Saud Alshuraim"],
        ["translation", "translation_quran_urdu_minsh", "ترجمة معاني القرآن باللغة الأوردية - القارئ محمد المنشاوي", "Translation of the meanings of the Noble Qur’an in the urdu language - Mohammad alminshawi"],
        ["translation", "translation_quran_english_basit", "ترجمة معاني القرآن باللغة الإنجليزية -  القارئ عبدالباسط عبدالصمد", "Translation of the meanings of the Noble Qur’an in the english language - Abdulbasit Abdulsamad"],
        ["translation", "translation_quran_english_bsfr", "ترجمة معاني القرآن باللغة الإنجليزية -  القارئ عبدالله صفر", "Translation of the meanings of the Noble Qur’an in the english language - Abdullah Basfr"],
        ["translation", "translation_quran_english_walk_basit", "ترجمة معاني القرآن باللغة الإنجليزية - ترجمة والك-  القارئ عبدالباسط عبدالصمد", "Translation of the meanings of the Noble Qur’an in the english - walk translation - Abdulbasit Abdulsamad"],
        ["translation", "translation_quran_portuguese", "ترجمة معاني القرآن باللغة البرتغالية", "Translation of the meanings of the Noble Qur’an in the portuguese language"],
        ["translation", "translation_quran_bosnia", "ترجمة معاني القرآن باللغة البوسنية", "Translation of the meanings of the Noble Qur’an in the Bosnian language"],
        ["translation", "translation_quran_turkish", "ترجمة معاني القرآن باللغة التركية", "Translation of the meanings of the Noble Qur’an in the turkish language"],
        ["translation", "translation_quran_chinese", "ترجمة معاني القرآن باللغة الصينية", "Translation of the meanings of the Noble Qur’an in the chinese language"],
        ["translation", "translation_quran_farsi", "ترجمة معاني القرآن باللغة الفارسية", "Translating the meanings of the Noble Qur’an into Persian"],
        ["translation", "translation_quran_french", "ترجمة معاني القرآن باللغة الفرنسية", "Translation of the meanings of the Noble Qur’an in the french language"],
        ["translation", "translation_quran_kurdish", "ترجمة معاني القرآن باللغة الكردية", "Translation of the meanings of the Noble Qur’an in the kurdish language"],
        ["translation", "translation_quran_hungarian", "ترجمة معاني القرآن باللغة المجرية", "Translation of the meanings of the Noble Qur’an in the hungarian language"],
        ["translation", "translation_quran_greek", "ترجمة معاني القرآن باللغة اليونانية", "Translation of the meanings of the Noble Qur’an in the greek language"],
        ["translation", "translation_quran_Russia", "ترجمة معاني القرآن باللغة الروسية", "Translation of the meanings of the Noble Qur'an in the Russian language"],
        ["translation", "translation_quran_Korean", "ترجمة معاني القرآن باللغة الكورية", "Translation of the meanings of the Noble Qur'an in the Korean language"],
        ["translation", "Translation_Quran_Hausa", "ترجمة معاني القرآن باللغة الهوسا", "Translation of the meanings of the Noble Qur'an in the Hausa language"],
        ["translation", "mokhtasr-english", "المختصر في تفسير القرآن الكريم - الإنجليزية", "The Concise Interpretation in English"],
        ["translation", "mokhtasr-urdo", "المختصر في تفسير القرآن الكريم - الأردية", "A Concise Interpretation of the Holy Qur'an in the Urdu Language"],
        ["translation", "mokhtasr-husa", "المختصر في تفسير القرآن الكريم - الهوسا", "A Concise Interpretation of the Holy Qur'an in the Hausa Language"],
        ["translation", "mokhtasr-grgstan", "المختصر في تفسير القرآن الكريم - القرغيزية", "A Concise Interpretation of the Holy Qur'an in the Kyrgyz Language"],
        ["tafseer", "tafseer", "تفسير القرآن الكريم", "Quran Tafseer"],
        ["tafseer", "mukhtasartafsir", "المختصر في تفسير القرآن الكريم", "Tafseer - Short Version"],
        ["tafseer", "tabri", "تفسير القرآن الكريم - الخلاصة من تفسير الطبري", "Quran Tafseer Summary - Tabari"],
        ["tafseer", "gareeb-quran", "تفسير غريب القرآن", "Tafsir of Difficult Quran Words"],
        ["adhkar", "athkar_sabah", "أذكار الصباح", "Morning Adhkar"],
        ["adhkar", "athkar_masa", "أذكار المساء", "Evening Adhkar"],
        ["biography_of_the_prophet", "almukhtasar_fi_alsiyra", "المختصر في السيرة النبوية - حلقات مختصرة عن سيرة نبيّنا محمد ﷺ", "Brief of the biography of the Prophet Muhammad (PBUH)"],
        ["biography_of_the_prophet", "fi_zilal_alsiyra", "في ظلال السيرة النبوية - 400 حلقة عن سيرة نبينا محمد ﷺ", "Biography of the Prophet Muhammad (PBUH)"],
        ["roqyah", "roqiah", "الرقية الشرعية", "ROQYAH"],
        ["fatwas", "fatwa", "الفتاوى", "FATAWA"],
        ["others", "sahabah", "صور من حياة الصحابة", "Sahaba Stories"],
        ["others", "tarateel", "تراتيل قصيرة متميزة", "Amazing short Recitations"],
        ["others", "sakeenah", "آيات السكينة", "Calm Recitations"],
        ["others", "albaqarah", "سورة البقرة - لعدد من القراء", "Surah Al-Baqarah - Many Reciters"],
        ["others", "mix", "الإذاعة العامة - اذاعة متنوعة لمختلف القراء", "Main Radio"],
        ["others", "salma", "تلاوات خاشعة", "Beautiful Recitations"],
        ["others", "saheh-muslim", "صحيح مسلم", "Sahih Muslim"],
        ["others", "saheh-bokharee", "صحيح البخاري", "Sahih Al-Bukhari"],
        ["others", "alanbiya", "قصص الأنبياء", "Stories of the Prophets"],
        ["others", "riyad", "رياض الصالحين", "Riyad Al-Salihin"],
        ["others", "eid", "تكبيرات العيد", "EID's TAKBEER"],
        ["others", "alaikhtiarat_alfiqhayh_bin_baz", "كتاب الاختيارات الفقهية في مسائل العبادات والمعاملات من فتاوى الشيخ الإمام ابن باز -رحمه لله", "The Book of Jurisprudential Choices in Issues of Worship and Transactions from the Fatwas of Sheikh Ibn Baz"],
        ["others", "ramadan", "شهر رمضان المبارك", "Ramadan"]
    ];
    /* v8.7.69: the language of each non-Arabic station, taken from what MP3Quran itself says in the station's name
       ("... in the Urdu language", "... in Hausa", ...). Nothing is guessed: a station whose name states no language is not listed. */
    var LANGS = [
        ["en", "الإنجليزية", "English"], ["fr", "الفرنسية", "French"], ["ur", "الأردية", "Urdu"], ["tr", "التركية", "Turkish"],
        ["fa", "الفارسية", "Persian"], ["es", "الإسبانية", "Spanish"], ["pt", "البرتغالية", "Portuguese"], ["de", "الألمانية", "German"],
        ["ru", "الروسية", "Russian"], ["sq", "الألبانية", "Albanian"], ["bs", "البوسنية", "Bosnian"], ["el", "اليونانية", "Greek"],
        ["hu", "المجرية", "Hungarian"], ["ku", "الكردية", "Kurdish"], ["zh", "الصينية", "Chinese"], ["ko", "الكورية", "Korean"],
        ["ha", "الهوسا", "Hausa"], ["tz", "الأمازيغية", "Tamazight"], ["ky", "القرغيزية", "Kyrgyz"]
    ];
    var LANG_OF = {
        kids_bedtime_en: "en", translation_quran_english_basit: "en", translation_quran_english_bsfr: "en", translation_quran_english_walk_basit: "en", "mokhtasr-english": "en",
        translation_quran_french: "fr",
        translation_quran_urdu_basit: "ur", translation_quran_urdu_sds_shur: "ur", translation_quran_urdu_minsh: "ur", "mokhtasr-urdo": "ur",
        translation_quran_turkish: "tr", translation_quran_farsi: "fa", translation_quran_spanish_afs: "es", translation_quran_portuguese: "pt",
        translation_quran_german: "de", translation_quran_Russia: "ru", translation_quran_albanian: "sq", translation_quran_bosnia: "bs",
        translation_quran_greek: "el", translation_quran_hungarian: "hu", translation_quran_kurdish: "ku", translation_quran_chinese: "zh",
        translation_quran_Korean: "ko", Translation_Quran_Hausa: "ha", "mokhtasr-husa": "ha", translation_quran_tamazight: "tz", "mokhtasr-grgstan": "ky"
    };
    var EXTRA = { refaat_mp3islam: ["https://radio.mp3islam.com/listen/refaat/radio.mp3"],
        /* v8.9.97: kids stories. The two podcasts are lists of episodes (radio.js moves to the next address when one ends); the third is a live stream */
        kids_bedtime_en: ["https://drive.uber.radio/uber/forkidzbedtimestories/icecast.audio"], /* v8.9.104: back in the main kids list; it was in LANG_OF, which hid it from the Arabic list and mislabeled it "Translation of the meanings" in the languages view (its name has no " - ") */
        kids_mamaroza: ["https://media.podeo.co/episodes/MzA4MTQ/audio.mp3", "https://media.podeo.co/episodes/MzA4MTU/audio.mp3", "https://media.podeo.co/episodes/MzA4MTY/audio.mp3", "https://media.podeo.co/episodes/MzA4MTc/audio.mp3", "https://media.podeo.co/episodes/MzA4MTg/audio.mp3", "https://media.podeo.co/episodes/MzA4MTk/audio.mp3", "https://media.podeo.co/episodes/MzA4MjA/audio.mp3", "https://media.podeo.co/episodes/MzA4MjE/audio.mp3", "https://media.podeo.co/episodes/MzA4MjI/audio.mp3", "https://media.podeo.co/episodes/MzA4MjM/audio.mp3"],
        kids_kalila: [
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_06_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_07_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_08_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_09_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_10_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_11_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_12_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_13_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_14_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_15_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_16_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_17_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_18_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_19_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_20_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_21_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_22_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_23_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_24_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_25_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_01_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_02_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_03_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_04_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_05_ibnalmuqaffa_64kb.mp3",
            "https://archive.org/download/kalilawadimna_2608_librivox/kalilawadimna_26_ibnalmuqaffa_64kb.mp3"
        ],
        kids_granny: ["https://www.buzzsprout.com/2073248/episodes/17239522-.mp3", "https://www.buzzsprout.com/2073248/episodes/17142888-.mp3", "https://www.buzzsprout.com/2073248/episodes/16814444-.mp3", "https://www.buzzsprout.com/2073248/episodes/16814445-.mp3", "https://www.buzzsprout.com/2073248/episodes/16814426-.mp3", "https://www.buzzsprout.com/2073248/episodes/11922637-.mp3", "https://www.buzzsprout.com/2073248/episodes/11779928-.mp3"] };
    var list = [], byId = {}, i, r, o;
    for (i = 0; i < ROWS.length; i++) {
        r = ROWS[i];
        o = { cat: r[0], id: r[1], ar: r[2], en: r[3] };
        list.push(o);
        byId[o.id] = o;
    }
    /* v8.9.104: Kalila wa-Dimna chapter names, in playback order (stories first: the lion and
       the ox, then the remaining fables; the five introductions and the closing chapter last).
       Source: LibriVox recording of Ibn al-Muqaffa's Kalila wa-Dimna, Public Domain Mark 1.0,
       https://archive.org/details/kalilawadimna_2608_librivox */
    var EP_NAMES = {
        kids_kalila: [
            "باب الأسد والثور، الجزء الأول", "باب الأسد والثور، الجزء الثاني", "باب الأسد والثور، الجزء الثالث", "باب الأسد والثور، الجزء الرابع",
            "باب الفحص عن أمر دمنة، الجزء الأول", "باب الفحص عن أمر دمنة، الجزء الثاني",
            "باب الغراب والمطوقة والجرذ والسلحفاة والظبي", "باب البوم والغربان، الجزء الأول", "باب البوم والغربان، الجزء الثاني",
            "باب القرد والغيلم", "باب الناسك وابن عرس", "باب إيلاذ وشادرم وأبراخت", "باب السنور والجرذ", "باب الملك والطير فانزة",
            "باب الأسد والشعهر الصوام", "باب السائح والصائغ والقرد والببر والحية", "باب ابن الملك وابن الشريف وابن التاجر وابن الأكار",
            "باب الإسوار واللبؤة الشعهر", "باب الناسك والضيف", "باب الحمامة والثعلب ومالك الحزين",
            "مقدمة صاحب النسخة", "مقدمة علي بن الشاه الفارسي: سبب وضع الكتاب", "بعثة الملك أنو شروان لبرزويه المتطبب إلى الهند",
            "باب برزويه المتطبب", "باب غرض الكتاب لابن المقفع", "خاتمة الكتاب"
        ]
    };
    var SOURCES = {
        kids_kalila: { by: "LibriVox", license: "Public Domain Mark 1.0", url: "https://archive.org/details/kalilawadimna_2608_librivox" }
    };

    APL.radioStations = {
        cats: CATS,
        list: list,
        /* the non-Arabic stations grouped by language, in the LANGS order: [{ key, ar, en, items: [station, ...] }] */
        isForeign: function (id) { return LANG_OF.hasOwnProperty(id) && id !== "kids_bedtime_en"; } /* v8.9.112: English bedtime stories: in the main kids list AND the English group (his ask) */,
        /* v8.9.104: stations whose addresses are a finite list of episodes (played in order,
           position remembered), as opposed to live streams */
        episodic: function (id) { return id === "kids_mamaroza" || id === "kids_granny" || id === "kids_kalila"; },
        /* v8.9.104: display name of episode i (0-based) for episode-list stations, "" when unknown */
        epName: function (id, i) {
            var a = EP_NAMES[id];
            return (a && i >= 0 && i < a.length) ? a[i] : "";
        },
        /* v8.9.104: where an episode list came from (kept in the data, never shown on a page) */
        source: function (id) { return SOURCES[id] || null; },
        langGroups: function () {
            var out = [], k, j;
            for (k = 0; k < LANGS.length; k++) {
                var g = { key: LANGS[k][0], ar: LANGS[k][1], en: LANGS[k][2], items: [] };
                for (j = 0; j < list.length; j++) if (LANG_OF[list[j].id] === g.key) g.items.push(list[j]);
                if (g.items.length) out.push(g);
            }
            return out;
        },
        get: function (id) { return id && byId.hasOwnProperty(id) ? byId[id] : null; },
        urls: function (id) {
            if (!this.get(id)) return [];
            if (EXTRA.hasOwnProperty(id)) return EXTRA[id].slice();   /* v8.7.96: a station that is not on MP3Quran: its own live stream (Shoutcast AAC+, 64 kbps) */
            return ["https://qurango.net/radio/" + id, "https://backup.qurango.net/radio/" + id];
        }
    };
})(window);
