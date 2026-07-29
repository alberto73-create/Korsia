package com.speedguard.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.Set;

public class DrivingLocationService extends Service implements LocationListener {
    public static final String ACTION_START = "com.speedguard.app.START_DRIVING";
    public static final String ACTION_STOP = "com.speedguard.app.STOP_DRIVING";
    private static final String CHANNEL_ID = "driving_location";
    private static final String ALERT_CHANNEL_ID = "speed_camera_alerts";
    private static final int NOTIFICATION_ID = 4101;
    private LocationManager locationManager;
    private final Set<String> alertedCameras = new HashSet<>();

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(LOCATION_SERVICE);
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopTracking();
            stopSelf();
            return START_NOT_STICKY;
        }
        startForeground(NOTIFICATION_ID, buildNotification());
        startTracking();
        return START_STICKY;
    }

    private void startTracking() {
        boolean fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) {
            stopSelf();
            return;
        }
        String provider = fine ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        locationManager.requestLocationUpdates(provider, 1000L, 1f, this);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent open = PendingIntent.getActivity(this, 0, openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent stopIntent = new Intent(this, DrivingLocationService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stop = PendingIntent.getService(this, 1, stopIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_speed_guard)
                .setContentTitle(getString(R.string.tracking_notification_title))
                .setContentText(getString(R.string.tracking_notification_text))
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .addAction(0, getString(R.string.tracking_notification_stop), stop)
                .build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID,
                    getString(R.string.tracking_channel_name), NotificationManager.IMPORTANCE_LOW);
            channel.setDescription(getString(R.string.tracking_channel_description));
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
            NotificationChannel alertChannel = new NotificationChannel(ALERT_CHANNEL_ID,
                    "Avvisi controlli velocità", NotificationManager.IMPORTANCE_HIGH);
            alertChannel.setDescription("Avvisi di prossimità elaborati durante la guida");
            getSystemService(NotificationManager.class).createNotificationChannel(alertChannel);
        }
    }

    private void stopTracking() {
        if (locationManager != null) locationManager.removeUpdates(this);
        stopForeground(true);
    }

    @Override public void onDestroy() { stopTracking(); super.onDestroy(); }
    @Override
    public void onLocationChanged(@NonNull Location location) {
        SharedPreferences prefs = getSharedPreferences(BackgroundLocationPlugin.PREFS, MODE_PRIVATE);
        int threshold = prefs.getInt(BackgroundLocationPlugin.ALERT_DISTANCE, 250);
        try {
            JSONArray cameras = new JSONArray(prefs.getString(BackgroundLocationPlugin.CAMERAS, "[]"));
            for (int i = 0; i < cameras.length(); i++) {
                JSONObject camera = cameras.getJSONObject(i);
                String id = camera.optString("id", String.valueOf(i));
                float[] result = new float[1];
                Location.distanceBetween(location.getLatitude(), location.getLongitude(),
                        camera.getDouble("latitude"), camera.getDouble("longitude"), result);
                if (result[0] <= threshold && alertedCameras.add(id)) {
                    notifyCamera(camera, Math.round(result[0]));
                } else if (result[0] > threshold * 2f) {
                    alertedCameras.remove(id);
                }
            }
        } catch (Exception ignored) {
            // Invalid persisted packages are rejected in the web layer; keep tracking if storage is corrupt.
        }
    }

    private void notifyCamera(JSONObject camera, int distance) {
        String road = camera.optString("roadName", getString(R.string.tracking_notification_title));
        int limit = camera.optInt("speedLimit", 0);
        String text = "Controllo tra " + distance + " m" + (limit > 0 ? " · limite " + limit : "");
        Notification alert = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_speed_guard)
                .setContentTitle(road)
                .setContentText(text)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
                .setAutoCancel(true)
                .build();
        getSystemService(NotificationManager.class).notify(5000 + Math.abs(camera.optString("id").hashCode() % 1000), alert);
    }
    @Nullable @Override public IBinder onBind(Intent intent) { return null; }
}
