package com.simonekittenz.dilationtimer;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

/**
 * The alert channels whose sound is an alarm. A notification sound normally follows the ringer switch, so on
 * vibrate it only buzzes. A sound with the alarm usage plays on the alarm volume instead, like a clock's.
 * The notifications plugin cannot choose that, so the channels are made here, before the web page starts.
 * (A channel's sound cannot be changed once it exists: change the ids, with the ones in notifications.ts,
 * if it ever has to be.)
 */
final class AlarmChannels {

    private AlarmChannels() {}

    static void create(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        make(context, manager, "dt-switch-alarm-v1", "Time to switch (rings like an alarm)", "When a dilator timer ends, on the alarm volume", "bg_ping");
        make(context, manager, "dt-nudge-alarm-v1", "Still waiting reminders (rings like an alarm)", "Gentle reminders to switch, on the alarm volume", "bg_nudge");
        make(context, manager, "dt-done-alarm-v1", "Session finished (rings like an alarm)", "When the last dilator is done, on the alarm volume", "bg_done");
    }

    private static void make(Context context, NotificationManager manager, String id, String name, String description, String sound) {
        if (manager.getNotificationChannel(id) != null) return;
        NotificationChannel channel = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(description);
        Uri uri = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + context.getPackageName() + "/raw/" + sound);
        AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        channel.setSound(uri, attributes);
        channel.enableVibration(true);
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }
}
