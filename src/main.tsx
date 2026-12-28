import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './assets/tokens.css';
import { AppRouterView } from './navigation/app-router.view.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouterView />
  </StrictMode>,
);
