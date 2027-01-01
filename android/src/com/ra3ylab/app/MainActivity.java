package com.ra3ylab.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

/**
 * The lab's website in a full-screen WebView.
 * Pages on the lab's own site stay inside the app; everything else
 * (WhatsApp, phone, maps, Facebook, result PDFs) opens in the right app.
 */
public class MainActivity extends Activity {

    private static final String HOST = "ra3ywebsite.vercel.app";
    private static final String HOME = "https://" + HOST + "/";
    private static final String STAFF = HOME + "staff/";
    private static final String PREFS = "ra3y", PREF_STAFF = "staffDevice";
    private static final int FILE_REQUEST = 1001;

    private WebView web;
    private ProgressBar bar;
    private ValueCallback<Uri[]> fileCallback;
    private boolean showingOffline = false;
    private String lastUrl = HOME;
    private boolean clearHistoryNext = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 21) w.setStatusBarColor(Color.parseColor("#0C7581"));

        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP);
        root.addView(bar, lp);
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(true);
        s.setUserAgentString(s.getUserAgentString() + " Ra3yLabApp/1.1");
        CookieManager.getInstance().setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 21) CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Bridge(), "Ra3yApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
                if (url.startsWith("http")) openOutside(url);
                else toast("التحميل ده بيشتغل من المتصفح بس");
            }
        });

        if (state != null) web.restoreState(state);
        else web.loadUrl(startUrl(getIntent()));
    }

    private String startUrl(Intent i) {
        Uri d = i != null ? i.getData() : null;
        if (d != null && HOST.equals(d.getHost())) return d.toString();
        return HOME;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri d = intent.getData();
        if (d != null && HOST.equals(d.getHost())) { showingOffline = false; web.loadUrl(d.toString()); }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && !showingOffline && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    /* ---------- links ---------- */

    private boolean isInside(Uri u) {
        if (u == null) return false;
        String scheme = u.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return false;
        if (!HOST.equals(u.getHost())) return false;
        String p = u.getPath();
        return p == null || !p.toLowerCase().endsWith(".pdf");
    }

    /** Returns true when the link was handled outside the WebView. */
    private boolean route(String url) {
        Uri u = Uri.parse(url);
        if (isInside(u)) return false;
        String scheme = u.getScheme();
        if (scheme == null || "about".equals(scheme) || "blob".equals(scheme) || "data".equals(scheme) || "javascript".equals(scheme)) return false;
        if ("intent".equals(scheme)) {
            try {
                Intent i = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                startActivity(i);
            } catch (Exception e) {
                String fb = null;
                try { fb = Intent.parseUri(url, Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url"); } catch (Exception ignored) { }
                if (fb != null) openOutside(fb);
            }
            return true;
        }
        openOutside(url);
        return true;
    }

    private void openOutside(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            if (url.contains("wa.me") || url.contains("whatsapp")) toast("واتساب مش متسطب على الموبايل");
            else toast("مفيش تطبيق يفتح الرابط ده");
        }
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return route(url);
        }

        // API 24+ (no @Override: compiled against API 23).
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            return route(req.getUrl().toString());
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            bar.setVisibility(View.VISIBLE);
            if (url.startsWith("http")) lastUrl = url;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            bar.setVisibility(View.GONE);
            // Android also reports "finished" for a page that failed to load.
            if (showingOffline || !isStaff(url)) return;
            // This phone is used by the lab's staff: with no internet, open the dashboard.
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(PREF_STAFF, true).apply();
            if (clearHistoryNext) { clearHistoryNext = false; view.clearHistory(); }
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onReceivedError(WebView view, int code, String desc, String failingUrl) {
            if (failingUrl != null && failingUrl.equals(view.getUrl())) pageFailed(failingUrl);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, android.webkit.WebResourceError err) {
            if (req.isForMainFrame()) pageFailed(req.getUrl().toString());
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int p) {
            bar.setProgress(p);
            bar.setVisibility(p < 100 ? View.VISIBLE : View.GONE);
        }

        /* window.open(...) and target=_blank: catch the URL and route it. */
        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, Message resultMsg) {
            final WebView temp = new WebView(MainActivity.this);
            temp.setWebViewClient(new WebViewClient() {
                private boolean done = false;
                private void take(String url) {
                    if (done || url == null || url.startsWith("about:")) return;
                    done = true;
                    if (!route(url)) web.loadUrl(url);
                    temp.stopLoading();
                    temp.destroy();
                }
                @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { take(url); return true; }
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { take(r.getUrl().toString()); return true; }
                @Override public void onPageStarted(WebView v, String url, Bitmap f) { take(url); }
            });
            WebView.WebViewTransport t = (WebView.WebViewTransport) resultMsg.obj;
            t.setWebView(temp);
            resultMsg.sendToTarget();
            return true;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = cb;
            try {
                startActivityForResult(params.createIntent(), FILE_REQUEST);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                toast("مفيش تطبيق لاختيار الملفات");
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == FILE_REQUEST && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    /* ---------- offline page ---------- */

    private boolean isStaff(String url) {
        if (url == null) return false;
        Uri u = Uri.parse(url);
        String p = u.getPath();
        return HOST.equals(u.getHost()) && ("/staff".equals(p) || "/staff/".equals(p) || "/staff/index.html".equals(p));
    }

    /**
     * A page could not load. The staff dashboard keeps its own copy on the phone
     * (sw.js) and can register visits with no internet, so a staff phone goes
     * there. If the dashboard itself failed, there is no copy yet: show the message.
     */
    private void pageFailed(final String url) {
        boolean staffPhone = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(PREF_STAFF, false);
        if (!staffPhone || isStaff(url)) { clearHistoryNext = false; showOffline(url); return; }
        clearHistoryNext = true; // so Back leaves the app instead of retrying the failed page
        web.post(new Runnable() {
            @Override public void run() { web.loadUrl(STAFF); }
        });
    }

    private void showOffline(String url) {
        if (url != null && url.startsWith("http")) lastUrl = url;
        showingOffline = true;
        String html = "<!doctype html><html dir='rtl' lang='ar'><head><meta charset='utf-8'>"
            + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            + "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
            + "font-family:sans-serif;background:#0C7581;color:#fff;text-align:center;padding:24px;box-sizing:border-box}"
            + "h1{font-size:22px;margin:0 0 10px}p{opacity:.9;line-height:1.7;margin:0 0 22px}"
            + "button{font-size:17px;font-weight:700;padding:12px 30px;border:0;border-radius:999px;background:#fff;color:#0C7581}</style>"
            + "</head><body><div><h1>مفيش اتصال بالإنترنت</h1>"
            + "<p>اتأكد إن النت شغال وجرب تاني.<br>No internet connection.</p>"
            + "<button onclick='Ra3yApp.retry()'>حاول تاني</button>"
            + "<p style='margin:22px 0 0;font-size:14px'>لموظفي المعمل: افتح لوحة المعمل مرة والنت شغال، وبعدها هتفتح من غير نت.</p>"
            + "</div></body></html>";
        web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    private class Bridge {
        @JavascriptInterface
        public void retry() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    showingOffline = false;
                    web.clearHistory();
                    web.loadUrl(lastUrl);
                }
            });
        }
    }

    /* ---------- helpers ---------- */

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }
}
