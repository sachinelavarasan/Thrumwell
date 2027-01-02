import { useCallback, useEffect, useRef, useState } from 'react';

import { buzz } from '@/services/haptics';
import { speech } from '@/services/speech';

const MISSED = 'Didn’t catch that. Tap the mic and try again.';
const GENERIC = 'Voice input didn’t work. Try again, or search instead.';
const ERRORS: Record<string, string> = {
  'no-speech': MISSED,
  'speech-timeout': MISSED,
  'not-allowed': 'Allow the microphone in Android settings to add food by voice.',
  'service-not-allowed': 'Speech recognition is turned off on this phone.',
  'language-not-supported': 'This phone’s speech recognition doesn’t support English (India).',
  network: 'Speech recognition needs the internet on this phone.',
  busy: 'The microphone is busy. Try again in a moment.',
};

/** 'starting': the mic is opening; 'ready': waiting for a voice; 'hearing': picking one up. */
export type VoicePhase = 'idle' | 'starting' | 'ready' | 'hearing';

/** Listens until the speaker pauses, then hands over the sentence. */
export function useVoice(onSentence: (text: string) => void) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** Loudness, 0 to 1. */
  const [level, setLevel] = useState(0);
  const subs = useRef<{ remove: () => void }[]>([]);
  const latest = useRef(onSentence);
  useEffect(() => {
    latest.current = onSentence;
  }, [onSentence]);

  /** Stops listening for good: whatever still arrives is ignored. */
  const drop = useCallback(() => {
    const active = subs.current.length > 0;
    subs.current.forEach((s) => s.remove());
    subs.current = [];
    if (active) speech?.abort();
  }, []);
  // Leaving the screen turns the microphone off.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      drop();
    };
  }, [drop]);

  const cancel = useCallback(() => {
    drop();
    setPhase('idle');
    setLevel(0);
  }, [drop]);

  const attempt = useRef(0);
  const start = useCallback(async () => {
    if (!speech) return;
    const mine = ++attempt.current;
    drop();
    setError(null);
    setText('');
    setPhase('starting');
    const fail = (message: string) => {
      setError(message);
      setPhase('idle');
      setLevel(0);
    };
    try {
      if (!speech.isRecognitionAvailable()) return fail('This phone has no speech recognition. Search for the food instead.');
      const { granted } = await speech.requestPermissionsAsync();
      // Closed, or started again, while Android was asking.
      if (!mounted.current || mine !== attempt.current) return;
      if (!granted) return fail(ERRORS['not-allowed']!);

      let heard = '';
      let problem: string | null = null;
      subs.current = [
        speech.addListener('start', () => setPhase('ready')),
        speech.addListener('speechstart', () => setPhase('hearing')),
        speech.addListener('volumechange', (e) => setLevel(Math.max(0, Math.min(1, e.value / 10)))),
        speech.addListener('result', (e) => {
          const said = e.results[0]?.transcript?.trim();
          if (!said) return;
          heard = said;
          setPhase('hearing');
          setText(said);
        }),
        speech.addListener('error', (e) => {
          problem = ERRORS[e.error] ?? GENERIC;
        }),
        // Comes last, after an error too. Some phones end without a word and without an error.
        speech.addListener('end', () => {
          subs.current.forEach((s) => s.remove());
          subs.current = [];
          if (!heard) {
            buzz('info');
            return fail(problem ?? MISSED);
          }
          setPhase('idle');
          setLevel(0);
          latest.current(heard);
        }),
      ];
      speech.start({
        lang: 'en-IN',
        interimResults: true,
        continuous: false,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 120 },
      });
    } catch {
      drop();
      if (mounted.current) fail(GENERIC);
    }
  }, [drop]);

  const stop = useCallback(() => speech?.stop(), []);
  /** For closing while Android still asks for the permission. */
  const close = useCallback(() => {
    attempt.current++;
    cancel();
  }, [cancel]);

  return { phase, text, error, level, start, stop, close };
}
