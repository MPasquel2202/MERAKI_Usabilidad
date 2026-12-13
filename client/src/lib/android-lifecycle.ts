import { App as NativeApp } from '@capacitor/app'
import type { PluginListenerHandle } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { isAndroidApp, isOfflineDemo } from './platform.js'

export function useAndroidBack() {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isAndroidApp) return
    let handle: PluginListenerHandle | undefined
    let disposed = false
    void NativeApp.addListener('backButton', ({ canGoBack }) => {
      const activeDialog = document.activeElement?.closest<HTMLDialogElement>('dialog[open]')
        ?? Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1)
      if (activeDialog) {
        if (activeDialog.dispatchEvent(new Event('cancel', { cancelable: true }))) activeDialog.close()
        return
      }

      if (!window.dispatchEvent(new Event('meraki:android-back', { cancelable: true }))) return
      if (location.pathname === '/' || location.pathname === '/login') return
      if (canGoBack && (window.history.state?.idx ?? 0) > 0) void navigate(-1)
      else void navigate('/', { replace: true })
    }).then((listener) => {
      if (disposed) void listener.remove()
      else handle = listener
    }).catch(() => {
      // In-app navigation stays available if the operating system cannot add a listener.
    })
    return () => {
      disposed = true
      void handle?.remove()
    }
  }, [location.pathname, navigate])
}

export function useAndroidConnection() {
  const [connected, setConnected] = useState(() => navigator.onLine)
  useEffect(() => {
    if (!isAndroidApp) return
    const offline = () => setConnected(false)
    const active = () => {
      setConnected(navigator.onLine)
      if (navigator.onLine) window.dispatchEvent(new Event('focus'))
    }
    window.addEventListener('online', active)
    window.addEventListener('offline', offline)
    const handle = NativeApp.addListener('resume', active).catch(() => undefined)
    return () => {
      window.removeEventListener('online', active)
      window.removeEventListener('offline', offline)
      void handle.then((listener) => listener?.remove()).catch(() => undefined)
    }
  }, [])
  return isOfflineDemo || connected
}

export function useAndroidRefresh(refresh: () => void) {
  useEffect(() => {
    if (!isAndroidApp) return
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])
}
