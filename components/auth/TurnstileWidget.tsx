"use client"

import { useCallback, useEffect, useRef, useState } from "react"

interface TurnstileRenderOptions {
  sitekey: string
  theme?: "light" | "dark" | "auto"
  callback?: (token: string) => void
  "expired-callback"?: () => void
  "error-callback"?: () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  reset: (widgetId?: string) => void
  remove: (widgetId?: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

interface TurnstileWidgetProps {
  token: string
  onTokenChange: (token: string) => void
  resetKey?: number
  theme?: "light" | "dark" | "auto"
}

/**
 * Renders Cloudflare Turnstile when NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured
 * and exposes the token via a hidden input for Server Action FormData submission.
 */
export function TurnstileWidget({
  token,
  onTokenChange,
  resetKey = 0,
  theme = "light",
}: TurnstileWidgetProps) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const onTokenChangeRef = useRef(onTokenChange)

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange
  }, [onTokenChange])

  useEffect(() => {
    if (!siteKey) return

    let isMounted = true

    const renderWidget = () => {
      if (!isMounted || !containerRef.current || !window.turnstile) return
      if (widgetIdRef.current) return

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme,
        callback: (newToken: string) => {
          if (isMounted) onTokenChangeRef.current(newToken)
        },
        "expired-callback": () => {
          if (isMounted) onTokenChangeRef.current("")
        },
        "error-callback": () => {
          if (isMounted) onTokenChangeRef.current("")
        },
      })
    }

    if (window.turnstile) {
      renderWidget()
    } else {
      let script = document.querySelector<HTMLScriptElement>(
        `script[src="${TURNSTILE_SCRIPT_SRC}"]`
      )
      if (!script) {
        script = document.createElement("script")
        script.src = TURNSTILE_SCRIPT_SRC
        script.async = true
        script.defer = true
        document.head.appendChild(script)
      }
      script.addEventListener("load", renderWidget)

      return () => {
        isMounted = false
        script?.removeEventListener("load", renderWidget)
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current)
          widgetIdRef.current = null
        }
      }
    }

    return () => {
      isMounted = false
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
  }, [siteKey, theme])

  useEffect(() => {
    if (resetKey === 0) return
    onTokenChangeRef.current("")
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current)
    }
  }, [resetKey])

  if (!siteKey) return null

  return (
    <div className="space-y-1">
      <div ref={containerRef} />
      <input type="hidden" name="captcha_token" value={token} />
    </div>
  )
}

export function useTurnstile() {
  const [token, setToken] = useState("")
  const [resetKey, setResetKey] = useState(0)
  const isEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)

  const reset = useCallback(() => {
    setResetKey((k) => k + 1)
  }, [])

  return { token, setToken, resetKey, reset, isEnabled }
}
