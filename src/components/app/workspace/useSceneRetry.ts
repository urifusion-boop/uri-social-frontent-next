import { useCallback, useEffect, useRef, useState } from 'react';
import { SocialMediaAgentService, type VideoJob } from '@/src/api/SocialMediaAgentService';
import { useAuth } from '@/src/providers/AuthProvider';

const POLL_MS = 8000;

/** What a refusal from the server says, written for the customer (not enough credits, scene already redone...). */
function refusal(e: unknown): string {
  const data = (e as { response?: { data?: { responseMessage?: unknown; detail?: unknown } } } | null)?.response?.data;
  if (typeof data?.responseMessage === 'string' && data.responseMessage) return data.responseMessage;
  if (typeof data?.detail === 'string' && data.detail) return data.detail;
  return 'Could not start that scene again. Please try again.';
}

/**
 * Make ONE failed scene of a finished video again, without redoing the scenes that worked.
 *
 * The server runs it as a one-scene job (charged for that scene alone, returned if it fails again) and, when it
 * lands, puts the new clip in the failed one's place. Until then the clip says `retrying`, and this keeps polling
 * the video so the new clip appears by itself.
 */
export function useSceneRetry({
  videoJob,
  setVideoJob,
  outcome,
  voice,
  onJob,
}: {
  videoJob: VideoJob | null;
  setVideoJob: (job: VideoJob) => void;
  outcome: string;
  voice: string;
  /** Called with every refreshed job, so the page can keep what it saves in step. */
  onJob?: (job: VideoJob) => void;
}) {
  const { refreshCreditBalance } = useAuth();
  const [retryError, setRetryError] = useState('');
  const [prices, setPrices] = useState<Record<number, number>>({});
  const onJobRef = useRef(onJob);
  onJobRef.current = onJob;

  const jobId = videoJob?.job_id;
  const finished = videoJob?.status === 'complete' || videoJob?.status === 'failed';
  const anyRetrying = !!videoJob?.clips?.some((c) => c.retrying);

  // The price of redoing each failed scene (from the same server calculation the charge uses), so it is shown
  // before the click. No entry means video is not charged, or the price could not be fetched.
  const failedKey = (videoJob?.clips ?? [])
    .filter((c) => !c.video_url && c.error && !c.pending && !c.retrying)
    .map((c) => `${c.scene_number}:${c.duration_seconds}`)
    .join(',');
  useEffect(() => {
    if (!finished || !failedKey) return;
    let alive = true;
    failedKey.split(',').forEach((entry) => {
      const [scene, seconds] = entry.split(':').map(Number);
      SocialMediaAgentService.getVideoQuote({
        storyboard: { scenes: [{ scene_number: scene, duration_seconds: seconds }] },
        outcome,
        ...(outcome === 'talking_dialogue' ? { avatar_voice: voice } : {}),
      })
        .then((res) => {
          const q = res.status ? res.responseData : null;
          if (alive && q?.billing === 'on' && typeof q.credits_required === 'number') {
            setPrices((p) => ({ ...p, [scene]: q.credits_required as number }));
          }
        })
        .catch(() => {
          /* no price to show is better than a wrong one */
        });
    });
    return () => {
      alive = false;
    };
  }, [finished, failedKey, outcome, voice]);

  // Keep looking while a scene is being made again: the page's own polling stops once the video is complete.
  useEffect(() => {
    if (!jobId || !anyRetrying || !finished) return;
    const timer = setInterval(async () => {
      try {
        const res = await SocialMediaAgentService.getVideoJob(jobId);
        if (res.status && res.responseData) {
          setVideoJob(res.responseData);
          onJobRef.current?.(res.responseData);
          if (!res.responseData.clips?.some((c) => c.retrying)) void refreshCreditBalance();
        }
      } catch {
        /* keep polling */
      }
    }, POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, anyRetrying, finished]);

  const retryScene = useCallback(
    async (sceneNumber: number) => {
      if (!videoJob) return;
      setRetryError('');
      // A fresh key per deliberate click: a double click or a retry after a dropped connection is not charged twice.
      const key =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      try {
        const res = await SocialMediaAgentService.retryVideoScene(videoJob.job_id, sceneNumber, key);
        if (!res.status) {
          setRetryError(res.responseMessage || 'Could not start that scene again.');
          return;
        }
        const next: VideoJob = {
          ...videoJob,
          clips: videoJob.clips.map((c) => (c.scene_number === sceneNumber ? { ...c, retrying: true } : c)),
        };
        setVideoJob(next);
        onJobRef.current?.(next);
        void refreshCreditBalance(); // the header balance drops straight away
      } catch (e) {
        setRetryError(refusal(e));
        void refreshCreditBalance();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [videoJob]
  );

  return { retryScene, retryError, retryPrices: prices, anyRetrying };
}
