package com.simonekittenz.dilationtimer;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Shared model and software information only, never a device name or identifier. */
@CapacitorPlugin(name = "DeviceMetrics")
public class DeviceMetricsPlugin extends Plugin {
    @PluginMethod
    public void info(PluginCall call) {
        JSObject result = new JSObject();
        result.put("manufacturer", Build.MANUFACTURER);
        result.put("brand", Build.BRAND);
        result.put("model", Build.MODEL);
        result.put("systemVersion", Build.VERSION.RELEASE);
        Context context = getContext();
        try {
            PackageInfo app = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            result.put("version", app.versionName);
            result.put("build", Long.toString(PackageInfoCompat.getLongVersionCode(app)));
        } catch (PackageManager.NameNotFoundException ignored) {
            // The web bundle knows the release version if the package lookup fails.
        }
        call.resolve(result);
    }
}
