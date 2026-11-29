package ru.nexalink.app;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.security.MessageDigest;
import java.util.Locale;

final class ApkDownload {
    interface Progress { void report(long loaded, long total); }

    static final class Failure extends IOException {
        final String code;
        Failure(String code, String message) { super(message); this.code = code; }
    }

    static File partial(File dir, String sha) {
        String key = sha.matches("(?i)[0-9a-f]{64}") ? sha.toLowerCase(Locale.ROOT) : "unknown";
        return new File(dir, key + ".part");
    }

    static boolean resumable(String sha, long size) {
        return size > 0 && sha.matches("(?i)[0-9a-f]{64}");
    }

    private static Failure interrupted() {
        return new Failure("interrupted", "Загрузка прервалась");
    }

    // Дописываем только ответ на запрошенный диапазон. Обычный ответ заменяет файл.
    static void receive(HttpURLConnection c, File part, long offset, long size, Progress progress)
        throws IOException, InterruptedException {
        c.setRequestProperty("Accept-Encoding", "identity");
        if (offset > 0) c.setRequestProperty("Range", "bytes=" + offset + "-");
        int status;
        try { status = c.getResponseCode(); } catch (IOException e) { throw interrupted(); }
        long length = c.getContentLengthLong();
        boolean append = status == 206 && offset > 0;
        if (append) {
            String range = "bytes " + offset + "-" + (size - 1) + "/" + size;
            if (!range.equals(c.getHeaderField("Content-Range")) || (length >= 0 && length != size - offset))
                throw new Failure("range", "Сервер вернул другой диапазон файла");
        } else if (status == 416 && offset > 0) {
            throw new Failure("range", "Файл обновления на сервере изменился");
        } else if (status != 200) {
            throw new Failure("http", "Сервер ответил " + status);
        } else if (size > 0 && length >= 0 && length != size) {
            throw new Failure("size", "Размер обновления изменился — проверьте версию");
        }
        long loaded = append ? offset : 0;
        long total = size > 0 ? size : length;
        InputStream stream;
        try { stream = c.getInputStream(); } catch (IOException e) { throw interrupted(); }
        try (InputStream in = stream; FileOutputStream out = new FileOutputStream(part, append)) {
            progress.report(loaded, total);
            byte[] buf = new byte[64 * 1024];
            long last = loaded;
            while (true) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                int n;
                try { n = in.read(buf); } catch (IOException e) { throw interrupted(); }
                if (n < 0) break;
                if (total > 0 && n > total - loaded) throw new Failure("size", "Размер файла не совпал");
                out.write(buf, 0, n);
                loaded += n;
                if (loaded - last >= 128 * 1024 || loaded == total) {
                    progress.report(loaded, total);
                    last = loaded;
                }
            }
        }
        if (total > 0 && loaded < total) throw interrupted();
    }

    static String checksum(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) != -1) digest.update(buf, 0, n);
        }
        StringBuilder hex = new StringBuilder(64);
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }
}
