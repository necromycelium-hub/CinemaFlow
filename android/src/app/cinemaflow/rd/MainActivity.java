package app.cinemaflow.rd;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONArray;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private WebView web;
    private LinearLayout root, toolbar;
    private TextView destination;
    private ProgressBar progress;
    private WebMessagePort local;
    private Selection pending;
    private String lastMap;
    private String mapCode, seatCode;
    private int navigation;
    private boolean failed;

    private String asset(String name) throws Exception {
        try (InputStream in = getAssets().open(name); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[4096];
            int n;
            while ((n = in.read(chunk)) != -1) out.write(chunk,0,n);
            return out.toString("UTF-8");
        }
    }

    private int dp(int size) { return Math.round(size * getResources().getDisplayMetrics().density); }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        try { mapCode = asset("map.js"); seatCode = asset("seats.js"); }
        catch (Exception e) { Toast.makeText(this,"No se pudo iniciar CinemaFlow.",Toast.LENGTH_LONG).show(); finish(); return; }
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(11,12,16));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(10),0,dp(12),0);
        toolbar.setVisibility(View.GONE);
        Button close = new Button(this,null,android.R.attr.borderlessButtonStyle);
        close.setText("Salir");
        close.setAllCaps(false);
        close.setTextColor(Color.rgb(255,155,117));
        close.setOnClickListener(v -> confirmExit());
        toolbar.addView(close,new LinearLayout.LayoutParams(dp(70),dp(48)));
        destination = new TextView(this);
        destination.setTextColor(Color.WHITE);
        destination.setTextSize(14);
        destination.setGravity(Gravity.END);
        toolbar.addView(destination,new LinearLayout.LayoutParams(0,-2,1));
        root.addView(toolbar,new LinearLayout.LayoutParams(-1,dp(48)));
        progress = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        root.addView(progress,new LinearLayout.LayoutParams(-1,dp(2)));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11,12,16));
        root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);

        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString()+" CinemaFlowAndroid/1");
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view,int value) {
                progress.setProgress(value);
                progress.setVisibility(value==100 ? View.INVISIBLE : View.VISIBLE);
            }
        });
        web.setWebViewClient(new Browser());
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        web.loadUrl(entryPoint(getIntent()));
    }

    // A browser intent may only prefill a review screen. It never arms a guest action.
    private String entryPoint(Intent intent) {
        String home=Selection.APP+"/";
        if (!Intent.ACTION_VIEW.equals(intent.getAction()) ||
            !"cinemaflow://checkout/".equals(intent.getDataString())) return home;
        try {
            String raw=intent.getStringExtra("selection");
            if (raw==null || raw.length()>2500) return home;
            JSONObject source=new JSONObject(raw);
            String path=source.getString("path");
            String chart=source.getString("chartId");
            JSONArray seats=source.getJSONArray("seats");
            if (chart.isEmpty() || chart.length()>100 || seats.length()>10) return home;
            String[] labels = new String[seats.length()];
            JSONArray safe = new JSONArray();
            for (int i=0; i<labels.length; i++) {
                JSONObject seat=seats.getJSONObject(i);
                String id=seat.getString("id");
                if (id.isEmpty() || id.length()>64) return home;
                labels[i]=seat.getString("label");
                safe.put(new JSONObject().put("label",labels[i]).put("id",id));
            }
            String page=Selection.APP+"/mapa?bookingUrl="+Uri.encode(Selection.CINEMA+path);
            long now=System.currentTimeMillis();
            Selection checked=new Selection(page,path,labels,now+120000L,now);
            JSONObject data=new JSONObject().put("path",path).put("chartId",chart)
                .put("seats",safe).put("until",checked.until);
            return page+"#seats="+Uri.encode(data.toString());
        } catch (Exception invalid) { return home; }
    }

    private boolean official(String url) {
        return Selection.allowed(url,Selection.CINEMA) || Selection.allowed(url,Selection.APP);
    }
    private static String withoutFragment(String url) {
        if (url==null) return "";
        int hash=url.indexOf('#');
        return hash<0 ? url : url.substring(0,hash);
    }

    private void closeChannel() {
        if (local != null) {
            try { local.close(); } catch (RuntimeException ignored) {}
            local = null;
        }
    }

    // There is no JavaScript interface exposed to arbitrary pages. This single-use message
    // channel is delivered only to the exact main-frame origin of the CinemaFlow map.
    private void connect(String page) {
        int current = navigation;
        web.evaluateJavascript(mapCode, unused -> {
            if (web == null || navigation!=current || !page.equals(withoutFragment(web.getUrl())) || local!=null) return;
            WebMessagePort[] pair = web.createWebMessageChannel();
            local = pair[0];
            local.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort port, WebMessage event) {
                    if (port!=local || navigation!=current || web==null || !page.equals(withoutFragment(web.getUrl()))) return;
                    try {
                        String input = event.getData();
                        if (input==null || input.length()>1000) return;
                        JSONObject obj = new JSONObject(input);
                        JSONArray list = obj.getJSONArray("labels");
                        if (list.length()>10) return;
                        String[] labels = new String[list.length()];
                        for (int i=0;i<labels.length;i++) labels[i]=list.getString(i);
                        pending = new Selection(page,obj.getString("path"),labels,obj.getLong("until"),System.currentTimeMillis());
                        port.postMessage(new WebMessage("validated"));
                    } catch (Exception e) { pending=null; }
                }
            });
            web.postWebMessage(new WebMessage("cinemaflow-map-v1",new WebMessagePort[]{pair[1]}),Uri.parse(Selection.APP));
        });
    }

    private final class Browser extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req) {
            if (!req.isForMainFrame()) return false;
            String url = req.getUrl().toString();
            if (official(url)) return false;
            pending = null;
            Uri uri = req.getUrl();
            if ("https".equals(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null) {
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Abrir en el navegador")
                    .setMessage("El sitio te quiere llevar a " + uri.getHost() + ".")
                    .setNegativeButton("Cancelar",null)
                    .setPositiveButton("Abrir",(d,id)->{
                        try { startActivity(new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE)); }
                        catch (Exception e) { Toast.makeText(MainActivity.this,"No se pudo abrir el enlace.",Toast.LENGTH_SHORT).show(); }
                    }).show();
            }
            return true;
        }

        @Override public void onPageStarted(WebView view,String url,Bitmap icon) {
            navigation++;
            failed = false;
            closeChannel();
            if (pending!=null && !pending.matches(url,System.currentTimeMillis())) pending=null;
            if (!official(url)) { view.stopLoading(); return; }
            boolean cinema = Selection.allowed(url,Selection.CINEMA);
            toolbar.setVisibility(cinema ? View.VISIBLE : View.GONE);
            destination.setText(cinema ? Uri.parse(url).getHost() : "");
            if (!cinema && "/mapa".equals(Uri.parse(url).getPath())) lastMap=withoutFragment(url);
        }

        @Override public void onPageCommitVisible(WebView view,String url) { activate(view,url); }
        @Override public void onPageFinished(WebView view,String url) { activate(view,url); }
        private void activate(WebView view,String url) {
            if (failed || !withoutFragment(url).equals(withoutFragment(view.getUrl()))) return;
            if (Selection.allowed(url,Selection.APP) && "/mapa".equals(Uri.parse(url).getPath())) {
                if (local==null) connect(withoutFragment(url));
                return;
            }
            Selection next = pending;
            pending = null;
            if (next==null || !url.equals(view.getUrl()) || !next.matches(url,System.currentTimeMillis())) return;
            try {
                JSONObject data = new JSONObject().put("url",next.url)
                    .put("labels",new JSONArray(java.util.Arrays.asList(next.labels))).put("until",next.until);
                // A bundled, origin-checked function, consumed once on the exact seat page.
                view.evaluateJavascript("(" + seatCode + ")(" + data.toString() + ")",null);
            } catch (Exception ignored) {
                Toast.makeText(MainActivity.this,"Revisa las butacas en Caribbean.",Toast.LENGTH_LONG).show();
            }
        }

        @Override public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError err) {
            if (!req.isForMainFrame() || isFinishing()) return;
            failed = true;
            pending = null;
            new AlertDialog.Builder(MainActivity.this).setTitle("No hay conexión")
                .setMessage("Comprueba la red. Si ya pagaste, verifica tu correo antes de volver a comprar.")
                .setNegativeButton("Cartelera",(d,id)->home())
                .setPositiveButton("Reintentar",(d,id)->{
                    if (Selection.allowed(view.getUrl(),Selection.APP)) view.reload();
                    else home();
                }).show();
        }
    }

    private void confirmExit() {
        new AlertDialog.Builder(this).setTitle("¿Salir de Caribbean?")
            .setMessage("El carrito puede cambiar si sales. Si ya pagaste, revisa la confirmación.")
            .setNegativeButton("Seguir aquí",null)
            .setPositiveButton("Salir",(d,id)->home()).show();
    }
    private void home() {
        pending=null;
        web.loadUrl(lastMap!=null?lastMap:Selection.APP+"/");
    }
    @Override public void onBackPressed() {
        if (Selection.allowed(web.getUrl(),Selection.CINEMA)) confirmExit();
        else if (web.canGoBack()) {
            WebBackForwardList history=web.copyBackForwardList();
            WebHistoryItem before=history.getItemAtIndex(history.getCurrentIndex()-1);
            if (before!=null && Selection.allowed(before.getUrl(),Selection.APP)) web.goBack();
            else if (Selection.APP.concat("/").equals(web.getUrl())) finish();
            else web.loadUrl(Selection.APP+"/");
        } else finish();
    }
    @Override protected void onPause() { if (web!=null) web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web!=null) web.onResume(); }
    @Override public void onDestroy() {
        pending=null;
        closeChannel();
        if (web!=null) { root.removeView(web); web.destroy(); web=null; }
        super.onDestroy();
    }
}
