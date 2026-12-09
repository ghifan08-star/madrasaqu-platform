import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from './context/ThemeContext.js';
import { AuthProvider } from './context/AuthContext.js';
import { App } from './App.js';
import { PwaProvider, PwaNotices } from './context/PwaContext.js';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <PwaProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
        <PwaNotices />
      </PwaProvider>
    </ThemeProvider>
  </React.StrictMode>
);
