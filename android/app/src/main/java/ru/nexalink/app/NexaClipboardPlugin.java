package ru.nexalink.app;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NexaClipboard")
public class NexaClipboardPlugin extends Plugin {
    private ClipboardManager clipboard;
    private boolean watching;
    private final ClipboardManager.OnPrimaryClipChangedListener listener = this::changed;
    @Override public void load() { clipboard = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE); }
    private void changed() {
        // Android разрешает читать буфер только приложению на экране.
        if (!watching || !MainActivity.inForeground || clipboard == null) return;
        try {
            ClipDescription description = clipboard.getPrimaryClipDescription();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && description != null && description.getExtras() != null
                && description.getExtras().getBoolean("android.content.extra.IS_SENSITIVE", false)) return;
            ClipData clip = clipboard.getPrimaryClip();
            if (clip == null || clip.getItemCount() == 0) return;
            CharSequence text = clip.getItemAt(0).getText();
            if (text == null) return;
            JSObject event = new JSObject();
            if (text.length() > 10000) event.put("long", true); else event.put("text", text.toString());
            notifyListeners("changed", event);
        } catch (Exception ignored) { }
    }
    @PluginMethod public void watch(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        if (clipboard != null && watching != on) {
            if (on) clipboard.addPrimaryClipChangedListener(listener); else clipboard.removePrimaryClipChangedListener(listener);
        }
        watching = on; call.resolve();
    }
    @Override protected void handleOnDestroy() {
        if (clipboard != null) clipboard.removePrimaryClipChangedListener(listener);
        watching = false;
    }
}
