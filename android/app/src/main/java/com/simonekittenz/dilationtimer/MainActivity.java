package com.simonekittenz.dilationtimer;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // our own plugin, registered before the bridge starts
        registerPlugin(AudioDuckingPlugin.class);
        registerPlugin(SessionNoticePlugin.class);
        registerPlugin(AlarmAlertsPlugin.class);
        registerPlugin(DeviceHelpPlugin.class);
        registerPlugin(DeviceMetricsPlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        registerPlugin(SaveCsvPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        AlarmChannels.create(this);
    }
}
