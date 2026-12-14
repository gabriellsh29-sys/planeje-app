import React from 'react';
import ReactDOM from 'react-dom/client';
import * as Sentry from '@sentry/react';
import App from './App';
import './index.css';
import './tema-claro.css';
import './tema-escuro.css';
import { iniciarViewport } from './lib/viewport';

iniciarViewport();

// iPhone com o app instalado: o gesto de "voltar" (arrastar da borda esquerda) mostrava a tela de login
// por trás do app. Mantemos uma entrada extra no histórico para o gesto não sair da tela atual.
if (/iPhone|iPad|iPod/.test(navigator.userAgent) && (navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches)) {
  history.pushState({ guarda: 1 }, '', location.href);
  window.addEventListener('popstate', () => history.pushState({ guarda: 1 }, '', location.href));
}

if (import.meta.env.VITE_SUPABASE_URL) {
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = import.meta.env.VITE_SUPABASE_URL;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.2,
    replaysOnErrorSampleRate: 1.0,
    integrations: [Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true })],
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
