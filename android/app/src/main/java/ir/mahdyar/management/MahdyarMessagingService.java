package ir.mahdyar.management;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class MahdyarMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL_ID = "mahdyar_alerts";
    @Override public void onNewToken(String token) {
        getSharedPreferences("mahdyar_fcm", MODE_PRIVATE).edit().putString("fcm_token", token).apply();
        MainActivity.onFcmTokenUpdated(token);
    }
    @Override public void onMessageReceived(RemoteMessage message) {
        String title = message.getNotification() == null ? null : message.getNotification().getTitle();
        String body = message.getNotification() == null ? null : message.getNotification().getBody();
        if (title == null || title.trim().isEmpty()) title = message.getData().get("title");
        if (body == null || body.trim().isEmpty()) body = message.getData().get("body");
        if ((title == null || title.trim().isEmpty()) && (body == null || body.trim().isEmpty())) return;
        showNotification(title == null ? "اعلان مهدیار" : title, body == null ? "" : body);
    }
    private void showNotification(String title, String body) {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "اعلان‌های مهدیار", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("اعلان‌ها و یادآوری‌های سامانه مدیریت مهدیار");
            manager.createNotificationChannel(channel);
        }
        Intent openApp = new Intent(this, MainActivity.class);
        openApp.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getActivity(this, 1001, openApp, flags);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        builder.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(pending).setAutoCancel(true);
        if (Build.VERSION.SDK_INT < 26) builder.setPriority(Notification.PRIORITY_HIGH);
        manager.notify((int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
    }
}