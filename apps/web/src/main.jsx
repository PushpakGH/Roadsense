import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import '@fontsource-variable/chivo/wght.css';
import './pulse.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
