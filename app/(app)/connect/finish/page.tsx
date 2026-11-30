'use client';

// Finishes a Facebook or Instagram connect when Meta sent the person back into a browser
// where they aren't signed in to Uri Social — typically Facebook's own browser, after its
// sign-in handed off to the Facebook app. The ticket taken before leaving (see
// src/utils/metaConnect.util.ts) tells the backend whose account this is, so the Pages can
// be picked and connected here without signing in. Plain fetch, not the app's HTTP client:
// that one treats any 401 as "signed out" and goes to the login page.

import { Box, Button, Checkbox, CircularProgress, Typography } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { MdCheckCircle, MdError } from 'react-icons/md';

const PINK = '#CD1B78';
const API = (process.env.NEXT_PUBLIC_URI_API_BASE_URL || 'http://localhost:9003').replace(/\/$/, '');

type Choice = { id: string; title: string; subtitle?: string; picture?: string };
type Pending = {
  // Facebook / Instagram: page_id, page_name… ; Facebook Ads: id, name, picture
  pages?: {
    page_id?: string;
    page_name?: string;
    profile_picture_url?: string;
    id?: string;
    name?: string;
    picture?: string;
  }[];
  candidates?: { ig_user_id: string; username?: string; page_name?: string; profile_picture_url?: string }[];
};
type View =
  | { kind: 'loading' }
  | { kind: 'pick'; choices: Choice[] }
  | { kind: 'done'; names: string[] }
  | { kind: 'problem'; message: string };

async function call(path: string, body?: unknown): Promise<{ ok: boolean; data: Pending | null; message: string }> {
  try {
    const res = await fetch(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    const ok = res.ok && json?.status !== false;
    const message = (typeof json?.detail === 'string' && json.detail) || json?.responseMessage || '';
    // The ads endpoints answer with the data itself, the others inside responseData.
    return { ok, data: json?.responseData ?? json, message };
  } catch {
    return { ok: false, data: null, message: "We couldn't reach Uri Social. Check your connection and try again." };
  }
}

const GO_BACK =
  'Go back to Uri Social in the browser where you are signed in, open Connected Accounts and press Connect again.';

function FinishConnect() {
  const params = useSearchParams();
  const connected = params.get('connected') ?? '';
  const token = params.get('token') ?? '';
  const platform = connected.startsWith('instagram') ? 'Instagram' : 'Facebook';
  // Facebook Ads connects one Page at a time.
  const ads = connected === 'facebook_ads_pick';

  const [view, setView] = useState<View>({ kind: 'loading' });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      if (connected === 'false') {
        setView({ kind: 'problem', message: `${params.get('error') || `${platform} wasn't connected.`} ${GO_BACK}` });
        return;
      }
      if (connected === 'instagram_direct') {
        setView(
          params.get('finished') === '1'
            ? { kind: 'done', names: [`@${params.get('username') ?? ''}`] }
            : { kind: 'problem', message: `Instagram isn't connected yet. ${GO_BACK}` }
        );
        return;
      }
      if (connected === 'facebook_ads') {
        setView(
          params.get('finished') === '1'
            ? { kind: 'done', names: [params.get('page_name') ?? 'Your Page'] }
            : { kind: 'problem', message: `Facebook isn't connected for ads yet. ${GO_BACK}` }
        );
        return;
      }
      if (!token || !['facebook_pending', 'instagram_pending', 'facebook_ads_pick'].includes(connected)) {
        setView({ kind: 'problem', message: `${platform} isn't connected yet. ${GO_BACK}` });
        return;
      }
      const fb = connected === 'facebook_pending';
      const r = await call(
        ads
          ? `/social-media/connect/facebook-ads/choices/${encodeURIComponent(token)}`
          : `/social-media/connect/${fb ? 'facebook' : 'instagram'}-direct/pending/${encodeURIComponent(token)}`
      );
      if (!r.ok) {
        const signInNeeded = r.message.startsWith('Sign in');
        setView({
          kind: 'problem',
          message: signInNeeded
            ? `It couldn't be finished in this browser. ${GO_BACK}`
            : r.message || `This connection has expired. ${GO_BACK}`,
        });
        return;
      }
      const choices: Choice[] =
        fb || ads
          ? (r.data?.pages ?? []).map((p) => ({
              id: (ads ? p.id : p.page_id) ?? '',
              title: (ads ? p.name : p.page_name) || 'Facebook Page',
              picture: ads ? p.picture : p.profile_picture_url,
            }))
          : (r.data?.candidates ?? []).map((c) => ({
              id: c.ig_user_id,
              title: c.username ? `@${c.username}` : 'Instagram account',
              subtitle: c.page_name,
              picture: c.profile_picture_url,
            }));
      setPicked(new Set(choices.length === 1 ? [choices[0].id] : []));
      setView({ kind: 'pick', choices });
    })();
  }, [connected, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async (choices: Choice[]) => {
    const fb = connected === 'facebook_pending';
    const ids = Array.from(picked);
    setSaving(true);
    const r = ads
      ? await call('/social-media/connect/facebook-ads/finish', { token, page_id: ids[0] })
      : await call(
          `/social-media/connect/${fb ? 'facebook' : 'instagram'}-direct/finish`,
          fb ? { token, page_ids: ids } : { token, ig_user_ids: ids }
        );
    setSaving(false);
    if (!r.ok) {
      // No ticket (a Connect pressed before this page existed): it can only be finished signed in.
      const signInNeeded = !r.message || r.message.startsWith('Sign in');
      setView({
        kind: 'problem',
        message: signInNeeded ? `It couldn't be finished in this browser. ${GO_BACK}` : r.message,
      });
      return;
    }
    setView({ kind: 'done', names: choices.filter((c) => picked.has(c.id)).map((c) => c.title) });
  };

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
      <Box sx={{ width: '100%', maxWidth: 420, bgcolor: '#fff', borderRadius: 3, border: '1px solid #EEE', p: 3 }}>
        {view.kind === 'loading' && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CircularProgress size={20} sx={{ color: PINK }} />
            <Typography sx={{ fontSize: 14 }}>Finishing your {platform} connection…</Typography>
          </Box>
        )}

        {view.kind === 'pick' && (
          <>
            <Typography sx={{ fontSize: 17, fontWeight: 700, mb: 0.5 }}>
              {ads
                ? 'Choose the Page to advertise from'
                : `Choose the ${platform === 'Facebook' ? 'Page(s)' : 'account(s)'} to connect`}
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#666', mb: 2 }}>
              {ads
                ? 'Uri Social will run your ads from this Page.'
                : 'Uri Social will post and reply for the ones you tick.'}
            </Typography>
            {view.choices.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: '#666' }}>
                Facebook didn&apos;t share any {platform === 'Facebook' ? 'Pages' : 'accounts'}. {GO_BACK}
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
                {view.choices.map((c) => (
                  <Box
                    key={c.id}
                    component="label"
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      p: 1.25,
                      border: '1px solid #EEE',
                      borderRadius: 2,
                      cursor: 'pointer',
                    }}
                  >
                    <Checkbox
                      size="small"
                      checked={picked.has(c.id)}
                      onChange={() =>
                        setPicked((prev) => {
                          if (ads) return new Set(prev.has(c.id) ? [] : [c.id]);
                          const next = new Set(prev);
                          if (next.has(c.id)) next.delete(c.id);
                          else next.add(c.id);
                          return next;
                        })
                      }
                      sx={{ p: 0, '&.Mui-checked': { color: PINK } }}
                    />
                    {c.picture ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.picture} alt="" width={32} height={32} style={{ borderRadius: '50%' }} />
                    ) : null}
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: 14, fontWeight: 600 }} noWrap>
                        {c.title}
                      </Typography>
                      {c.subtitle ? (
                        <Typography sx={{ fontSize: 12, color: '#888' }} noWrap>
                          {c.subtitle}
                        </Typography>
                      ) : null}
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
            <Button
              fullWidth
              variant="contained"
              disabled={saving || picked.size === 0}
              onClick={() => connect(view.choices)}
              sx={{ bgcolor: PINK, textTransform: 'none', fontWeight: 600, '&:hover': { bgcolor: '#B0166A' } }}
            >
              {saving ? 'Connecting…' : 'Connect'}
            </Button>
          </>
        )}

        {view.kind === 'done' && (
          <Box sx={{ textAlign: 'center' }}>
            <Box sx={{ display: 'flex', justifyContent: 'center' }}>
              <MdCheckCircle size={40} color="#2E7D32" />
            </Box>
            <Typography sx={{ fontSize: 17, fontWeight: 700, mt: 1 }}>{platform} is connected</Typography>
            <Typography sx={{ fontSize: 14, mt: 0.5 }}>{view.names.join(', ')}</Typography>
            <Typography sx={{ fontSize: 13, color: '#666', mt: 1.5 }}>
              You can close this window and go back to Uri Social. It shows under Connected Accounts.
            </Typography>
          </Box>
        )}

        {view.kind === 'problem' && (
          <Box sx={{ textAlign: 'center' }}>
            <Box sx={{ display: 'flex', justifyContent: 'center' }}>
              <MdError size={40} color="#C62828" />
            </Box>
            <Typography sx={{ fontSize: 17, fontWeight: 700, mt: 1 }}>{platform} isn&apos;t connected</Typography>
            <Typography sx={{ fontSize: 13, color: '#555', mt: 1 }}>{view.message}</Typography>
          </Box>
        )}
      </Box>
    </Box>
  );
}

export default function ConnectFinishPage() {
  return (
    <Suspense>
      <FinishConnect />
    </Suspense>
  );
}
