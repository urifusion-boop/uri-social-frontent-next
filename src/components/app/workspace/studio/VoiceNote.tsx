'use client';

import { Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { studioProblem, VideoStudioService, type StudioProblem } from '@/src/api/VideoStudioService';
import css from './studio.module.css';
import { QuietButton } from './ui';

const MAX_MS = 2 * 60 * 1000;

/** Say it instead of typing it: records, then hands back the words. Hidden where the browser cannot record. */
export default function VoiceNote({
  onText,
  onProblem,
}: {
  onText: (text: string) => void;
  onProblem: (problem: StudioProblem | null) => void;
}) {
  const [state, setState] = useState<'idle' | 'recording' | 'working'>('idle');
  const [supported, setSupported] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    setSupported(typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    return () => {
      // Leaving the screen stops the microphone; the recording is not sent.
      alive.current = false;
      if (recorder.current?.state === 'recording') recorder.current.stop();
    };
  }, []);

  const start = async () => {
    onProblem(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onProblem({
        message: 'We could not use your microphone. Please allow it in your browser, or type instead.',
        needsCredits: false,
      });
      return;
    }
    if (!alive.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const timer = setTimeout(() => rec.state === 'recording' && rec.stop(), MAX_MS);
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      if (!alive.current) return;
      setState('working');
      try {
        const { text } = await VideoStudioService.transcribe(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
        if (alive.current) onText(text);
      } catch (e) {
        if (alive.current) onProblem(studioProblem(e));
      }
      if (alive.current) setState('idle');
    };
    recorder.current = rec;
    rec.start();
    setState('recording');
  };

  if (!supported) return null;
  const recording = state === 'recording';
  return (
    <QuietButton
      className={css.pill}
      aria-pressed={recording}
      disabled={state === 'working'}
      onClick={() => (recording ? recorder.current?.stop() : start())}
    >
      {recording ? <Square size={14} aria-hidden /> : <Mic size={16} aria-hidden />}
      {recording ? 'Stop and use' : state === 'working' ? 'Writing it down…' : 'Voice note'}
    </QuietButton>
  );
}
