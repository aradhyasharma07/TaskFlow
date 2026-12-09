// ==============================================================================
// TaskFlow - React Application Bootstrap
// Loads global styles and mounts the root application using React StrictMode.
// File: frontend/src/main.jsx
// ==============================================================================

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './tailwind-utilities.css';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
