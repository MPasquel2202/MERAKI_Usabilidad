import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource/manrope/latin-400.css'
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/latin-600.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/manrope/latin-800.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/overview.css'
import './styles/android.css'
import { isAndroidApp } from './lib/platform.js'
import { App } from './app.js'

if (isAndroidApp) {
  document.documentElement.dataset.platform = 'android'
  document.querySelector('meta[name=viewport]')?.setAttribute('content',
    'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>,
)
