import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { RootErrorBoundary } from './modules/erros/ErrorBoundary';
import { installGlobalErrorCapture } from './modules/erros/globalCapture';

installGlobalErrorCapture();

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
