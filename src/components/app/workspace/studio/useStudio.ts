'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  studioProblem,
  VideoStudioService,
  type StudioClip,
  type StudioClipRequest,
  type StudioMode,
  type StudioProblem,
  type StudioQuote,
} from '@/src/api/VideoStudioService';

const POLL_MS = 8000;

/** The price for the button. Null while it is being read, or when it can't be: the server checks again anyway. */
export function useQuote(mode: StudioMode, seconds: number): StudioQuote | null {
  const [quote, setQuote] = useState<{ for: string; quote: StudioQuote } | null>(null);
  const key = `${mode}:${seconds}`;
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      VideoStudioService.quote(mode, seconds)
        .then((q) => alive && setQuote({ for: `${mode}:${seconds}`, quote: q }))
        .catch(() => alive && setQuote(null));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [mode, seconds]);
  // Never show the last choice's price against a new choice.
  return quote?.for === key ? quote.quote : null;
}

/** Recent clips, refreshed while any is still being made. */
export function useClips() {
  const [clips, setClips] = useState<StudioClip[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const refresh = useCallback(async () => {
    try {
      setClips(await VideoStudioService.clips());
      setState('ready');
    } catch {
      setState((s) => (s === 'ready' ? s : 'failed'));
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);
  const making = clips.some((c) => c.status === 'making');
  useEffect(() => {
    if (!making) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [making, refresh]);
  const add = useCallback(
    (clip: StudioClip) => setClips((all) => [clip, ...all.filter((c) => c.job_id !== clip.job_id)]),
    []
  );
  return { clips, state, refresh, add };
}

/** Start a clip. Sending the same request again after a dropped connection can never make or charge it twice. */
export function useMakeClip(onMade: (clip: StudioClip) => void) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<StudioProblem | null>(null);
  const attempt = useRef({ request: '', key: '' });
  const make = async (request: StudioClipRequest): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setProblem(null);
    const text = JSON.stringify(request);
    if (attempt.current.request !== text) attempt.current = { request: text, key: crypto.randomUUID() };
    try {
      onMade(await VideoStudioService.makeClip(request, attempt.current.key));
      attempt.current = { request: '', key: '' };
      return true;
    } catch (e) {
      setProblem(studioProblem(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { make, busy, problem, setProblem };
}

export const wordsThatFit = (seconds: number, perSecond: number) => Math.max(1, Math.floor((seconds - 1) * perSecond));
export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
