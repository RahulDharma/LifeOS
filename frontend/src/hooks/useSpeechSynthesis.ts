import { useCallback, useEffect, useRef, useState } from 'react'

export type SpeechOutputStatus = 'idle' | 'speaking' | 'paused'

export interface SpeechVoiceOption {
  name: string
  lang: string
  localService: boolean
}

export function useSpeechSynthesis() {
  const isSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'

  const [voices, setVoices] = useState<SpeechVoiceOption[]>([])
  const [status, setStatus] = useState<SpeechOutputStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

  useEffect(() => {
    if (!isSupported) return

    function loadVoices() {
      const list = window.speechSynthesis.getVoices()
      setVoices(
        list.map((v) => ({
          name: v.name,
          lang: v.lang,
          localService: v.localService,
        })),
      )
    }

    loadVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices)
      window.speechSynthesis.cancel()
    }
  }, [isSupported])

  const stop = useCallback(() => {
    if (!isSupported) return
    window.speechSynthesis.cancel()
    utteranceRef.current = null
    setStatus('idle')
  }, [isSupported])

  const pause = useCallback(() => {
    if (!isSupported) return
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause()
      setStatus('paused')
    }
  }, [isSupported])

  const resume = useCallback(() => {
    if (!isSupported) return
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume()
      setStatus('speaking')
    }
  }, [isSupported])

  const play = useCallback(
    (
      text: string,
      opts: { voiceName?: string | null; rate?: number; isAutoPlay?: boolean } = {},
    ) => {
      setError(null)
      setAutoplayBlocked(false)

      if (!isSupported) {
        setError('Text-to-speech is not supported in this browser.')
        return
      }

      const trimmed = text.trim()
      if (!trimmed) return

      try {
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(trimmed)
        const allVoices = window.speechSynthesis.getVoices()

        if (opts.voiceName) {
          const matched = allVoices.find((v) => v.name === opts.voiceName)
          if (matched) utterance.voice = matched
        } else if (allVoices.length > 0) {
          const preferred =
            allVoices.find((v) => v.lang.toLowerCase().startsWith('en') && v.localService) ??
            allVoices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
            allVoices[0]
          if (preferred) utterance.voice = preferred
        }

        const rate = opts.rate ?? 1.0
        utterance.rate = Math.min(2.0, Math.max(0.5, rate))

        let started = false
        utterance.onstart = () => {
          started = true
          setStatus('speaking')
        }
        utterance.onend = () => {
          utteranceRef.current = null
          setStatus('idle')
        }
        utterance.onerror = (ev) => {
          utteranceRef.current = null
          setStatus('idle')
          if (opts.isAutoPlay && !started) {
            setAutoplayBlocked(true)
          } else if (ev.error !== 'interrupted' && ev.error !== 'canceled') {
            setError('Unable to play voice briefing. Click Play Briefing to try again.')
          }
        }

        utteranceRef.current = utterance
        window.speechSynthesis.speak(utterance)

        if (opts.isAutoPlay) {
          // If browser blocks autoplay without user gesture, speechSynthesis won't start
          window.setTimeout(() => {
            if (!started && !window.speechSynthesis.speaking) {
              setAutoplayBlocked(true)
              setStatus('idle')
            }
          }, 450)
        }
      } catch {
        setStatus('idle')
        if (opts.isAutoPlay) {
          setAutoplayBlocked(true)
        } else {
          setError('Speech synthesis failed in this browser.')
        }
      }
    },
    [isSupported],
  )

  return {
    isSupported,
    voices,
    status,
    isSpeaking: status === 'speaking',
    isPaused: status === 'paused',
    error,
    autoplayBlocked,
    clearError: () => setError(null),
    play,
    pause,
    resume,
    stop,
  }
}
