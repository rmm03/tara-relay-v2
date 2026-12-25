package com.tararelay.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Sends this phone's position to the trip until sharing stops.
 *
 * Runs in its own process with no web page and no Google Play library in it, because Android closes the page's
 * process when Play services restarts. It knows only a token that can publish for one sharing session.
 * The rules match location-publisher.ts: never two requests at once, and readings are dropped, not queued.
 */
public class SharingService extends Service implements LocationListener {

    static final String ACTION_REPORT = "com.tararelay.app.SHARING_REPORT";
    static final String ACTION_ASK = "com.tararelay.app.SHARING_ASK";

    private static final String CHANNEL = "sharing";
    private static final int NOTIFICATION_ID = 1;
    private static final int TIMEOUT_MS = 12_000;
    // DEFAULT_TRACKING_POLICY in tracking.ts.
    private static final long MOVING_INTERVAL_MS = 5_000;
    private static final long STATIONARY_INTERVAL_MS = 15_000;
    private static final float MOVING_SPEED_MPS = 1;
    /** While satellites give readings this recent, coarser network readings are ignored. */
    private static final long GPS_PREFERRED_MS = 10_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final BroadcastReceiver questions = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            report(state);
        }
    };

    private LocationManager locations;
    private PowerManager.WakeLock wakeLock;
    private String endpoint;
    private String key;
    private String token;
    private String sessionId;
    private long endsAt;
    private String state = "waiting";
    private long seq = 0;
    private long lastSentAt = Long.MIN_VALUE / 2;
    private long lastGpsAt = Long.MIN_VALUE / 2;
    private boolean sending = false;
    private boolean destroyed = false;

    @Override
    public void onCreate() {
        super.onCreate();
        locations = (LocationManager) getSystemService(LOCATION_SERVICE);
        wakeLock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tararelay:sharing");
        wakeLock.setReferenceCounted(false);
        ContextCompat.registerReceiver(this, questions, new IntentFilter(ACTION_ASK), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        endpoint = intent.getStringExtra("url") + "/rest/v1/rpc/publish_with_token";
        key = intent.getStringExtra("key");
        token = intent.getStringExtra("token");
        sessionId = intent.getStringExtra("sessionId");
        endsAt = intent.getLongExtra("endsAt", 0);
        // Time-based, so numbers keep rising if Android restarts this service within one session.
        seq = System.currentTimeMillis();
        lastSentAt = Long.MIN_VALUE / 2;
        try {
            showNotification();
            watch();
        } catch (RuntimeException refused) {
            // Location was turned off for the app, or Android will not let it start from the background.
            report("unavailable");
            stopSelf();
            return START_NOT_STICKY;
        }
        report("waiting");
        return START_REDELIVER_INTENT;
    }

    private void showNotification() {
        NotificationChannel channel = new NotificationChannel(CHANNEL, getString(R.string.sharing_channel), NotificationManager.IMPORTANCE_LOW);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification notification = new Notification.Builder(this, CHANNEL)
            .setContentTitle(getString(R.string.sharing_title))
            .setContentText(getString(R.string.sharing_text))
            .setSmallIcon(R.drawable.ic_tracking)
            .setColor(0xFF315AF3)
            .setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        else startForeground(NOTIFICATION_ID, notification);
    }

    private void watch() {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) throw new SecurityException("Location is off for this app");
        locations.removeUpdates(this);
        boolean any = false;
        for (String provider : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
            if (!locations.getAllProviders().contains(provider)) continue;
            locations.requestLocationUpdates(provider, 1_000, 0, this, Looper.getMainLooper());
            any = true;
        }
        if (!any) throw new IllegalStateException("No location hardware");
    }

    @Override
    public void onLocationChanged(Location reading) {
        if (System.currentTimeMillis() >= endsAt) {
            finish();
            return;
        }
        if (!reading.hasAccuracy()) return;
        long now = SystemClock.elapsedRealtime();
        if (LocationManager.GPS_PROVIDER.equals(reading.getProvider())) lastGpsAt = now;
        else if (now - lastGpsAt < GPS_PREFERRED_MS) return;
        boolean moving = reading.hasSpeed() && reading.getSpeed() >= MOVING_SPEED_MPS;
        if (sending || now - lastSentAt < (moving ? MOVING_INTERVAL_MS : STATIONARY_INTERVAL_MS)) return;
        sending = true;
        lastSentAt = now;
        long number = ++seq;
        String session = sessionId;
        String permission = token;
        wakeLock.acquire(2L * TIMEOUT_MS + 1_000);
        network.execute(() -> {
            String result = send(reading, number, permission);
            main.post(() -> {
                sending = false;
                if (wakeLock.isHeld()) wakeLock.release();
                // Sharing may have stopped, or begun again, while this was on its way.
                if (destroyed || !session.equals(sessionId)) return;
                if ("ended".equals(result)) finish();
                else report(result);
            });
        });
    }

    /** Never logs: requests carry a position and the token. */
    private String send(Location reading, long number, String permission) {
        HttpURLConnection connection = null;
        try {
            long ageMs = Math.max(0, (SystemClock.elapsedRealtimeNanos() - reading.getElapsedRealtimeNanos()) / 1_000_000);
            byte[] body = new JSONObject()
                .put("p_token", permission)
                .put("p_seq", number)
                .put("p_lat", reading.getLatitude())
                .put("p_lng", reading.getLongitude())
                .put("p_accuracy_m", reading.getAccuracy())
                .put("p_speed_mps", reading.hasSpeed() ? reading.getSpeed() : JSONObject.NULL)
                .put("p_heading_deg", reading.hasBearing() ? reading.getBearing() : JSONObject.NULL)
                .put("p_age_ms", ageMs)
                .toString()
                .getBytes(StandardCharsets.UTF_8);
            connection = (HttpURLConnection) new URL(endpoint).openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(body.length);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("apikey", key);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body);
            }
            if (connection.getResponseCode() < 300) return "publishing";
            String error = read(connection.getErrorStream());
            return error.contains("SHARING_ENDED") || error.contains("NOT_FOUND") ? "ended" : "network";
        } catch (IOException | JSONException failed) {
            return "network";
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        try (InputStream source = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[1024];
            for (int n = source.read(buffer); n > 0 && out.size() < 8_192; n = source.read(buffer)) out.write(buffer, 0, n);
            return out.toString("UTF-8");
        }
    }

    private void finish() {
        report("ended");
        stopSelf();
    }

    private void report(String next) {
        state = next;
        sendBroadcast(new Intent(ACTION_REPORT).setPackage(getPackageName()).putExtra("sessionId", sessionId).putExtra("state", next));
    }

    /** Swiping the app away stops sharing, as the consent screen says. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        locations.removeUpdates(this);
        unregisterReceiver(questions);
        network.shutdownNow();
        main.removeCallbacksAndMessages(null);
        if (wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {
        if (LocationManager.GPS_PROVIDER.equals(provider)) report("unavailable");
    }

    /** Older Android versions still call this. */
    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
