package com.instinct.ezcam;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/** One screen: the TV's address, the code from the TV, and a switch. Nothing else. */
public class MainActivity extends Activity {

    /** The last send the owner asked for, so a failure dialog can offer it again. */
    private Runnable lastSend;
    private static final String CHANNEL = "status";
    private static final int NOTE_ID = 1;
    private static final int ASK_NOTIFICATIONS = 1;

    private Prefs prefs;
    private TextView status;
    private TextView phoneLine;
    private EditText codeField;
    private EditText ipField;
    private TextView pauseStatus;

    /** What the owner types, made safe: "http://192.168.1.20:8931/" becomes "192.168.1.20". */
    static String normalizeHost(String raw) {
        String h = raw == null ? "" : raw.trim();
        if (h.startsWith("http://")) h = h.substring(7);
        if (h.startsWith("https://")) h = h.substring(8);
        int slash = h.indexOf('/');
        if (slash >= 0) h = h.substring(0, slash);
        int colon = h.indexOf(':');
        if (colon >= 0) h = h.substring(0, colon);
        return h.trim();
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = new Prefs(this);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        /* Room under the last button for the on-screen navigation bar, so nothing on this screen
           is out of reach on a small phone (his 25 Dec report: the bottom could not be reached). */
        root.setPadding(48, 64, 48, 180);
        root.setBackgroundColor(Color.parseColor("#101418"));

        TextView title = new TextView(this);
        title.setText(getString(R.string.app_name));
        title.setTextSize(26);
        title.setTextColor(Color.WHITE);
        root.addView(title);

        status = new TextView(this);
        status.setTextSize(15);
        status.setTextColor(Color.parseColor("#9fd3ff"));
        status.setPadding(0, 16, 0, 24);
        root.addView(status);

        /* The phone's own address is never the TV's: a stored one is dropped, and the field
           stays empty with its hint instead of offering an address that cannot work. */
        String storedIp = prefs.ip();
        if (Discovery.isOwn(storedIp)) { storedIp = ""; prefs.setIp(""); }
        final EditText ip = field(getString(R.string.tv_addr_hint), storedIp, InputType.TYPE_CLASS_TEXT);
        ipField = ip;
        root.addView(ip);

        /* The phone's own address, as a reference only - it is never put in the field above. */
        phoneLine = new TextView(this);
        phoneLine.setTextSize(12);
        phoneLine.setTextColor(Color.parseColor("#7a8899"));
        phoneLine.setPadding(0, 4, 0, 8);
        phoneLine.setText(phoneLine());
        root.addView(phoneLine);
        /* The port is never asked for: the TV's own address is enough, and a number in the face of
           the owner is exactly what this screen must not have. The saved port (8931 unless it was
           changed once) is used as it is. */
        final EditText pkg = field(getString(R.string.pkg_hint), prefs.pkg(), InputType.TYPE_CLASS_TEXT);
        root.addView(pkg);
        final EditText code = field("6-digit code shown on the TV", "", InputType.TYPE_CLASS_NUMBER);
        codeField = code;
        root.addView(code);

        root.addView(button("Find the TV", new View.OnClickListener() {
            public void onClick(View v) {
                findTheTv(ip);
            }
        }));

        root.addView(button("Save the address", new View.OnClickListener() {
            public void onClick(View v) {
                String typedHost = normalizeHost(ip.getText().toString());
                if (Discovery.isOwn(typedHost)) {
                    ip.setText("");
                    prefs.setIp("");
                    Toast.makeText(MainActivity.this, getString(R.string.same_as_phone), Toast.LENGTH_LONG).show();
                    refresh();
                    return;
                }
                prefs.setIp(typedHost);
                ip.setText(prefs.ip());
                prefs.setPkg(pkg.getText().toString());
                Toast.makeText(MainActivity.this, "Saved", Toast.LENGTH_SHORT).show();
                refresh();
            }
        }));

        root.addView(button("Pair with the code", new View.OnClickListener() {
            public void onClick(View v) {
                if (prefs.ip().isEmpty()) {
                    Toast.makeText(MainActivity.this, "Enter the TV address first", Toast.LENGTH_LONG).show();
                    return;
                }
                final String typed = code.getText().toString().trim();
                new Thread(new Runnable() {
                    public void run() {
                        try {
                            new TvClient(prefs).pair(typed, Build.MODEL);
                            ui("Paired");
                        } catch (Exception e) {
                            ui(readable(e));
                        }
                    }
                }).start();
            }
        }));

        final Runnable sendTest = new Runnable() {
            public void run() {
                if (prefs.ip().isEmpty()) {
                    Toast.makeText(MainActivity.this, "Enter the TV address first", Toast.LENGTH_LONG).show();
                    return;
                }
                new Thread(new Runnable() {
                    public void run() {
                        /* v1.8.4: this used to send an EMPTY image (""), so the "test card" proved nothing
                           about pictures - the card could only ever be text. It now draws a 1920x1080 picture,
                           sends it on the same path a real alert takes, and reports the size and the time. */
                        try {
                            long t0 = System.currentTimeMillis();
                            String img = testCardJpeg();
                            /* v1.8.4: no picture means no test. Sending words and calling it a card is
                               exactly what made the old button useless. */
                            if (img == null || img.isEmpty()) {
                                ui("Test card NOT sent: the picture could not be prepared on this phone");
                                return;
                            }
                            String id = new TvClient(prefs).notify("Camera alert", "Test from the phone", img, true);
                            long ms = System.currentTimeMillis() - t0;
                            ui("Sent (" + ms + " ms) · picture " + (img.length() * 3 / 4 / 1024) + " KB" +
                               (id == null || id.isEmpty() ? "" : " · id " + id));
                        } catch (Exception e) {
                            showFailed(e);
                        }
                    }
                }).start();
            }
        };
        lastSend = sendTest;
        root.addView(button("Pair again with the TV", new View.OnClickListener() {
            public void onClick(View v) {
                askAndPair(true);
            }
        }));

        root.addView(button("Send a test card", new View.OnClickListener() {
            public void onClick(View v) { sendTest.run(); }
        }));

        /* The camera on the home network: find it, ask what it can do, take one picture.
           One tap, and the answer stays on the screen. */
        TextView camLabel = new TextView(this);
        camLabel.setText("Camera verification code");
        camLabel.setTextSize(14);
        camLabel.setTextColor(Color.parseColor("#9fd3ff"));
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.topMargin = 18;
        camLabel.setLayoutParams(clp);
        root.addView(camLabel);
        /* The same field() the other inputs use: the plain one drew only its underline and the
           hint was unreadable on this dark screen (his screenshot, 25 Dec). */
        final EditText camCode = field("the 6 letters on the camera's label", prefs.camCode(),
                InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS);
        camCode.setSingleLine(true);
        root.addView(camCode);

        final Button sens = button("Sensitivity: medium", null);
        sens.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                prefs.setMotionLevel((prefs.motionLevel() + 1) % 3);
                sens.setText("Sensitivity: " + new String[]{"high", "medium", "low"}[prefs.motionLevel()]);
            }
        });
        sens.setText("Sensitivity: " + new String[]{"high", "medium", "low"}[prefs.motionLevel()]);
        root.addView(sens);

        /* v1.8.1 (his request, 26 Dec): mute the notification sound from the phone. On, it sends an explicit
           mute command with every notification and the TV writes down that it obeyed; off, it sends nothing
           about sound and the TV follows its own setting. */
        final Button mute = button("", null);
        mute.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                prefs.setMuteSound(!prefs.muteSound());
                mute.setText("Notification sound: " + (prefs.muteSound() ? "muted" : "the TV decides"));
            }
        });
        mute.setText("Notification sound: " + (prefs.muteSound() ? "muted" : "the TV decides"));
        root.addView(mute);

        root.addView(sectionLabel("Cameras"));
        camsBox = new LinearLayout(this);
        camsBox.setOrientation(LinearLayout.VERTICAL);
        root.addView(camsBox);

        root.addView(button("Find cameras", new View.OnClickListener() {
            public void onClick(View v) { findCameras(); }
        }));

        root.addView(button("Add a camera", new View.OnClickListener() {
            public void onClick(View v) { editCamera(null); }
        }));

        /* v1.7.2 (his decision): the card on the TV never makes a sound, so the switch that used to
           be here is gone rather than left doing nothing. What is here instead is the pause: stop
           SENDING to the TV for a while, or for good, while the camera notifications keep arriving. */
        root.addView(sectionLabel("Sending to the TV"));

        pauseStatus = new TextView(this);
        pauseStatus.setTextSize(15);
        pauseStatus.setTextColor(Color.parseColor("#9fd3ff"));
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        plp.topMargin = 6;
        pauseStatus.setLayoutParams(plp);
        root.addView(pauseStatus);
        refreshPause();

        root.addView(button("Pause for 15 minutes", pauseFor(Pause.MIN_15)));
        root.addView(button("Pause for 30 minutes", pauseFor(Pause.MIN_30)));
        root.addView(button("Pause for 1 hour", pauseFor(Pause.HOUR)));
        root.addView(button("Pause for 2 hours", pauseFor(Pause.HOURS_2)));
        root.addView(button("Pause until morning (07:00)", pauseFor(-1L)));
        root.addView(button("Stop sending for good", new View.OnClickListener() {
            public void onClick(View v) {
                Pause.forever(prefs);
                Pause.cancel(MainActivity.this);
                refreshPause();
                Toast.makeText(MainActivity.this, Pause.text(prefs), Toast.LENGTH_LONG).show();
            }
        }));
        root.addView(button("Bring the notifications back", new View.OnClickListener() {
            public void onClick(View v) {
                Pause.resume(MainActivity.this, prefs);
                refreshPause();
                Toast.makeText(MainActivity.this, Pause.text(prefs), Toast.LENGTH_LONG).show();
            }
        }));



        root.addView(button("Check the camera", new View.OnClickListener() {
            public void onClick(View v) {
                prefs.setCamCode(camCode.getText().toString());
                if (prefs.camCode().isEmpty()) {
                    Toast.makeText(MainActivity.this, "Type the camera's verification code first", Toast.LENGTH_LONG).show();
                    return;
                }
                status.setText("Looking for the camera on this Wi-Fi…");
                new Thread(new Runnable() {
                    public void run() {
                        final String out = checkCamera();
                        runOnUiThread(new Runnable() {
                            public void run() {
                                prefs.setCamReport(out);
                                status.setText(out);
                            }
                        });
                    }
                }).start();
            }
        }));

        root.addView(button("Turn on", new View.OnClickListener() {
            public void onClick(View v) {
                prefs.setEnabled(true);
                startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, ASK_NOTIFICATIONS);
                }
                Toast.makeText(MainActivity.this, "Allow \"" + getString(R.string.app_name) + "\" in the list, then come back", Toast.LENGTH_LONG).show();
                refresh();
            }
        }));

        /* v1.8.4 (his request): a real test card with a picture, sent through the same path a camera alert
           takes - same fields, same sound command, same signature - with one field that says it is a test so
           the TV's gap never blocks it. */
        root.addView(button("كارت تجريبي بصورة (Test card)", new View.OnClickListener() {
            public void onClick(View v) {
                final long t0 = System.currentTimeMillis();
                new Thread(new Runnable() {
                    public void run() {
                        try {
                            String img = testCardJpeg();
                            String id = new TvClient(prefs).notify("اختبار · كارت تجريبي", "اختبار من الموبايل", img, true);
                            final long ms = System.currentTimeMillis() - t0;
                            ui("Test card sent (" + ms + " ms)" + (id == null || id.isEmpty() ? "" : " · id " + id) +
                               " · picture " + (img.isEmpty() ? "none" : (img.length() * 3 / 4 / 1024) + " KB"));
                        } catch (Exception e) {
                            final long ms = System.currentTimeMillis() - t0;
                            ui("Test card FAILED (" + ms + " ms): " + String.valueOf(e.getMessage()));
                        }
                    }
                }).start();
            }
        }));

        root.addView(button("Turn off", new View.OnClickListener() {
            public void onClick(View v) {
                prefs.setEnabled(false);
                hideStatus();
                Toast.makeText(MainActivity.this, "Off", Toast.LENGTH_SHORT).show();
                refresh();
            }
        }));

        /* The whole screen scrolls: with four cameras in the list this page is taller than any
           phone, and a page that does not scroll hides its own settings. */
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(root);
        setContentView(scroll);
        showCameras();
        refresh();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (prefs != null) { refresh(); if (prefs.enabled()) showStatus(); else hideStatus(); }
        autoAsk();
    }

    private long lastAsk = 0;
    /** What the pairing is doing right now, in the owner's words, on the main screen. */
    private static volatile String pairNote = "";

    /** The numbers come to the screen by themselves: while the app is open and not yet paired it
        asks the TV once a minute at most, the launcher puts the numbers up, and the phone reads
        them and pairs. "Pair again" uses the same path on demand, even when a pairing is saved. */
    private void autoAsk() { askAndPair(false); }

    private void askAndPair(final boolean force) {
        try {
            if (prefs == null) return;
            final String host = prefs.ip();
            if (host == null || host.trim().isEmpty()) {
                pairNote = getString(R.string.numbers_no_tv);
                refresh();
                return;
            }
            if (!force && !prefs.token().isEmpty()) return;
            long now = System.currentTimeMillis();
            if (!force && now - lastAsk < 60000) return;
            lastAsk = now;
            final int port = prefs.port();
            pairNote = getString(R.string.numbers_asking);
            runOnUiThread(new Runnable() { public void run() { refresh(); } });
            new Thread(new Runnable() {
                public void run() {
                    String result = Pairer.askScreen(host, port);
                    if (Pairer.ASK_TOO_SOON.equals(result)) result = Pairer.ASKED;
                    if (!Pairer.ASKED.equals(result)) {
                        /* A saved pairing is not a broken feature: the status line says both
                           things, and the dialog says why the TV did not answer. */
                        final boolean paired = !prefs.token().isEmpty();
                        final String why = Pairer.ASK_OLD_TV.equals(result) ? getString(R.string.numbers_old_tv)
                                : Pairer.ASK_TOO_SOON.equals(result) ? getString(R.string.numbers_already)
                                : getString(R.string.numbers_no_answer);
                        pairNote = paired ? getString(R.string.numbers_paired_ask_failed, host, String.valueOf(port)) + " " + why : why;
                        final String details = Probe.report(host, port);
                        runOnUiThread(new Runnable() { public void run() {
                            if (status != null) refresh();
                            new android.app.AlertDialog.Builder(MainActivity.this)
                                    .setTitle(getString(R.string.numbers_why_title))
                                    .setMessage(details)
                                    .setPositiveButton(android.R.string.ok, null)
                                    .show();
                        }});
                        return;
                    }
                    pairNote = getString(R.string.numbers_on_screen);
                    runOnUiThread(new Runnable() { public void run() {
                        Toast.makeText(MainActivity.this, pairNote, Toast.LENGTH_LONG).show();
                        refresh();
                    }});
                    /* The launcher opens its window on its own two-second beat, so the code is
                       read a few seconds after the ask, and tried again before giving up. */
                    for (int i = 0; i < 4; i++) {
                        try { Thread.sleep(3000); } catch (InterruptedException e) { return; }
                        final String[] note = new String[1];
                        Pairer.autoPair(prefs, host, port, new Pairer.Callback() {
                            public void onResult(final boolean paired, final String name, final String n) {
                                note[0] = n;
                                runOnUiThread(new Runnable() {
                                    public void run() {
                                        if (paired && codeField != null) codeField.setText("••••••");
                                        pairNote = paired ? getString(R.string.numbers_paired) : n;
                                        Toast.makeText(MainActivity.this, n, Toast.LENGTH_LONG).show();
                                        refresh();
                                    }
                                });
                            }
                        });
                        try { Thread.sleep(6000); } catch (InterruptedException e) { return; }
                        if (!prefs.token().isEmpty()) return;
                    }
                }
            }).start();
        } catch (Throwable t) {
            // Asking is a convenience; nothing about sending depends on it.
        }
    }

    @Override
    public void onRequestPermissionsResult(int what, String[] perms, int[] granted) {
        if (prefs.enabled()) showStatus();
        refresh();
    }

    /** A failure said in one short sentence the owner can act on: never a raw host error, never
        a status code, never a number (his 8.9.297 request). */
    private String readable(Exception e) {
        String m = String.valueOf(e == null ? "" : e.getMessage()).toLowerCase();
        if (m.contains("not paired")) return getString(R.string.why_not_paired);
        if (m.contains("unexpected end") || m.contains("eof") || m.contains("reset") || m.contains("broken pipe")) {
            return getString(R.string.why_cut);
        }
        if (m.contains("refused") || m.contains("403")) return getString(R.string.why_refused);
        if (m.contains("failed to connect") || m.contains("econnrefused") || m.contains("timed out")) {
            return getString(R.string.why_no_receiver);
        }
        if (m.contains("no tv address") || m.contains("invalid host") || m.contains("unable to resolve")) {
            return getString(R.string.why_unreachable);
        }
        return getString(R.string.why_generic);
    }

    /** Looks for the TV on this Wi-Fi and offers what it finds. */
    private void findTheTv(final EditText ipField) {
        final List<Discovery.Device> seen = new ArrayList<Discovery.Device>();
        Toast.makeText(this, "Searching the home network…", Toast.LENGTH_SHORT).show();
        Discovery.scan(prefs.port(), new Discovery.Callback() {
            public void onFound(final List<Discovery.Device> soFar) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        seen.clear();
                        seen.addAll(soFar);
                    }
                });
            }

            public void onDone(final List<Discovery.Device> all) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        if (all.isEmpty()) {
                            String phone = Discovery.localIp();
                            String range = Discovery.rangeOf(phone);
                            new android.app.AlertDialog.Builder(MainActivity.this)
                                    .setTitle(R.string.no_tv_title)
                                    .setMessage(getString(R.string.no_tv_short))
                                    .setPositiveButton("Search again", new android.content.DialogInterface.OnClickListener() {
                                        public void onClick(android.content.DialogInterface d, int w) { findTheTv(ipField); }
                                    })
                                    .setNegativeButton("Type the address", null)
                                    .show();
                            return;
                        }
                        if (all.size() == 1) {
                            if (!all.get(0).ready) { showNotReady(all.get(0)); return; }
                            useTv(ipField, all.get(0).ip, false);
                            pairNow(all.get(0).ip);
                            return;
                        }
                        String[] labels = new String[all.size()];
                        for (int i = 0; i < all.size(); i++) labels[i] = all.get(i).label();
                        new android.app.AlertDialog.Builder(MainActivity.this)
                                .setTitle(all.size() == 1 ? "TV found — choose it" : "Choose the TV")
                                .setItems(labels, new android.content.DialogInterface.OnClickListener() {
                                    public void onClick(android.content.DialogInterface d, int which) {
                                        if (!all.get(which).ready) { showNotReady(all.get(which)); return; }
                                        useTv(ipField, all.get(which).ip, false);
                                        pairNow(all.get(which).ip);
                                    }
                                })
                                .show();
                    }
                });
            }
        });
    }

    /** Asks the TV to show its numbers, then takes them: the one step the owner does by hand. */
    private void askTheScreen(final EditText ipField, final EditText codeField) {
        if (prefs.ip().isEmpty()) {
            Toast.makeText(this, "Press Find the TV first", Toast.LENGTH_LONG).show();
            return;
        }
        Toast.makeText(this, "Asking the TV to show its numbers…", Toast.LENGTH_SHORT).show();
        new Thread(new Runnable() {
            public void run() {
                final String result = Pairer.askScreen(prefs.ip(), prefs.port());
                runOnUiThread(new Runnable() {
                    public void run() {
                        if (Pairer.ASKED.equals(result)) {
                            showCodeDialog(codeField);
                        } else if (Pairer.ASK_OLD_TV.equals(result)) {
                            Toast.makeText(MainActivity.this,
                                    "This TV build cannot be asked. Open Camera notifications › Pairing code on the TV, then type the numbers here.",
                                    Toast.LENGTH_LONG).show();
                        } else if (Pairer.ASK_TOO_SOON.equals(result)) {
                            Toast.makeText(MainActivity.this, "Asked a moment ago — look at the TV screen.", Toast.LENGTH_LONG).show();
                        } else {
                            Toast.makeText(MainActivity.this,
                                    "The TV did not answer. Check that it is on, on the same Wi-Fi, and that Camera notifications is on.",
                                    Toast.LENGTH_LONG).show();
                        }
                    }
                });
            }
        }).start();
    }

    private void showCodeDialog(final EditText codeField) {
        final EditText input = new EditText(this);
        input.setHint("6-digit code from the TV");
        input.setInputType(InputType.TYPE_CLASS_NUMBER);
        new android.app.AlertDialog.Builder(this)
                .setTitle("Numbers on the TV")
                .setMessage("Read the numbers on the TV screen and type them here.")
                .setView(input)
                .setPositiveButton("Pair", new android.content.DialogInterface.OnClickListener() {
                    public void onClick(android.content.DialogInterface d, int w) {
                        String typed = input.getText().toString().trim();
                        if (codeField != null) codeField.setText(typed);
                        pairWithCode(typed);
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void pairWithCode(final String code) {
        if (!code.matches("\\d{6}")) {
            Toast.makeText(this, "The code is six numbers", Toast.LENGTH_LONG).show();
            return;
        }
        new Thread(new Runnable() {
            public void run() {
                try {
                    new TvClient(prefs).pair(code, android.os.Build.MODEL);
                    runOnUiThread(new Runnable() {
                        public void run() {
                            Toast.makeText(MainActivity.this, "Paired with " + prefs.ip(), Toast.LENGTH_LONG).show();
                            refresh();
                        }
                    });
                } catch (Exception e) {
                    final String why = readable(e);
                    runOnUiThread(new Runnable() {
                        public void run() { Toast.makeText(MainActivity.this, why, Toast.LENGTH_LONG).show(); }
                    });
                }
            }
        }).start();
    }

    /** Pairs with the TV without a single tap beyond choosing it. */
    private void pairNow(final String ip) {
        Toast.makeText(this, "Pairing with " + ip + "…", Toast.LENGTH_SHORT).show();
        Pairer.autoPair(prefs, ip, prefs.port(), new Pairer.Callback() {
            public void onResult(final boolean paired, final String name, final String note) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        if (paired && codeField != null) codeField.setText("••••••");
                        Toast.makeText(MainActivity.this, note, Toast.LENGTH_LONG).show();
                        refresh();
                    }
                });
            }
        });
    }

    /** Fills the address and offers the pairing straight away; a published code is filled in. */
    private void useTv(EditText ipField, String ip, boolean offerPair) {
        prefs.setIp(ip);
        ipField.setText(ip);
        refresh();
        if (!offerPair) return;
        new android.app.AlertDialog.Builder(this)
                .setTitle("TV found")
                .setMessage(ip + "\n\nPair it now? The TV shows a 6-digit code.")
                .setPositiveButton("Pair", new android.content.DialogInterface.OnClickListener() {
                    public void onClick(android.content.DialogInterface d, int w) {
                        Toast.makeText(MainActivity.this, "Type the 6-digit code from the TV, then press Pair with the code", Toast.LENGTH_LONG).show();
                    }
                })
                .setNegativeButton("Later", null)
                .show();
    }

    /** A Samsung screen was found, but the launcher's receiver on it is not answering yet. */
    private void showNotReady(final Discovery.Device d) {
        new android.app.AlertDialog.Builder(this)
                .setTitle(R.string.samsung_found)
                .setMessage(d.ip + "\n" + getString(R.string.receiver_silent)
                        + "\n\n" + getString(R.string.receiver_hint))
                .setPositiveButton(android.R.string.ok, null)
                .show();
    }

    /** The phone's own address, as a reference line under the TV address. Never a TV address. */
    private String phoneLine() {
        String phone = Discovery.localIp();
        if (phone.isEmpty()) return getString(R.string.phone_unknown);
        return getString(R.string.phone_addr, phone, Discovery.rangeOf(phone));
    }

    /** A failed send, with the likely causes and the two addresses that matter. */
    private void showFailed(Exception e) {
        final Runnable again = lastSend;
        /* One reason, in one short sentence: no addresses, no ranges, no codes (his 8.9.297). */
        final String msg = readable(e) + "\n\n" + getString(R.string.hint_short);
        runOnUiThread(new Runnable() {
            public void run() {
                new android.app.AlertDialog.Builder(MainActivity.this)
                        .setTitle(R.string.not_sent)
                        .setMessage(msg)
                        .setPositiveButton(R.string.start_it, new android.content.DialogInterface.OnClickListener() {
                            public void onClick(android.content.DialogInterface d, int w) {
                                if (again != null) runOnUiThread(again); else if (ipField != null) findTheTv(ipField);
                            }
                        })
                        .setNegativeButton(android.R.string.ok, null)
                        .show();
            }
        });
    }

    /** Find the camera, ask it what it can do, take one picture - all on this Wi-Fi. */
    private String checkCamera() {
        StringBuilder b = new StringBuilder();
        try {
            Onvif onvif = new Onvif("admin", prefs.camCode());
            onvif.knownProfile = prefs.camProfile();
            String myIp = Discovery.localIp();
            b.append("This phone: ").append(myIp.isEmpty() ? "no address" : myIp).append('\n');
            java.util.List<Onvif.Found> found = onvif.discover(myIp, 6000);
            if (found.isEmpty()) {
                b.append("No camera answered on this Wi-Fi.\n");
                b.append("Check that the phone is on the camera's Wi-Fi and that ONVIF/RTSP is on in the EZVIZ app.");
                return b.toString();
            }
            for (Onvif.Found f : found) b.append("Found: ").append(f.toString()).append('\n');
            Onvif.Report r = onvif.check(found.get(0));
            b.append(r.text()).append('\n');
            if (!r.profile.isEmpty()) prefs.setCamProfile(r.profile);
            if (r.picture != null) prefs.setLast("picture: " + r.picture.length + " bytes");
            b.append(r.events ? (r.pullPoint.isEmpty() ? "events: the camera refused a subscription" : "events: subscribed, ready for motion")
                              : "events: not offered - the phone's notification stays the trigger");
            /* What the watcher is doing, and the last three things the camera actually said:
               without this, "no card" is a guess about which half failed. */
            b.append("\nwatcher: ").append(Watcher.isWatching() ? "listening" : "not running")
             .append(", events so far: ").append(Watcher.events());
            for (String line : Watcher.rawLines()) b.append("\n  ").append(line);
            java.util.List<MultiMotion.Stat> per = MultiMotion.lastStats();
            for (MultiMotion.Stat st : per) {
                String ago = st.lastOk == 0 ? "never"
                        : (System.currentTimeMillis() - st.lastOk) / 1000 + "s ago";
                b.append("\n  ").append(st.name).append(" (").append(st.ip).append("): ")
                 .append(st.ever ? "picture " + ago + ", change " + st.lastChanged + " cells" : st.lastWhy)
                 .append(", cards ").append(st.cards);
            }
            b.append("\nmotion watch: ").append(MotionWatch.frames()).append(" frames compared, last change ")
             .append(MotionWatch.lastChanged()).append(" cells (mean ").append(MotionWatch.lastDiff())
             .append("/255), threshold ").append(prefs.motionThreshold()).append(" cells")
             .append(", motion now: ").append(MotionWatch.motionRecently() ? "yes" : "no");
            b.append("\npackages seen (since install):");
            String table = prefs.seenTable();
            b.append(table.isEmpty() ? "\n  none yet" : "\n" + table);
            b.append("\nphone notifications:");
            String[] notifs = EzListener.seenLines();
            if (notifs.length == 0) b.append("\n  none seen since the app started");
            for (String line : notifs) b.append("\n  ").append(line);
        } catch (Exception e) {
            b.append("check failed: ").append(e.getClass().getSimpleName());
        }
        return b.toString();
    }

    private void ui(final String text) {
        runOnUiThread(new Runnable() {
            public void run() { Toast.makeText(MainActivity.this, text, Toast.LENGTH_LONG).show(); refresh(); }
        });
    }

    private EditText field(String hint, String value, int type) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setText(value);
        e.setInputType(type);
        e.setTextColor(Color.WHITE);
        e.setHintTextColor(Color.parseColor("#7a8899"));
        return e;
    }

    /** v1.7.2: one handler for every pause length; -1 means "until the next 07:00". */
    private View.OnClickListener pauseFor(final long millis) {
        return new View.OnClickListener() {
            public void onClick(View v) {
                if (millis < 0) Pause.until(MainActivity.this, prefs, Pause.morning());
                else Pause.forAWhile(MainActivity.this, prefs, millis);
                refreshPause();
                Toast.makeText(MainActivity.this, Pause.text(prefs), Toast.LENGTH_LONG).show();
            }
        };
    }

    /** The line that says which state the sending is in, in the same words the pause uses. */
    private void refreshPause() {
        try {
            if (pauseStatus != null) pauseStatus.setText(Pause.text(prefs));
        } catch (Throwable t) {}
    }

    private Button button(String label, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setGravity(Gravity.CENTER);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.topMargin = 12;
        b.setLayoutParams(p);
        return b;
    }

    /** A quiet, permanent line while the app is on, using the white small icon. */
    private void showStatus() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return;
            Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, getString(R.string.status_title), NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
                b = new Notification.Builder(this, CHANNEL);
            } else {
                b = new Notification.Builder(this);
            }
            b.setSmallIcon(R.drawable.ic_stat_ezcam)
                    .setContentTitle(getString(R.string.status_title))
                    .setContentText(getString(R.string.status_text))
                    .setOngoing(true)
                    .setOnlyAlertOnce(true)
                    .setShowWhen(false);
            nm.notify(NOTE_ID, b.build());
        } catch (Throwable t) {
            // A status line is a convenience; nothing about sending depends on it.
        }
    }

    private void hideStatus() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTE_ID);
        } catch (Throwable t) {}
    }

    private LinearLayout camsBox;

    private android.widget.TextView sectionLabel(String text) {
        android.widget.TextView t = new android.widget.TextView(this);
        t.setText(text);
        t.setTextColor(Color.parseColor("#E7C27A"));
        t.setTextSize(16);
        t.setPadding(0, 22, 0, 6);
        return t;
    }

    /** One row per camera: its own name, its address, its code, and a way out. */
    private void showCameras() {
        if (camsBox == null) return;
        camsBox.removeAllViews();
        final java.util.List<Cameras.Cam> list = Cameras.load(prefs);
        if (list.isEmpty()) {
            android.widget.TextView t = new android.widget.TextView(this);
            t.setText("No cameras in the list. The one camera that is found is still watched.");
            t.setTextColor(Color.parseColor("#9fb0c4"));
            camsBox.addView(t);
            return;
        }
        for (final Cameras.Cam c : list) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            android.widget.TextView name = new android.widget.TextView(this);
            name.setText(c.name + "\n" + c.ip + (c.code.isEmpty() ? "" : " · code saved"));
            name.setTextColor(Color.WHITE);
            name.setTextSize(14);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            row.addView(name, lp);
            Button edit = new Button(this);
            edit.setText("Edit");
            edit.setAllCaps(false);
            edit.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { editCamera(c); }
            });
            Button del = new Button(this);
            del.setText("Remove");
            del.setAllCaps(false);
            del.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    Cameras.remove(prefs, c.ip);
                    showCameras();
                    refresh();
                }
            });
            row.addView(edit);
            row.addView(del);
            camsBox.addView(row);
        }
    }

    /** Add or change one camera. The name it comes with is the one the camera gave, not ours. */
    private void editCamera(final Cameras.Cam existing) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        final EditText n = field("Camera name", existing == null ? "" : existing.name, InputType.TYPE_CLASS_TEXT);
        final EditText a = field("Address, like 192.168.8.78", existing == null ? "" : existing.ip, InputType.TYPE_CLASS_TEXT);
        final EditText c = field("Verification code", existing == null ? "" : existing.code, InputType.TYPE_CLASS_TEXT);
        box.addView(n);
        box.addView(a);
        box.addView(c);
        new android.app.AlertDialog.Builder(this)
                .setTitle(existing == null ? "Add a camera" : "Change the camera")
                .setView(box)
                .setPositiveButton("Save", new android.content.DialogInterface.OnClickListener() {
                    public void onClick(android.content.DialogInterface d, int w) {
                        String ip = normalizeHost(a.getText().toString());
                        String name = n.getText().toString().trim();
                        String code = c.getText().toString().trim();
                        if (ip.isEmpty()) { Toast.makeText(MainActivity.this, "The address is empty", Toast.LENGTH_LONG).show(); return; }
                        if (name.isEmpty()) name = "Camera " + ip;
                        if (existing != null) Cameras.remove(prefs, existing.ip);
                        Cameras.add(prefs, new Cameras.Cam(name, ip, code));
                        showCameras();
                        refresh();
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    /** Every camera that answers on this Wi-Fi, added with the name it gives itself. */
    private void findCameras() {
        Toast.makeText(this, "Looking for cameras on this Wi-Fi…", Toast.LENGTH_SHORT).show();
        new Thread(new Runnable() {
            public void run() {
                final StringBuilder found = new StringBuilder();
                try {
                    Onvif onvif = new Onvif("admin", prefs.camCode());
                    java.util.List<Onvif.Found> all = onvif.discover(Discovery.localIp(), 6000);
                    for (Onvif.Found f : all) {
                        String own = onvif.deviceName(f);
                        String name = own.isEmpty() ? "Camera " + f.ip : own;
                        Cameras.add(prefs, new Cameras.Cam(name, f.ip, prefs.camCode()));
                        found.append(name).append(" (").append(f.ip).append(")\n");
                    }
                } catch (Exception e) {
                    found.append("the search failed");
                }
                runOnUiThread(new Runnable() {
                    public void run() {
                        Toast.makeText(MainActivity.this,
                                found.length() == 0 ? "No camera answered" : found.toString().trim(),
                                Toast.LENGTH_LONG).show();
                        showCameras();
                        refresh();
                    }
                });
            }
        }).start();
    }

    /** The app holds itself up while the feature is on, so a locked screen does not silence it. */
    private void keepAwake(boolean on) {
        try {
            if (on) startForegroundService(new android.content.Intent(this, EzService.class));
            else stopService(new android.content.Intent(this, EzService.class));
        } catch (Throwable t) {
            // The listener is bound by the system either way; this is only an extra.
        }
    }

    /* A 1920x1080 test picture: colour bars, a grid and the time, so a small card and a blurred card both
       show themselves. Compressed as JPEG under 1.2 MB, exactly like a real frame from the camera. */
    private String testCardJpeg() {
        int w = 1920, h = 1080;
        android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888);
        android.graphics.Canvas c = new android.graphics.Canvas(b);
        int[] bars = {0xFF111111, 0xFFE53935, 0xFF43A047, 0xFF1E88E5, 0xFFFDD835, 0xFF8E24AA, 0xFF00ACC1, 0xFFFFFFFF};
        android.graphics.Paint p = new android.graphics.Paint();
        int bw = w / bars.length;
        for (int i = 0; i < bars.length; i++) { p.setColor(bars[i]); c.drawRect(i * bw, 0, (i + 1) * bw, h * 2 / 3, p); }
        p.setColor(0xFF000000); c.drawRect(0, h * 2 / 3, w, h, p);
        p.setColor(0x66FFFFFF); p.setStrokeWidth(2);
        for (int x = 0; x < w; x += 120) c.drawLine(x, 0, x, h, p);
        for (int y = 0; y < h; y += 120) c.drawLine(0, y, w, y, p);
        p.setColor(0xFFFFFFFF); p.setTextSize(96); p.setAntiAlias(true);
        c.drawText("Salah Launcher · test card", 80, h * 2 / 3 + 140, p);
        p.setTextSize(64);
        c.drawText(new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(new java.util.Date()), 80, h - 80, p);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        int q = 92;
        while (q >= 40) {
            out.reset();
            b.compress(android.graphics.Bitmap.CompressFormat.JPEG, q, out);
            if (out.size() <= 1200000) break;
            q -= 6;
        }
        return android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
    }

    private void refresh() {
        if (phoneLine != null) phoneLine.setText(phoneLine());
        if (status == null) return;
        String flat = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        boolean granted = Filter.listenerGranted(flat, getPackageName());
        status.setText((prefs.enabled() ? "Feature: on\n" : "Feature: off\n") +
                (prefs.token().isEmpty() ? "Not paired\n" : "Paired with " + prefs.ip() + ":" + prefs.port() + "\n") +

                (granted ? "Notification access: granted" : "Notification access: NOT granted") +
                (pairNote.isEmpty() ? "" : "\nPairing: " + pairNote) +
                (prefs.last().isEmpty() ? "" : "\nLast: " + prefs.last()));
    }
}
