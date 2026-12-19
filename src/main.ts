import './ui/base.css';
import './ui/hud.css';
import './ui/screens.css';
import { App } from './app/app';

const app = new App({
  video: document.getElementById('cam') as HTMLVideoElement,
  canvas: document.getElementById('gl') as HTMLCanvasElement,
  ui: document.getElementById('ui')!,
  hudHost: document.getElementById('hud-host')!,
});

// akses untuk tes otomatis dan debugging di chrome://inspect
(window as unknown as { __app: App }).__app = app;
