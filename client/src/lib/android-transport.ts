import { registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

interface NativeHttpResult {
  status: number
  contentType?: string
  data?: unknown
}

interface MerakiNativePlugin {
  request(options: {
    path: string
    method: string
    headers: Record<string, string>
    data?: string
    binary: boolean
  }): Promise<NativeHttpResult>
  saveFile(options: { filename: string; contentType: string; base64: string }): Promise<{ saved: boolean }>
}

const MerakiNative = registerPlugin<MerakiNativePlugin>('MerakiNative')

function waitForNativeResult<T>(request: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return request
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    void request.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

export async function requestAndroidApi(path: string, options?: RequestInit, binary = false): Promise<Response> {
  options?.signal?.throwIfAborted()
  if (options?.body != null && typeof options.body !== 'string') {
    throw new TypeError('La API de Android admite cuerpos JSON.')
  }

  const { status, contentType, data } = await waitForNativeResult(MerakiNative.request({
    path,
    method: options?.method ?? 'GET',
    headers: Object.fromEntries(new Headers(options?.headers)),
    data: options?.body ?? undefined,
    binary,
  }), options?.signal)

  const responseHeaders = contentType ? { 'Content-Type': contentType } : undefined
  if ([204, 205, 304].includes(status)) return new Response(null, { status, headers: responseHeaders })
  const body = binary && status >= 200 && status < 300 && typeof data === 'string'
    ? Uint8Array.from(atob(data), (character) => character.charCodeAt(0))
    : JSON.stringify(data)
  return new Response(body, { status, headers: responseHeaders })
}

function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1])
    reader.readAsDataURL(file)
  })
}

export async function saveAndroidFile(file: File): Promise<boolean> {
  const { saved } = await MerakiNative.saveFile({
    filename: file.name,
    contentType: file.type,
    base64: await fileBase64(file),
  })
  return saved
}

export async function shareAndroidFile(file: File, title: string) {
  const { uri } = await Filesystem.writeFile({
    path: `meraki-share/${file.name}`,
    data: await fileBase64(file),
    directory: Directory.Cache,
    recursive: true,
  })

  try {
    await Share.share({ title, files: [uri], dialogTitle: 'Compartir PDF' })
  } catch (error) {
    // Capacitor Share reports dismissing the chooser as an error on Android.
    if (error instanceof Error && error.message === 'Share canceled') return
    throw error
  }
}
