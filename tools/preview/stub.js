(function () {
  try {
    /* v1.43 (D26): the prefs used to be seeded on EVERY load, so a reload inside a test (a language
       change, a settings change) got the seeded Arabic back and the app looked like it never saved.
       A fresh profile still starts from a known state; a reload keeps the app's own state. */
    if (localStorage.getItem("apl.prefs")) { localStorage.setItem("apl.firstrun.city", "1"); localStorage.setItem("apl.newsSeen", "0.1.0"); localStorage.setItem("apl.newsSeenEver", "1"); }
    else {
    localStorage.setItem("apl.firstrun.city", "1");
    localStorage.setItem("apl.newsSeen", "0.1.0");
    localStorage.setItem("apl.newsSeenEver", "1");
    localStorage.setItem("apl.prefs", JSON.stringify({ city: "Makkah", country: "SA", prayerCity: "makkah", prayerAlerts: true, adhan: true, language: "ar", theme: "dark" }));
    localStorage.setItem("apl.city", JSON.stringify({ id: "makkah", name: "\u0645\u0643\u0629 \u0627\u0644\u0645\u0643\u0631\u0645\u0629", lat: 21.4225, lon: 39.8262, tz: "Asia/Riyadh" }));
    }
  } catch (e) {}
  window.webapis = {
    productinfo: { isSamsung: function () { return true; }, getModel: function () { return "QN85BA"; }, getFirmware: function () { return "1"; }, getDUID: function () { return "shot"; }, isTv: function () { return true; } },
    avplay: { open: function () {}, setDisplayRect: function () {}, prepareAsync: function () {}, play: function () {}, pause: function () {}, stop: function () {}, close: function () {}, setListener: function () {} },
    network: { getActiveType: function () { return "WIFI"; }, isConnected: function () { return true; } },
    time: { getCurrentTime: function () { return new Date(); }, setDateTimeChangeListener: function () {}, getTimeZone: function () { return "Africa/Cairo"; } }
  };
  window.tizen = {
    application: { getCurrentApplication: function () { return { appInfo: { id: "com.abrar.salah.Abrar" }, getRequestedAppControl: function () { return { appControl: { data: [] } }; } }; }, getAppsInfo: function (ok) { if (ok) ok([]); }, launch: function () {} },
    tvinputdevice: { registerKey: function () {}, getSupportedKeys: function () { return []; }, registerKeyBatch: function () {} },
    tvwindow: { getSourceList: function (ok) { if (ok) ok([]); } },
    alarm: { add: function () { return "shot-alarm"; }, remove: function () { return true; } },
    AlarmAbsolute: function (d) { this.d = d; }, ApplicationControl: function () {}, ApplicationControlData: function () {},
    systeminfo: { getCapability: function (c, ok) { if (ok) ok(""); }, getPropertyValue: function (p, ok) { if (ok) ok(""); } },
    tvaudiocontrol: { setVolume: function () {}, getVolume: function () { return 10; }, setMute: function () {}, isMute: function () { return false; }, registerVolumeChangeListener: function () {} },
    time: { getCurrentDateTime: function () { return new Date(); }, setDateTimeChangeListener: function () {}, getTimeZone: function () { return "Africa/Cairo"; } },
    filesystem: { getStorage: function () {} }, power: { request: function () {} }, package: { setPackageInfoEventListener: function () {} }, keymanager: {}, system: {}
  };

  /* screenshots: undo the desktop TV-preview frame and close the first-run question */
  function shotClean() {
    try {
      var doc = document.documentElement;
      doc.classList.remove("apl-preview");
      var rem = document.querySelector(".pv-remote"); if (rem && rem.parentNode) rem.parentNode.removeChild(rem);
      document.body.style.transform = "none";
      document.body.style.width = "1920px";
      document.body.style.height = "1080px";
      var d = document.querySelector('[role="dialog"]'); if (d && d.parentNode) d.parentNode.removeChild(d);
      if (window.APL && APL.firstRun && APL.firstRun.close) APL.firstRun.close();
    } catch (e) {}
  }
  window.addEventListener("load", function () {
    setTimeout(shotClean, 400);
    setTimeout(shotClean, 1500);
    setTimeout(shotClean, 3000);
    setTimeout(function () { try { if (window.APL && APL.firstRun && APL.firstRun.close) APL.firstRun.close(); var d = document.querySelector('[role="dialog"]'); if (d && d.parentNode) d.parentNode.removeChild(d); } catch (eF) {} }, 900);
    setTimeout(function () {
      try {
        var want = (location.hash || "").replace("#", "");
        if (want === "prayer" && window.APL && APL.prayerPage) APL.prayerPage.open();
        if (want === "settings" && window.APL && APL.abrarSettings) APL.abrarSettings.open();
        if (want === "settings-sound" && window.APL && APL.abrarSettings) APL.abrarSettings.open(4);
        if (want === "settings-look" && window.APL && APL.abrarSettings) APL.abrarSettings.open(5);
        if (want === "khatma" && window.APL && APL.abrarKhatma) setTimeout(function () { APL.abrarKhatma.open(); }, 300);
        if (want === "calc" && window.APL && APL.abrarCalc) setTimeout(function () { APL.abrarCalc.open(); }, 300);
        if (want === "mushaf" && window.APL && APL.quran) setTimeout(function () { APL.quran.open(); }, 300);
        if (want === "hadith" && window.APL) setTimeout(function () {
          if (APL.hadithPage && APL.hadithPage.open) { APL.hadithPage.open(); return; }
          if (APL.prayerPage && APL.prayerPage.openRiyad) { APL.prayerPage.open(); setTimeout(function () { APL.prayerPage.openRiyad(); }, 400); }
        }, 300);
        if (want === "adhkar" && window.APL && APL.prayerPage) setTimeout(function () { APL.prayerPage.open(); setTimeout(function () { APL.prayerPage.openAdhkar(); }, 400); }, 300);
        if (want === "radio-play" && window.APL) setTimeout(function () {
          try { APL.sys.setPref("radioStation", "saad_alghamdi"); APL.radio.state = function () { return { playing: true, engine: "avplay" }; }; } catch (e) {}
          if (APL.abrarRadio) APL.abrarRadio.open();
        }, 300);
        if (want === "radio" && window.APL) setTimeout(function () {
          var go = function () { if (APL.abrarRadio) APL.abrarRadio.open(); else { APL.prayerPage.open(); setTimeout(function () { APL.prayerPage.openStations(); }, 400); } };
          if (APL.radioStations) { go(); return; }
          if (APL.lazyLoad) APL.lazyLoad("js/radio-stations.js", function (ok) { if (ok && APL.radioStations) go(); });
        }, 300);
        if (want === "tasbih" && window.APL) setTimeout(function () { if (APL.tasbih) { APL.tasbih.open(); return; } APL.lazyLoad("js/tasbih-engine.js", function (a) { if (!a) return; APL.lazyLoad("js/tasbih.js", function (b) { if (b && APL.tasbih) APL.tasbih.open(); }); }); }, 300);
      } catch (e) {}
    }, 6000);


  });
})();
