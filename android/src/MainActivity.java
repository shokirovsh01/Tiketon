package tj.ticketon.showcase;

import android.app.*;
import java.io.*;
import java.net.URL;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.RSAPublicKeySpec;
import java.util.Base64;
import javax.net.ssl.HttpsURLConnection;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.*;

public final class MainActivity extends Activity {
    private WebView web;
    private String origin;
    private ProgressBar progress;
    private boolean failed, checking, pendingHistoryReset;
    private int generation;
    private AlertDialog warning;
    private long lastLookup;
    private static final String DIRECTORY =
        "https://raw.githubusercontent.com/shokirovsh01/Tiketon/refs/heads/codex/mobile-endpoint/endpoint.txt";

    static String verifyAddress(String url, String stamp, String signature,
                                String modulus, long previous) throws Exception {
        if(url==null || !url.matches("https://[a-z0-9-]{1,63}\\.trycloudflare\\.com")
                || stamp==null || !stamp.matches("[0-9]{10}") || Long.parseLong(stamp)<previous)
            throw new GeneralSecurityException();
        BigInteger n=new BigInteger(1,Base64.getDecoder().decode(modulus));
        PublicKey key=KeyFactory.getInstance("RSA").generatePublic(
            new RSAPublicKeySpec(n,BigInteger.valueOf(65537)));
        Signature verifier=Signature.getInstance("SHA256withRSA");
        verifier.initVerify(key);
        verifier.update((url+"\n"+stamp).getBytes(StandardCharsets.UTF_8));
        if(!verifier.verify(Base64.getDecoder().decode(signature)))throw new SignatureException();
        return url;
    }

    private void discover(boolean startup){
        if(checking || isFinishing() || isDestroyed())return;
        checking=true;
        lastLookup=android.os.SystemClock.elapsedRealtime();
        final int request=++generation;
        final long previous=getPreferences(0).getLong("revision",0);
        final String key=getString(R.string.endpoint_key);
        new Thread(()->{
            String found=null;
            long revision=0;
            HttpsURLConnection conn=null;
            try {
                conn=(HttpsURLConnection)new URL(DIRECTORY+"?v="+System.currentTimeMillis()/30000).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setConnectTimeout(4000);
                conn.setReadTimeout(4000);
                if(conn.getResponseCode()!=200)throw new IOException();
                try(BufferedReader in=new BufferedReader(new InputStreamReader(conn.getInputStream(),StandardCharsets.US_ASCII))){
                    String next=in.readLine(), stamp=in.readLine();
                    found=verifyAddress(next,stamp,in.readLine(),key,previous);
                    revision=Long.parseLong(stamp);
                }
            }catch(Exception ignored){ /* Keep the last verified server during network outages. */ }
            finally{if(conn!=null)conn.disconnect();}
            final String next=found;
            final long version=revision;
            runOnUiThread(()->{
                if(request!=generation || isDestroyed() || isFinishing())return;
                checking=false;
                boolean changed=next!=null && !next.equals(origin);
                if(next!=null){
                    getPreferences(0).edit().putString("site",next).putLong("revision",version).apply();
                    origin=next;
                }
                if(startup || changed){
                    if(warning!=null)warning.dismiss();
                    pendingHistoryReset=true;
                    open("/events/");
                }else if(failed) showOffline();
            });
        },"TicketonDiscovery").start();
    }

    private final Runnable refresh=new Runnable(){
        @Override public void run(){
            if(failed && !checking)discover(false);
            web.postDelayed(this,30000);
        }
    };
    @Override protected void onResume(){
        super.onResume();
        if(!checking && android.os.SystemClock.elapsedRealtime()-lastLookup>30000)discover(false);
        web.postDelayed(refresh,30000);
    }
    @Override protected void onPause(){
        web.removeCallbacks(refresh);
        super.onPause();
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        origin = getPreferences(0).getString("site",getString(R.string.site));
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);
        root.setOnApplyWindowInsetsListener((v,insets)-> {
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        getWindow().setStatusBarColor(Color.WHITE);
        progress = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        root.addView(progress,-1,dp(3));
        web = new WebView(this);
        root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout bar = new LinearLayout(this);
        bar.setBackgroundColor(0xfff4f6fb);
        root.addView(bar,-1,dp(48));
        tab(bar,"Афиша",v->open("/events/"));
        tab(bar,"Билеты",v->open("/wallet/"));
        tab(bar,"Профиль",v->open("/profile/"));
        tab(bar,"•••",v->settings());
        setContentView(root);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView w,int n){
                progress.setProgress(n);
                progress.setVisibility(n==100?View.INVISIBLE:View.VISIBLE);
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){
                Uri u=req.getUrl();
                return !"https".equals(u.getScheme()) || !Uri.parse(origin).getAuthority().equals(u.getAuthority());
            }
            @Override public void onPageFinished(WebView w,String url){
                if(pendingHistoryReset && url.startsWith(origin+"/")){
                    w.clearHistory();
                    pendingHistoryReset=false;
                }
            }
            @Override public void onReceivedError(WebView w,WebResourceRequest req,WebResourceError err){
                if(req.isForMainFrame()) offline();
            }
            @Override public void onReceivedHttpError(WebView w,WebResourceRequest req,WebResourceResponse res){
                if(req.isForMainFrame() && res.getStatusCode()>=500) offline();
            }
        });
        discover(true);
    }

    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private void tab(LinearLayout bar,String label,View.OnClickListener click){
        Button b=new Button(this);
        b.setText(label);
        b.setTextSize(13);
        b.setAllCaps(false);
        b.setBackgroundResource(android.R.drawable.list_selector_background);
        b.setTextColor(0xff304ffe);
        b.setPadding(0,0,0,0);
        b.setContentDescription(label.equals("•••")?"Настройки сервера":label);
        b.setOnClickListener(click);
        bar.addView(b,new LinearLayout.LayoutParams(0,-1,1));
    }
    private void open(String path){failed=false;web.loadUrl(origin+path);}
    private void offline(){
        if(failed || isFinishing())return;
        failed=true;
        discover(false);
    }
    private void showOffline(){
        if(warning!=null && warning.isShowing())return;
        warning=new AlertDialog.Builder(this).setTitle("Сервер недоступен")
            .setMessage("Проверяем новый адрес каждые 30 секунд. Проверьте подключение к интернету.")
            .setPositiveButton("Повторить",(d,i)->discover(true))
            .setNegativeButton("Адрес",(d,i)->settings()).show();
    }
    private void settings(){
        EditText field=new EditText(this);
        field.setSingleLine(true);
        field.setText(origin);
        field.setSelectAllOnFocus(true);
        new AlertDialog.Builder(this).setTitle("Учебный сервер")
            .setMessage("Используйте только ссылку от команды Ticketon. Не вводите реальные данные.")
            .setNeutralButton("Автопоиск",(d,i)->discover(true))
            .setView(field).setNegativeButton("Отмена",null)
            .setPositiveButton("Открыть",(d,i)->{
                String value=field.getText().toString().trim();
                if(!value.matches("https://[a-z0-9-]+\\.trycloudflare\\.com(/events)?/?")){
                    Toast.makeText(this,"Нужна HTTPS-ссылка на trycloudflare.com",Toast.LENGTH_LONG).show();
                    return;
                }
                generation++;checking=false;pendingHistoryReset=true;
                origin="https://"+Uri.parse(value).getHost();
                getPreferences(0).edit().putString("site",origin).apply();
                web.clearHistory();
                open("/events/");
            }).show();
    }
    @Override public void onBackPressed(){
        if(web.canGoBack())web.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy(){generation++;web.removeCallbacks(refresh);web.destroy();super.onDestroy();}
}
