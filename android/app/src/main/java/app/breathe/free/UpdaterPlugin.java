package app.breathe.free;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * In-app updates without an app store.
 *
 * 1. Web updates (most releases): download a zip of the app's web files, verify its SHA-256,
 *    unpack it, and point Capacitor at it from the next launch. If the new files fail to start
 *    twice in a row, the previous files are restored automatically.
 * 2. Native updates: download the new APK inside the app and hand it to Android's installer.
 *
 * Capacitor itself discards downloaded web files whenever a new APK is installed, so the
 * files built into a freshly installed APK always win.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final String PREFS = "BreatheUpdater";
    private static final String CAP_PREFS = com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME;
    private static final String CAP_PATH = com.getcapacitor.plugin.WebView.CAP_SERVER_PATH;

    @Override
    public void load() {
        // Runs before Capacitor reads the saved web path, so a rollback takes effect on this launch.
        SharedPreferences p = prefs();
        long binary = versionCode();
        if (p.getLong("binary", binary) != binary) {
            // A new APK was installed: its built-in files are the newest. Drop old downloads.
            p.edit().clear().putLong("binary", binary).apply();
            deleteDir(bundlesDir());
            return;
        }
        String pending = p.getString("pending", null);
        if (pending != null && !p.getBoolean("confirmed", true)) {
            int attempts = p.getInt("attempts", 0) + 1;
            if (attempts >= 2) {
                capPrefs().edit().putString(CAP_PATH, p.getString("prev", "")).apply();
                p.edit().putString("bad", pending).remove("pending").remove("pendingPath")
                    .putBoolean("confirmed", true).putInt("attempts", 0).apply();
            } else {
                p.edit().putInt("attempts", attempts).apply();
            }
        }
    }

    @PluginMethod
    public void info(PluginCall call) {
        SharedPreferences p = prefs();
        JSObject r = new JSObject();
        r.put("versionCode", versionCode());
        r.put("versionName", versionName());
        r.put("pending", p.getString("pending", null));
        r.put("bad", p.getString("bad", null));
        r.put("canInstall", Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(r);
    }

    /** Called by the web app once it has started successfully. */
    @PluginMethod
    public void ready(PluginCall call) {
        String version = call.getString("version", "");
        SharedPreferences p = prefs();
        if (version.equals(p.getString("pending", null))) {
            p.edit().putString("current", version).remove("pending").putBoolean("confirmed", true).putInt("attempts", 0).apply();
        }
        call.resolve();
    }

    @PluginMethod
    public void fetchText(PluginCall call) {
        String url = call.getString("url");
        new Thread(() -> {
            try {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                download(url, out, null);
                JSObject r = new JSObject();
                r.put("text", out.toString("UTF-8"));
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void applyBundle(PluginCall call) {
        String url = call.getString("url");
        String version = call.getString("version");
        String sha = call.getString("sha256");
        if (url == null || version == null || !version.matches("[0-9A-Za-z._-]+")) {
            call.reject("bad arguments");
            return;
        }
        new Thread(() -> {
            File zip = new File(getContext().getCacheDir(), "bundle.zip");
            try {
                try (OutputStream o = new FileOutputStream(zip)) { download(url, o, null); }
                if (sha != null && !sha.equalsIgnoreCase(sha256(zip))) throw new IOException("checksum mismatch");

                File dest = new File(bundlesDir(), version);
                deleteDir(dest);
                unzip(zip, dest);
                File root = new File(dest, "index.html").exists() ? dest : singleSubdir(dest);
                if (root == null || !new File(root, "index.html").exists()) throw new IOException("index.html missing");

                String prev = capPrefs().getString(CAP_PATH, "");
                capPrefs().edit().putString(CAP_PATH, root.getAbsolutePath()).apply();
                prefs().edit().putString("pending", version).putString("pendingPath", root.getAbsolutePath())
                    .putString("prev", prev == null ? "" : prev).putBoolean("confirmed", false)
                    .putInt("attempts", 0).putLong("binary", versionCode()).apply();

                // Keep only the new bundle and the one it replaces.
                File[] dirs = bundlesDir().listFiles();
                if (dirs != null) for (File d : dirs) {
                    if (!d.equals(dest) && (prev == null || !prev.startsWith(d.getAbsolutePath()))) deleteDir(d);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            } finally {
                zip.delete();
            }
        }).start();
    }

    /** Switch to the downloaded files right now instead of on the next launch. */
    @PluginMethod
    public void reloadNow(PluginCall call) {
        String path = prefs().getString("pendingPath", null);
        if (path == null || !new File(path, "index.html").exists()) {
            call.reject("nothing to apply");
            return;
        }
        getActivity().runOnUiThread(() -> getBridge().setServerBasePath(path));
        call.resolve();
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String url = call.getString("url");
        String sha = call.getString("sha256");
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            // Android asks once whether this app may install updates.
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            JSObject r = new JSObject();
            r.put("status", "permission");
            call.resolve(r);
            return;
        }
        new Thread(() -> {
            File apk = new File(ctx.getCacheDir(), "update.apk");
            try {
                try (OutputStream o = new FileOutputStream(apk)) { download(url, o, "progress"); }
                if (sha != null && !sha.equalsIgnoreCase(sha256(apk))) throw new IOException("checksum mismatch");
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
                JSObject r = new JSObject();
                r.put("status", "installing");
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        }).start();
    }

    /* ───────── helpers ───────── */

    private void download(String url, OutputStream out, String progressEvent) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "Breathe-App");
        c.setUseCaches(false);
        try {
            int code = c.getResponseCode();
            if (code != 200) throw new IOException("HTTP " + code);
            long total = c.getContentLengthLong(), done = 0;
            int lastPct = -1;
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    done += n;
                    if (progressEvent != null && total > 0) {
                        int pct = (int) (done * 100 / total);
                        if (pct != lastPct) {
                            lastPct = pct;
                            JSObject ev = new JSObject();
                            ev.put("pct", pct);
                            notifyListeners(progressEvent, ev);
                        }
                    }
                }
            }
        } finally {
            c.disconnect();
        }
    }

    private static void unzip(File zip, File dest) throws IOException {
        String base = dest.getCanonicalPath() + File.separator;
        try (ZipInputStream zis = new ZipInputStream(new FileInputStream(zip))) {
            ZipEntry e;
            byte[] buf = new byte[64 * 1024];
            while ((e = zis.getNextEntry()) != null) {
                File f = new File(dest, e.getName());
                if (!f.getCanonicalPath().startsWith(base)) throw new IOException("unsafe zip entry");
                if (e.isDirectory()) {
                    f.mkdirs();
                    continue;
                }
                File parent = f.getParentFile();
                if (parent != null) parent.mkdirs();
                try (OutputStream o = new FileOutputStream(f)) {
                    int n;
                    while ((n = zis.read(buf)) > 0) o.write(buf, 0, n);
                }
            }
        }
    }

    private static File singleSubdir(File dir) {
        File[] kids = dir.listFiles();
        return kids != null && kids.length == 1 && kids[0].isDirectory() ? kids[0] : null;
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void deleteDir(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteDir(k);
        f.delete();
    }

    private File bundlesDir() {
        File d = new File(getContext().getFilesDir(), "bundles");
        d.mkdirs();
        return d;
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private SharedPreferences capPrefs() {
        return getContext().getSharedPreferences(CAP_PREFS, Context.MODE_PRIVATE);
    }

    private long versionCode() {
        try {
            return PackageInfoCompat.getLongVersionCode(getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0));
        } catch (Exception e) {
            return 0;
        }
    }

    private String versionName() {
        try {
            return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }
}
