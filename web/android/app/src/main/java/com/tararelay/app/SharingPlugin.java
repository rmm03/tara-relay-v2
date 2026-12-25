package com.tararelay.app;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Lets the page start, stop and hear from SharingService. Its web side is android-sharing.ts. */
@CapacitorPlugin(
    name = "Sharing",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class SharingPlugin extends Plugin {

    private final BroadcastReceiver reports = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            tell(intent.getStringExtra("sessionId"), intent.getStringExtra("state"));
        }
    };

    @Override
    public void load() {
        ContextCompat.registerReceiver(getContext(), reports, new IntentFilter(SharingService.ACTION_REPORT), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        getContext().unregisterReceiver(reports);
    }

    @PluginMethod
    public void start(PluginCall call) {
        // Without the second one Android 13 and later hide the notice that sharing is on.
        boolean askToNotify = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("notifications") == PermissionState.PROMPT;
        if (getPermissionState("location") == PermissionState.GRANTED && !askToNotify) begin(call);
        else requestPermissionForAliases(askToNotify ? new String[] { "location", "notifications" } : new String[] { "location" }, call, "permissionsAnswered");
    }

    @PermissionCallback
    private void permissionsAnswered(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            begin(call);
            return;
        }
        tell(call.getString("sessionId"), "denied");
        call.resolve();
    }

    private void begin(PluginCall call) {
        int hours = call.getInt("hours", 12);
        Intent intent = new Intent(getContext(), SharingService.class).putExtra("endsAt", System.currentTimeMillis() + hours * 3_600_000L);
        for (String name : new String[] { "url", "key", "token", "sessionId" }) intent.putExtra(name, call.getString(name));
        try {
            // The app is on screen, so an ordinary start is allowed, and stopping straight away is safe.
            getContext().startService(intent);
            call.resolve();
        } catch (RuntimeException refused) {
            call.reject("Sharing could not start.");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), SharingService.class));
        call.resolve();
    }

    @PluginMethod
    public void ask(PluginCall call) {
        getContext().sendBroadcast(new Intent(SharingService.ACTION_ASK).setPackage(getContext().getPackageName()));
        call.resolve();
    }

    private void tell(String sessionId, String state) {
        notifyListeners("report", new JSObject().put("sessionId", sessionId).put("state", state));
    }
}
