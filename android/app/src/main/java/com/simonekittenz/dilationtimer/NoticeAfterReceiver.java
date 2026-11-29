package com.simonekittenz.dilationtimer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;

/**
 * When a countdown on the lock screen notice runs out, the app is asleep and cannot update it. The phone's alarm
 * clock wakes this up instead, and it swaps in the words for after the countdown ("Time to switch ♡", with the
 * clock now counting up), the way the iPhone's Live Activity does.
 */
public class NoticeAfterReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent.getStringExtra("title");
        if (title == null || title.isEmpty()) return;
        if (!SessionNoticePlugin.canPost(context)) return;
        SessionNoticePlugin.ensureChannel(context);
        String mood = intent.getStringExtra("mood");
        if (mood == null) mood = "happy";
        long at = intent.getLongExtra("at", 0);
        // "all done" has nothing to count: the others count how long it has been since the timer ended
        String clock = "done".equals(mood) ? "none" : "up";
        String chip = "alert".equals(mood) ? "Swap!" : "done".equals(mood) ? "Done" : null;
        NotificationManagerCompat.from(context).notify(
            SessionNoticePlugin.NOTICE_ID,
            SessionNoticePlugin.build(
                context,
                title,
                intent.getStringExtra("text") == null ? "" : intent.getStringExtra("text"),
                clock,
                at,
                intent.getStringExtra("mascot") == null ? "bunny" : intent.getStringExtra("mascot"),
                mood,
                chip,
                SessionNoticePlugin.LINGER_MS
            )
        );
    }
}
