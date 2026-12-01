import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@scompose/fonts/all.css';
import '@fontsource-variable/instrument-sans';
import '@scompose/player/player.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
