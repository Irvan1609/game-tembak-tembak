package com.example.tembaktembak;

import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Bridge dibuat di super.onCreate(). Pasang WebChromeClient khusus kamera.
        // Masih di dalam onCreate, jadi registerForActivityResult di konstruktornya sah.
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setWebChromeClient(new CameraWebChromeClient(getBridge()));
        }

        // Layar tidak boleh mati saat pemain berputar membidik tanpa menyentuh layar.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}
