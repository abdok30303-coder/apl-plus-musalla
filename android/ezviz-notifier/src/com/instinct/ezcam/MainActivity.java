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

/** One screen: the TV's address, the code from the TV, and a switch. Nothing else. */
public class MainActivity extends Activity {
    private static final String CHANNEL = "status";
    private static final int NOTE_ID = 1;
    private static final int ASK_NOTIFICATIONS = 1;

    private Prefs prefs;
    private TextView status;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = new Prefs(this);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(48, 64, 48, 48);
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

        final EditText ip = field("TV address, e.g. 192.168.1.20", prefs.ip(), InputType.TYPE_CLASS_TEXT);
        root.addView(ip);
        final EditText port = field("Port (8931)", String.valueOf(prefs.port()), InputType.TYPE_CLASS_NUMBER);
        root.addView(port);
        final EditText pkg = field("App package (com.ezviz)", prefs.pkg(), InputType.TYPE_CLASS_TEXT);
        root.addView(pkg);
        final EditText code = field("6-digit code shown on the TV", "", InputType.TYPE_CLASS_NUMBER);
        root.addView(code);

        root.addView(button("Save the address", new View.OnClickListener() {
            public void onClick(View v) {
                prefs.setIp(ip.getText().toString());
                try { prefs.setPort(Integer.parseInt(port.getText().toString().trim())); } catch (Exception e) { prefs.setPort(8931); }
                prefs.setPkg(pkg.getText().toString());
                Toast.makeText(MainActivity.this, "Saved", Toast.LENGTH_SHORT).show();
                refresh();
            }
        }));

        root.addView(button("Pair with the code", new View.OnClickListener() {
            public void onClick(View v) {
                final String typed = code.getText().toString().trim();
                new Thread(new Runnable() {
                    public void run() {
                        try {
                            new TvClient(prefs).pair(typed, Build.MODEL);
                            ui("Paired");
                        } catch (Exception e) {
                            ui("Pairing failed: " + e.getMessage());
                        }
                    }
                }).start();
            }
        }));

        root.addView(button("Send a test card", new View.OnClickListener() {
            public void onClick(View v) {
                new Thread(new Runnable() {
                    public void run() {
                        try {
                            new TvClient(prefs).notify("Camera alert", "Test from the phone", "");
                            ui("Sent");
                        } catch (Exception e) {
                            ui("Not sent: " + e.getMessage());
                        }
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

        root.addView(button("Turn off", new View.OnClickListener() {
            public void onClick(View v) {
                prefs.setEnabled(false);
                hideStatus();
                Toast.makeText(MainActivity.this, "Off", Toast.LENGTH_SHORT).show();
                refresh();
            }
        }));

        setContentView(root);
        refresh();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (prefs != null) { refresh(); if (prefs.enabled()) showStatus(); else hideStatus(); }
    }

    @Override
    public void onRequestPermissionsResult(int what, String[] perms, int[] granted) {
        if (prefs.enabled()) showStatus();
        refresh();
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

    private void refresh() {
        if (status == null) return;
        String flat = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        boolean granted = Filter.listenerGranted(flat, getPackageName());
        status.setText((prefs.enabled() ? "Feature: on\n" : "Feature: off\n") +
                (prefs.token().isEmpty() ? "Not paired\n" : "Paired with " + prefs.ip() + ":" + prefs.port() + "\n") +
                "Listening to: " + prefs.pkg() + "\n" +
                (granted ? "Notification access: granted" : "Notification access: NOT granted"));
    }
}
