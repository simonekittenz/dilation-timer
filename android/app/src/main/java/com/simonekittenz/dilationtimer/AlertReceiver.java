package com.simonekittenz.dilationtimer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * Posts an alert at the moment the phone's alarm clock wakes it (see `AlarmAlertsPlugin`). The sound is the one
 * of its channel, which is an alarm sound (`AlarmChannels.java`), and the category "alarm" is what lets Android
 * 16 keep it that way.
 */
public class AlertReceiver extends BroadcastReceiver {

    private static final int PINK = 0xFFFF4F9A;

    @Override
    public void onReceive(Context context, Intent intent) {
        String channelId = intent.getStringExtra("channelId");
        if (channelId == null || channelId.isEmpty()) return;
        if (!SessionNoticePlugin.canPost(context)) return;
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_stat_bunny)
            .setColor(PINK)
            .setContentTitle(title == null ? "" : title)
            .setContentText(body == null ? "" : body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body == null ? "" : body))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(SessionNoticePlugin.openAppIntent(context));
        NotificationManagerCompat.from(context).notify(intent.getIntExtra("id", 0), builder.build());
    }
}
