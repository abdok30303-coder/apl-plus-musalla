# Notice & credits

## Original project
Salah Launcher is based on **APL Launcher** (APL-Launcher-for-TizenOS) by **Knikt (Gero Corp.)**. All credit for the launcher's original design and code belongs to its author; this edition adds the Arabic/prayer/Quran features and removes the original author's personal support link.

## Third-party content
- **Quran text** — Tanzil Project, Uthmani text v1.1, licensed CC BY 3.0. The copyright block in `app/data/quran/LICENSE-TANZIL.txt` must stay unchanged; the text must not be modified.
- **English translation (listening page, English mode)** - Saheeh International (key `english_saheeh`, by Noor International Center), served by QuranEnc.com (Encyclopedia of the Noble Quran, https://quranenc.com). It is loaded online at run time, one surah at a time, kept in memory only; it is not bundled. The wording is shown unaltered, except that the footnote reference numbers (such as [2011]) are hidden and the footnotes themselves are not shown. QuranEnc states its translations may be downloaded and re-published under its Terms and Policies; keep the publisher credit and do not alter the text. The credit also appears in the Quran player options.
- **English tafsir (Mushaf verse tafsir, English mode)** - Ibn Kathir (Abridged), English, fetched online one verse at a time from the Quran Foundation API (https://api.quran.com, developer terms: https://api-docs.quran.com/legal/developer-terms/). It is shown inside the app only, kept in memory for the session, never stored or bundled, and not redistributed. Credit: Quran Foundation. Offline, Tafsir al-Saadi is shown instead.
- **Quran listening page background** (`app/images/quran-bg.webp`) - "Quran, Tunisia.JPG" by Habib M'henni, own work, public domain (Wikimedia Commons: https://commons.wikimedia.org/wiki/File:Quran,_Tunisia.JPG). Cropped to 16:9 and resized to 1920x1080 and stored as WebP; no other change.
- **Home wallpapers 24-25, 27-47 and 50-53** (`app/images/wallpapers/wp24` to `wp47`, `wp50` to `wp53`; there is no wp26, wp48 or wp49) - AI-generated images. Shipped as supplied (1920 pixels wide, no further recompression).
- **Arabic texts** - the Riyad as-Salihin, Wisdom (al-Hikam) and tafsir texts are from old Arabic books in the public domain; the source of each is named on its screen.
- **English hadith translation** - the English translation of the hadith meanings is the sunnah.com translation, and it is attributed to sunnah.com on the screen.
- **Fonts** — Tajawal, Cairo, Almarai, IBM Plex Sans Arabic, Noto Kufi Arabic, Noto Naskh Arabic, El Messiri, Readex Pro, Changa; SIL Open Font License 1.1 (via Fontsource).
- **Online services used at run time** — AlAdhan (prayer times), Open-Meteo (weather), EveryAyah and QuranEnc (recitations, translation), the Egyptian Quran Radio stream, Bing/NASA wallpapers. Each has its own terms.
- **TMDB** — only if you add your own key: this product uses the TMDB API but is not endorsed or certified by TMDB.
- **Vetro** — optional integration with the Vetro root app (andrearicci93/vetro); not included.

## Trademarks
App names and logos in `app/images/apps/` (Netflix, YouTube, Spotify and others) belong to their owners. They are used only to identify the apps installed on the TV; this project is not affiliated with or endorsed by them.
