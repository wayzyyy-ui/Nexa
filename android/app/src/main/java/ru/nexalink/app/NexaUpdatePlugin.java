package ru.nexalink.app;

import android.content.Intent;
import android.app.PendingIntent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;


import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Обновление приложения изнутри: скачать APK → проверить → открыть системный установщик.
 *
 * download({ url, size?, sha256? }) — качает в кэш приложения (cache/updates/nexa-update.apk)
 *   с событием "progress" { loaded, total }; потом сверяет размер и SHA-256 (если даны).
 *   Только https. cancel() — оборвать загрузку.
 * canInstall() — есть ли у NEXA право ставить приложения (Android 8+: «Установка неизвестных приложений»).
 * openInstallSettings() — открыть этот экран настроек для NEXA.
 * install() — открыть системный установщик (PackageInstaller). Тихой установки нет:
 *   Android всегда показывает своё окно «Установить?».
 * signer() — SHA-256 сертификата, которым подписано установленное приложение:
 *   обновление встанет поверх, только если новый APK подписан тем же ключом.
 * cleanup() — удалить скачанный файл.
 */
@CapacitorPlugin(name = "NexaUpdate")
public class NexaUpdatePlugin extends Plugin {
    private Thread worker;
    private volatile HttpURLConnection current = null;

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "nexa-update.apk");
    }

    private File partialDir() {
        return new File(getContext().getNoBackupFilesDir(), "apk-download");
    }

    private void progress(long loaded, long total) {
        JSObject p = new JSObject();
        p.put("loaded", loaded);
        p.put("total", total);
        notifyListeners("progress", p);
    }

    @PluginMethod
    public void pending(PluginCall call) {
        String sha = call.getString("sha256", "");
        long size = call.getData().optLong("size", 0L);
        JSObject r = new JSObject();
        r.put("loaded", ApkDownload.resumable(sha, size) ? ApkDownload.partial(partialDir(), sha).length() : 0);
        call.resolve(r);
    }

    @PluginMethod
    public synchronized void download(PluginCall call) {
        String url = call.getString("url", "");
        long size = call.getData().optLong("size", 0L);
        String sha = call.getString("sha256", "");
        if (!url.startsWith("https://")) { call.reject("Адрес обновления должен быть https", "bad_url"); return; }
        if (worker != null) { call.reject("Обновление уже скачивается", "busy"); return; }
        worker = new Thread(() -> downloadFile(call, url, size, sha));
        worker.start();
    }

    private void downloadFile(PluginCall call, String url, long size, String sha) {
        File dir = partialDir();
        File part = ApkDownload.partial(dir, sha);
        boolean resume = ApkDownload.resumable(sha, size);
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
            // Другой SHA означает другой APK. Храним только текущую загрузку.
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) if (!f.equals(part)) f.delete();
            long offset = resume && part.length() <= size ? part.length() : 0;
            progress(offset, size);
            if (!resume || offset != size) {
                while (true) {
                    if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    current = c;
                    try {
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(30000);
                        ApkDownload.receive(c, part, offset, size, this::progress);
                        break;
                    } catch (ApkDownload.Failure e) {
                        if (!"range".equals(e.code) || offset == 0) throw e;
                        offset = 0;
                    } finally {
                        current = null;
                        c.disconnect();
                    }
                }
            }
            String got = ApkDownload.checksum(part);
            if (!sha.isEmpty() && !sha.equalsIgnoreCase(got))
                throw new ApkDownload.Failure("sha256", "Файл повреждён — повторите загрузку");
            synchronized (this) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                long loaded = part.length();
                if (!part.renameTo(apkFile())) throw new IOException();
                JSObject r = new JSObject();
                r.put("size", loaded);
                r.put("sha256", got);
                call.resolve(r);
            }
        } catch (Exception e) {
            if (Thread.currentThread().isInterrupted() || e instanceof InterruptedException) {
                part.delete();
                call.reject("Загрузка отменена", "cancel");
            } else if (e instanceof ApkDownload.Failure) {
                ApkDownload.Failure failure = (ApkDownload.Failure) e;
                if (!resume || "sha256".equals(failure.code) || "size".equals(failure.code)) part.delete();
                progress(part.length(), size);
                call.reject(failure.getMessage(), failure.code);
            } else {
                call.reject("Не удалось сохранить обновление — проверьте свободное место", "storage");
            }
        } finally {
            synchronized (this) { worker = null; }
        }
    }

    @PluginMethod
    public synchronized void cancel(PluginCall call) {
        if (worker != null) {
            worker.interrupt();
            HttpURLConnection c = current;
            if (c != null) try { c.disconnect(); } catch (Exception ignored) {}
        } else {
            ApkDownload.partial(partialDir(), call.getString("sha256", "")).delete();
        }
        call.resolve();
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject r = new JSObject();
        r.put("allowed", Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(r);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void install(PluginCall call) {
        File f = apkFile();
        if (!f.exists()) { call.reject("Файл обновления не найден — скачайте заново", "missing"); return; }
        PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
        int sessionId = -1;
        try {
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(getContext().getPackageName());
            params.setSize(f.length());
            sessionId = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(sessionId)) {
                try (FileInputStream input = new FileInputStream(f); OutputStream output = session.openWrite("base.apk", 0, f.length())) {
                    byte[] buffer = new byte[65536]; int size;
                    while ((size = input.read(buffer)) != -1) output.write(buffer, 0, size);
                    session.fsync(output);
                }
                Intent result = new Intent(getContext(), UpdateInstallReceiver.class).setAction("ru.nexalink.app.UPDATE_RESULT");
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
                PendingIntent callback = PendingIntent.getBroadcast(getContext(), sessionId, result, flags);
                session.commit(callback.getIntentSender());
            }
            call.resolve();
        } catch (Exception e) {
            if (sessionId >= 0) try { installer.abandonSession(sessionId); } catch (Exception ignored) { }
            call.reject("Не получилось открыть установщик Android", "install");
        }
    }

    @PluginMethod
    public void signer(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            Signature[] sigs;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                sigs = pi.signingInfo.getApkContentsSigners();
            } else {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                sigs = pi.signatures;
            }
            JSObject r = new JSObject();
            r.put("sha256", sigs != null && sigs.length > 0 ? hex(MessageDigest.getInstance("SHA-256").digest(sigs[0].toByteArray())) : "");
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Не удалось прочитать подпись приложения", "signer");
        }
    }

    /* Уведомление «Вышла NEXA X» при закрытой NEXA (UpdateCheckWorker):
       watch({ url, web, known, on }) — откуда брать version.json, какая веб-часть сейчас стоит,
       какую последнюю версию NEXA уже видела сама (о ней не уведомляем), включены ли уведомления.
       Выключено — фоновая проверка снимается */
    @PluginMethod
    public void watch(PluginCall call) {
        String url = call.getString("url", "");
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false)) && url.startsWith("https://");
        getContext().getSharedPreferences(UpdateCheckWorker.PREFS, android.content.Context.MODE_PRIVATE).edit()
            .putString("url", url)
            .putString("web", call.getString("web", ""))
            .putString("known", call.getString("known", ""))
            .putBoolean("on", on)
            .apply();
        try { UpdateCheckWorker.schedule(getContext(), on); call.resolve(); }
        catch (Exception e) { call.reject("watch_failed"); }
    }

    @PluginMethod
    public void cleanup(PluginCall call) {
        File f = apkFile();
        boolean had = f.exists();
        if (had) f.delete();
        JSObject r = new JSObject();
        r.put("removed", had);
        call.resolve(r);
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }
}
