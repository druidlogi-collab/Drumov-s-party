import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  registerRevealVideoServiceWorker,
  warmRevealVideoCache,
} from './utils/videoCacheService';

registerRevealVideoServiceWorker();
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void warmRevealVideoCache();
  }, 800);
}

createRoot(document.getElementById('root')!).render(<App />);

