import { useCallback, useEffect, useRef, useState } from 'react'

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionInstance {
  continuous: boolean
  interimResults: boolean
  lang: string
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null
}

function mapSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow microphone access in your browser settings (requires HTTPS or localhost).'
    case 'audio-capture':
      return 'No microphone was found or it is currently unavailable.'
    case 'no-speech':
      return 'No speech was detected. Try speaking closer to your microphone.'
    case 'network':
      return 'Speech recognition service failed due to a network error.'
    case 'aborted':
      return 'Voice recognition was stopped.'
    default:
      return `Voice recognition error (${errorCode}). You can continue typing normally.`
  }
}

export type VoiceStatus = 'idle' | 'initializing' | 'listening'

export function useSpeechRecognition(onTranscript: (text: string) => void) {
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const baseTextRef = useRef('')
  const finalTranscriptRef = useRef('')
  const onTranscriptRef = useRef(onTranscript)
  onTranscriptRef.current = onTranscript

  const isSupported = getSpeechRecognitionConstructor() !== null

  const stop = useCallback(() => {
    const rec = recognitionRef.current
    if (rec) {
      try {
        rec.stop()
      } catch {
        rec.abort()
      }
    }
    setStatus('idle')
  }, [])

  const start = useCallback((existingInput: string) => {
    setError(null)
    const SpeechRec = getSpeechRecognitionConstructor()
    if (!SpeechRec) {
      setError(
        'Speech recognition is not supported in this browser. Try Chrome or Edge over HTTPS or localhost.',
      )
      return
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setError('Microphone access requires a secure context (HTTPS or localhost).')
      return
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort()
      } catch {
        // ignore cleanup errors
      }
      recognitionRef.current = null
    }

    baseTextRef.current = existingInput.trim()
    finalTranscriptRef.current = ''

    try {
      const rec = new SpeechRec()
      rec.continuous = true
      rec.interimResults = true
      rec.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US'

      setStatus('initializing')

      rec.onstart = () => {
        setStatus('listening')
      }

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          const transcript = result[0]?.transcript ?? ''
          if (result.isFinal) {
            finalTranscriptRef.current = `${finalTranscriptRef.current} ${transcript}`.trim()
          } else {
            interim = `${interim} ${transcript}`.trim()
          }
        }
        const combinedVoice = [finalTranscriptRef.current, interim].filter(Boolean).join(' ').trim()
        const combinedAll = [baseTextRef.current, combinedVoice].filter(Boolean).join(' ')
        onTranscriptRef.current(combinedAll)
      }

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error !== 'aborted') {
          setError(mapSpeechError(event.error))
        }
        setStatus('idle')
      }

      rec.onend = () => {
        recognitionRef.current = null
        setStatus('idle')
      }

      recognitionRef.current = rec
      rec.start()
    } catch {
      recognitionRef.current = null
      setStatus('idle')
      setError('Unable to start microphone recognition. Check browser permissions.')
    }
  }, [])

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort()
        } catch {
          // ignore unmount cleanup
        }
        recognitionRef.current = null
      }
    }
  }, [])

  return {
    isSupported,
    status,
    isListening: status === 'listening',
    isInitializing: status === 'initializing',
    error,
    clearError: () => setError(null),
    start,
    stop,
  }
}
