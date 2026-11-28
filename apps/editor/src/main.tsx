import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@scomposer/fonts/all.css';
import '@fontsource-variable/instrument-sans';
import '@scomposer/player/player.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
