import React from 'react'
import ReactDOM from 'react-dom/client'
import Main from './pages/Main.tsx'
import './index.css'

import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@/providers/theme-provider';
import "./index.css";
import "./styles/globals.css";

console.log('main.tsx')
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <Main />
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
)

// Use contextBridge
window.ipcRenderer.on('main-process-message', (_event, message) => {
  console.log(message)
})
