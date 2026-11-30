import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@scoob/fonts/all.css';
import '@fontsource-variable/instrument-sans';
import '@scoob/player/player.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
