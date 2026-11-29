package ru.nexalink.app;

import static org.junit.Assert.*;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.util.Arrays;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class ApkDownloadTest {
    @Rule public TemporaryFolder folder = new TemporaryFolder();
    private final byte[] apk = {1, 2, 3, 4, 5};

    private HttpURLConnection response(int status, String contentRange, byte[] body, long length) throws Exception {
        return new HttpURLConnection(new URL("https://example.invalid/nexa.apk")) {
            public void connect() {}
            public void disconnect() {}
            public boolean usingProxy() { return false; }
            public int getResponseCode() { return status; }
            public String getHeaderField(String name) { return "Content-Range".equals(name) ? contentRange : null; }
            public long getContentLengthLong() { return length; }
            public InputStream getInputStream() { return new ByteArrayInputStream(body); }
        };
    }

    @Test public void resumesTruncatedResponse() throws Exception {
        File part = folder.newFile();
        HttpURLConnection cut = response(200, null, Arrays.copyOf(apk, 2), apk.length);
        try {
            ApkDownload.receive(cut, part, 0, apk.length, (loaded, total) -> {});
            fail("Expected interruption");
        } catch (ApkDownload.Failure e) { assertEquals("interrupted", e.code); }
        assertEquals(2, part.length());
        HttpURLConnection rest = response(206, "bytes 2-4/5", Arrays.copyOfRange(apk, 2, 5), 3);
        ApkDownload.receive(rest, part, part.length(), apk.length, (loaded, total) -> {});
        assertEquals("bytes=2-", rest.getRequestProperty("Range"));
        assertArrayEquals(apk, Files.readAllBytes(part.toPath()));
    }

    @Test public void rejectsWrongRangeAndCanReplaceWithFullResponse() throws Exception {
        File part = folder.newFile();
        Files.write(part.toPath(), Arrays.copyOf(apk, 2));
        try {
            ApkDownload.receive(response(206, "bytes 1-3/5", new byte[]{2, 3, 4}, 3), part, 2, apk.length, (loaded, total) -> {});
            fail("Expected range mismatch");
        } catch (ApkDownload.Failure e) { assertEquals("range", e.code); }
        assertEquals(2, part.length());
        ApkDownload.receive(response(200, null, apk, apk.length), part, 2, apk.length, (loaded, total) -> {});
        assertArrayEquals(apk, Files.readAllBytes(part.toPath()));
    }
}
