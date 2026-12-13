package ir.nimahojjati.codeassistant;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;

/** رابط برنامه؛ فایل‌های رابط کاربری داخل خود APK قرار دارند. */
public class MainActivity extends Activity {
    private static final String HOST = "na90739144-art.github.io";
    private static final String ROOT = "/hub-_hub/";
    private WebView web;
    private ValueCallback<Uri[]> picker;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost()) || u.getPath() == null || !u.getPath().startsWith(ROOT)) return null;
                String path = u.getPath().substring(ROOT.length());
                if (path.isEmpty()) path = "index.html";
                String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css"
                        : path.endsWith(".js") ? "application/javascript" : path.endsWith(".png") ? "image/png"
                        : "application/octet-stream";
                try {
                    return new WebResourceResponse(mime, "UTF-8", getAssets().open(path));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                            new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                // دانلود و کپی در WebView به کمک اندروید انجام می‌شود.
                v.evaluateJavascript("(function(){"
                        + "var c=HTMLAnchorElement.prototype.click;"
                        + "HTMLAnchorElement.prototype.click=function(){var a=this;"
                        + "if(a.download&&a.href.indexOf('blob:')===0){fetch(a.href).then(r=>r.blob()).then(b=>{"
                        + "var f=new FileReader();f.onload=()=>AndroidApp.save(a.download,f.result.split(',')[1]);f.readAsDataURL(b);});}"
                        + "else c.call(a);};"
                        + "Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{AndroidApp.copy(t);return Promise.resolve();}}});"
                        + "})()", null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(i, 1);
                } catch (Exception e) {
                    picker = null;
                    return false;
                }
                return true;
            }
        });
        web.loadUrl("https://" + HOST + ROOT);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != 1 || picker == null) return;
        picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picker = null;
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){var v=document.querySelector('.view.active');"
                + "if(v&&['chatView','aboutView','settingsView','historyView'].includes(v.id)){goDashboard();return true;}return false;})()",
                handled -> { if (!"true".equals(handled)) finish(); });
    }

    private class Bridge {
        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE))
                    .setPrimaryClip(ClipData.newPlainText("code", text)));
        }

        @JavascriptInterface
        public void save(String name, String base64) {
            String message = "در پوشه‌ی دانلودها ذخیره شد";
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                OutputStream out;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    out = getContentResolver().openOutputStream(
                            getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv));
                } else {
                    File file = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name);
                    out = new FileOutputStream(file);
                    message = "ذخیره شد: " + file.getAbsolutePath();
                }
                try (OutputStream o = out) { o.write(bytes); }
            } catch (Exception e) {
                message = "ذخیره‌ی فایل انجام نشد";
            }
            final String text = message;
            runOnUiThread(() -> Toast.makeText(MainActivity.this, text, Toast.LENGTH_LONG).show());
        }
    }
}
