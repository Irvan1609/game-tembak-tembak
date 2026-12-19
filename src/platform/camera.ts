// Kamera belakang lewat getUserMedia. Berlaku sama di browser HP dan di WebView Capacitor
// (izin runtime Android ditangani CameraWebChromeClient di sisi native).
export type CameraResult = 'ok' | 'denied' | 'unavailable' | 'insecure' | 'error';

export function isInAppBrowser(ua = navigator.userAgent) {
  return /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Line\/|Snapchat|Twitter/i.test(ua);
}

export class Camera {
  private stream: MediaStream | null = null;
  lastError = '';

  constructor(readonly video: HTMLVideoElement) {
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.autoplay = true;
  }

  get active() {
    return !!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live');
  }

  async start(): Promise<CameraResult> {
    if (this.active) return 'ok';
    if (!window.isSecureContext) return 'insecure';
    if (!navigator.mediaDevices?.getUserMedia) return 'unavailable';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
        },
      });
      this.video.srcObject = this.stream;
      await this.video.play().catch(() => undefined);
      return 'ok';
    } catch (e) {
      const name = (e as DOMException)?.name ?? '';
      this.lastError = `${name}: ${(e as Error)?.message ?? e}`;
      if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
      if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') return 'unavailable';
      return 'error';
    }
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  /** Rasio aspek video sebenarnya (lebar/tinggi), atau null bila belum ada frame. */
  get aspect(): number | null {
    const { videoWidth: w, videoHeight: h } = this.video;
    return w && h ? w / h : null;
  }
}
