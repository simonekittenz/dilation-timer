package com.simonekittenz.dilationtimer;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The alerts that ring like an alarm (a timer ended, still waiting, all done), scheduled with the phone's alarm
 * clock and posted by `AlertReceiver` as notifications of the category "alarm".
 *
 * Why not the notifications plugin: from Android 16 a notification may only use the alarm sound (which plays
 * on the alarm volume, so the vibrate switch does not silence it) when its category is "alarm", and that plugin
 * cannot set a category. Without it the system quietly turns the sound back into a normal notification sound.
 */
@CapacitorPlugin(name = "AlarmAlerts")
public class AlarmAlertsPlugin extends Plugin {

    /** Hands the alerts to the alarm clock. Each one has an `id`, a time `at`, a `title`, a `body` and a `channelId`. */
    @PluginMethod
    public void arm(PluginCall call) {
        JSArray alerts = call.getArray("alerts");
        if (alerts == null) {
            call.reject("alerts are needed");
            return;
        }
        Context context = getContext();
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        try {
            for (int i = 0; i < alerts.length(); i++) {
                JSONObject a = alerts.getJSONObject(i);
                int id = a.getInt("id");
                long at = a.getLong("at");
                Intent intent = new Intent(context, AlertReceiver.class)
                    .putExtra("id", id)
                    .putExtra("title", a.optString("title", ""))
                    .putExtra("body", a.optString("body", ""))
                    .putExtra("channelId", a.optString("channelId", ""));
                PendingIntent pending = PendingIntent.getBroadcast(
                    context,
                    id,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                try {
                    alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
                } catch (SecurityException e) {
                    alarms.set(AlarmManager.RTC_WAKEUP, at, pending);
                }
            }
            call.resolve();
        } catch (JSONException e) {
            call.reject("bad alert", e);
        }
    }

    /** Cancels the alerts with these ids (not yet fired), and takes these ids' notifications off the screen. */
    @PluginMethod
    public void disarm(PluginCall call) {
        Context context = getContext();
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        JSArray ids = call.getArray("ids");
        JSArray clear = call.getArray("alsoClear");
        NotificationManagerCompat notifications = NotificationManagerCompat.from(context);
        try {
            for (int i = 0; ids != null && i < ids.length(); i++) {
                int id = ids.getInt(i);
                alarms.cancel(
                    PendingIntent.getBroadcast(
                        context,
                        id,
                        new Intent(context, AlertReceiver.class),
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    )
                );
                notifications.cancel(id);
            }
            for (int i = 0; clear != null && i < clear.length(); i++) notifications.cancel(clear.getInt(i));
            call.resolve(new JSObject());
        } catch (JSONException e) {
            call.reject("bad ids", e);
        }
    }
}
