import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './portal.css';
import './app.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);

// the service worker lets Android install the app and opens its screens without a connection
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {}); });
}
