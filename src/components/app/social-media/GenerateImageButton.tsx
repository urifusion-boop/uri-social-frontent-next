'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { MdImage } from 'react-icons/md';
import { ContentDraft, SocialMediaAgentService } from '@/src/api/SocialMediaAgentService';
import { ToastService } from '@/src/utils/toast.util';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import { isImagePending } from './GeneratedContentCard';

const POLL_MS = 5000;
const MAX_POLLS = 60; // five minutes

/** A post made as text only, which can still be given its image. */
export function canGenerateImage(draft: ContentDraft): boolean {
  return (
    !draft.has_image &&
    !draft.image_failed &&
    !draft.image_url &&
    !draft.video_url &&
    !draft.auto_generated &&
    draft.content_source !== 'user_uploaded' &&
    !['published', 'confirming'].includes(draft.status ?? '') &&
    !(draft.slides ?? []).some((s) => s.image_url)
  );
}

/** Shows an image in an open post as soon as it's ready, without touching text being edited. */
export function useImageArrival(
  draft: ContentDraft,
  setDraft: React.Dispatch<React.SetStateAction<ContentDraft>>,
  onArrived: () => void
) {
  const id = draft.draft_id ?? draft.id ?? '';
  const pending = !!draft.has_image && isImagePending(draft);
  const arrived = useRef(onArrived);
  useEffect(() => {
    arrived.current = onArrived;
  }, [onArrived]);

  useEffect(() => {
    if (!pending || !id) return;
    let cancelled = false;
    let polls = 0;
    const timer = setInterval(async () => {
      polls += 1;
      if (polls >= MAX_POLLS) clearInterval(timer);
      try {
        const fresh = (await SocialMediaAgentService.getDraft(id)).responseData;
        if (cancelled || !fresh) return;
        setDraft((prev) => ({
          ...prev,
          image_url: fresh.image_url,
          image_version: fresh.image_version,
          image_failed: fresh.image_failed,
          image_specs: fresh.image_specs ?? prev.image_specs,
          logo_placement: fresh.logo_placement,
          slides: prev.slides?.map((s, i) => {
            const f = fresh.slides?.[i];
            return f
              ? {
                  ...s,
                  image_url: f.image_url,
                  image_version: f.image_version,
                  image_failed: f.image_failed,
                  logo_placement: f.logo_placement,
                }
              : s;
          }),
        }));
        if (!isImagePending({ ...fresh, has_image: true })) arrived.current();
      } catch {
        // A missed check is fine; the next one picks it up.
      }
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pending, id, setDraft]);
}

interface GenerateImageButtonProps {
  draft: ContentDraft;
  /** On the post view's dark image panel. */
  dark?: boolean;
  onStarted: () => void;
}

/** Sits where "No image" shows on a text-only post. */
export default function GenerateImageButton({ draft, dark = false, onStarted }: GenerateImageButtonProps) {
  const [starting, setStarting] = useState(false);
  const slides = draft.post_type === 'carousel' ? (draft.slides?.length ?? 0) : 0;

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setStarting(true);
    try {
      const res = await SocialMediaAgentService.generateFirstImage(draft.draft_id ?? draft.id ?? '');
      if (!res.status) throw new Error(res.responseMessage);
      onStarted();
    } catch (error: unknown) {
      const detail = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      ToastService.showToast(detail || "Couldn't start the image. Please try again.", ToastTypeEnum.Error);
    } finally {
      setStarting(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, px: 2, textAlign: 'center' }}>
      <Typography fontSize="13px" color={dark ? '#D1D5DB' : '#6B7280'}>
        This post has no image yet
      </Typography>
      <Button
        size="small"
        data-testid="generate-image"
        disabled={starting}
        onClick={handleClick}
        startIcon={<MdImage size={16} />}
        sx={{
          textTransform: 'none',
          fontWeight: 700,
          fontSize: '13px',
          color: '#fff',
          background: 'linear-gradient(135deg, #CD1B78 0%, #A01560 100%)',
          borderRadius: '8px',
          px: 2,
          py: 0.75,
          '&:hover': { background: 'linear-gradient(135deg, #A01560 0%, #CD1B78 100%)' },
          '&.Mui-disabled': { color: '#fff', opacity: 0.6 },
        }}
      >
        {starting ? 'Starting…' : slides ? `Generate ${slides} images` : 'Generate image'}
      </Button>
      <Typography fontSize="11.5px" color="#9CA3AF">
        No extra credit
      </Typography>
    </Box>
  );
}
