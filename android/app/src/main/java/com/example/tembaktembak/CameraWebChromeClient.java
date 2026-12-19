package com.example.tembaktembak;

import android.util.Log;
import android.webkit.PermissionRequest;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.Arrays;
import java.util.List;

/**
 * WebChromeClient untuk game AR.
 *
 * Game hanya butuh kamera (getUserMedia video). Permintaan yang menyertakan mikrofon ditolak
 * di sini, supaya pemain tidak pernah melihat dialog izin mikrofon. Permintaan kamera diteruskan
 * ke {@link BridgeWebChromeClient}, yang memeriksa bahwa origin-nya milik app sendiri, meminta
 * izin runtime CAMERA ke Android, lalu memberi atau menolak akses ke WebView.
 */
public class CameraWebChromeClient extends BridgeWebChromeClient {

    private static final String TAG = "CameraWebChromeClient";

    public CameraWebChromeClient(Bridge bridge) {
        super(bridge);
    }

    @Override
    public void onPermissionRequest(final PermissionRequest request) {
        List<String> resources = Arrays.asList(request.getResources());
        if (resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
            Log.w(TAG, "Menolak permintaan mikrofon dari " + request.getOrigin());
            request.deny();
            return;
        }
        if (resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
            Log.d(TAG, "Permintaan kamera dari " + request.getOrigin());
        }
        super.onPermissionRequest(request);
    }

    @Override
    public void onPermissionRequestCanceled(PermissionRequest request) {
        Log.d(TAG, "Permintaan izin dibatalkan oleh halaman");
        super.onPermissionRequestCanceled(request);
    }
}
