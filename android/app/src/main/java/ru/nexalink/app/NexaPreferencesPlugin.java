package ru.nexalink.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Map;

// Копия настроек вне WebView: обновление APK и веб-части её не сбрасывает.
@CapacitorPlugin(name = "NexaPreferences")
public class NexaPreferencesPlugin extends Plugin {
    private SharedPreferences prefs() { return getContext().getSharedPreferences("nexa_user_preferences", Context.MODE_PRIVATE); }
    private boolean allowed(String key) {
        return key != null && (key.matches("nexa-(theme|enter-sends|city|note-prefs|tilt|lite|note-widget-hide|hist-hidden|crash-reports|side-min)")
            || key.matches("nexa-(clip|flow|locate|memory-on|settings-at)@[a-zA-Z0-9-]+"));
    }
    @PluginMethod public void read(PluginCall call) {
        JSObject values = new JSObject();
        for (Map.Entry<String, ?> entry : prefs().getAll().entrySet()) {
            if (allowed(entry.getKey()) && entry.getValue() instanceof String) values.put(entry.getKey(), entry.getValue());
        }
        JSObject result = new JSObject(); result.put("values", values); call.resolve(result);
    }
    @PluginMethod public void write(PluginCall call) {
        String key = call.getString("key"), value = call.getString("value");
        if (!allowed(key) || (value != null && value.length() > 32768)) { call.reject("Недопустимая настройка"); return; }
        SharedPreferences.Editor edit = prefs().edit();
        if (value == null) edit.remove(key); else edit.putString(key, value);
        if (edit.commit()) call.resolve(); else call.reject("Настройка не сохранилась");
    }
}
