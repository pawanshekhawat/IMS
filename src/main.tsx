import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import App from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { auditService } from './services/auditService';

window.addEventListener('error', (event) => {
  auditService.logCrash(
    event.message || 'Uncaught window error',
    event.error?.stack || `${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`
  );
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const msg = reason instanceof Error ? reason.message : String(reason || 'Unhandled promise rejection');
  const stack = reason instanceof Error ? reason.stack : undefined;
  auditService.logCrash(msg, stack);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
