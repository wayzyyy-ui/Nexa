package ru.nexalink.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import androidx.core.app.NotificationCompat;

// Результат установки приходит и после замены APK, когда прежний процесс уже закрыт.
public class UpdateInstallReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (!"ru.nexalink.app.UPDATE_RESULT".equals(intent.getAction())) return;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { context.startActivity(confirm); } catch (Exception ignored) { notify(context, confirm, "Подтвердите обновление NEXA"); }
            }
            return;
        }
        if (status != PackageInstaller.STATUS_SUCCESS) return;
        Intent launch = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try { context.startActivity(launch); } catch (Exception ignored) { }
        // Если оболочка запретила автозапуск, остаётся явная кнопка открытия.
        notify(context, launch, "NEXA обновлена — открыть");
    }
    private void notify(Context context, Intent intent, String title) {
        try {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            String channel = "nexa-updates";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) manager.createNotificationChannel(new NotificationChannel(channel, "Обновления", NotificationManager.IMPORTANCE_DEFAULT));
            PendingIntent open = PendingIntent.getActivity(context, 7301, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            manager.notify(7301, new NotificationCompat.Builder(context, channel).setSmallIcon(R.drawable.ic_stat_nexa)
                .setContentTitle(title).setContentIntent(open).setAutoCancel(true).build());
        } catch (Exception ignored) { }
    }
}
