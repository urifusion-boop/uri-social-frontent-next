'use client';

import { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { MdInfoOutline } from 'react-icons/md';
import { checkReferencePhoto, type ReferencePhotoNote } from '@/src/utils/referencePhotoCheck';

// Each photo is looked at once, however often the list re-renders.
const seen = new Map<string, Promise<ReferencePhotoNote | null>>();

function noteFor(dataUrl: string): Promise<ReferencePhotoNote | null> {
  if (!seen.has(dataUrl)) seen.set(dataUrl, checkReferencePhoto(dataUrl));
  return seen.get(dataUrl)!;
}

/**
 * A short tip under the reference photos when one will give weaker product labels: a screenshot or
 * collage of several products, or a small photo. It never blocks anything.
 */
export default function ReferencePhotoNotes({ images }: { images: { dataUrl: string }[] }) {
  const [notes, setNotes] = useState<(ReferencePhotoNote | null)[]>([]);
  const key = images.map((img) => img.dataUrl.length + img.dataUrl.slice(-24)).join('|');

  useEffect(() => {
    let live = true;
    Promise.all(images.map((img) => noteFor(img.dataUrl))).then((found) => {
      if (live) setNotes(found);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const shown = notes.map((note, i) => ({ note, i })).filter((x) => x.note);
  if (shown.length === 0) return null;

  return (
    <Box
      sx={{
        display: 'flex',
        gap: 1,
        alignItems: 'flex-start',
        background: '#FFF7EC',
        border: '1px solid #F6DFB8',
        borderRadius: '10px',
        px: 1.5,
        py: 1.1,
        mb: 1.5,
      }}
    >
      <Box sx={{ color: '#B26A00', flexShrink: 0, mt: '1px', display: 'flex' }}>
        <MdInfoOutline size={16} />
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        {shown.map(({ note, i }) => (
          <Typography key={i} fontSize="12px" color="#7A4B00" lineHeight={1.5}>
            {images.length > 1 && <strong>Photo {i + 1}: </strong>}
            {note!.text}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}
