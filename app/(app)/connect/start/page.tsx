'use client';

// The hop between a Connect tap and Meta's sign-in (see src/utils/keepInBrowser.util.ts):
// this page moves on to Meta by itself, without a tap, so the phone keeps Facebook's sign-in
// in the browser instead of handing it to the Facebook app.

import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

const PINK = '#CD1B78';
const API = (process.env.NEXT_PUBLIC_URI_API_BASE_URL || 'http://localhost:9003').replace(/\/$/, '');

// Only our own connect endpoints: never a redirect to anywhere a link says.
function safeTarget(to: string | null): string | null {
  if (!to) return null;
  return to.startsWith(`${API}/social-media/connect/`) ? to : null;
}

function StartConnect() {
  const target = safeTarget(useSearchParams().get('to'));
  const [slow, setSlow] = useState(false);
  const name = target?.includes('/instagram-direct/') ? 'Instagram' : 'Facebook';

  useEffect(() => {
    if (!target) return;
    // After the page has settled, so the move isn't tied to the tap that brought them here.
    const go = setTimeout(() => window.location.replace(target), 400);
    const late = setTimeout(() => setSlow(true), 6000);
    return () => {
      clearTimeout(go);
      clearTimeout(late);
    };
  }, [target]);

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: '#FAFAFA',
        p: 2,
      }}
    >
      <Box
        sx={{
          width: '100%',
          maxWidth: 420,
          bgcolor: '#fff',
          borderRadius: 3,
          border: '1px solid #EEE',
          p: 3,
          textAlign: 'center',
        }}
      >
        {target ? (
          <>
            <CircularProgress size={24} sx={{ color: PINK }} />
            <Typography sx={{ fontSize: 15, fontWeight: 600, mt: 1.5 }}>Opening {name} sign-in…</Typography>
            {slow ? (
              <Button
                href={target}
                variant="contained"
                sx={{ mt: 2, bgcolor: PINK, textTransform: 'none', fontWeight: 600, '&:hover': { bgcolor: '#B0166A' } }}
              >
                Continue to {name}
              </Button>
            ) : null}
          </>
        ) : (
          <Typography sx={{ fontSize: 14 }}>
            This link isn&apos;t valid. Go back to Uri Social and press Connect again.
          </Typography>
        )}
      </Box>
    </Box>
  );
}

export default function ConnectStartPage() {
  return (
    <Suspense>
      <StartConnect />
    </Suspense>
  );
}
