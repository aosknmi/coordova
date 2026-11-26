import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      (window as unknown as { __coordovaOfflineReady?: boolean }).__coordovaOfflineReady = true;
      window.dispatchEvent(new CustomEvent('coordova:offline-ready'));
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
