'use client';

import { useEffect, useState } from 'react';
import { OrdersService, type PickupHours as Hours } from '@/src/api/OrdersService';
import { Select } from './catalogUi';
import { Btn, Label, Muted, apiError } from './ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const CLOCK = Array.from({ length: 33 }, (_, i) => {
  const h = 6 + Math.floor(i / 2);
  const m = i % 2 ? '30' : '00';
  const value = `${String(h).padStart(2, '0')}:${m}`;
  return { value, label: `${h % 12 || 12}${m === '00' ? '' : ':30'}${h < 12 ? 'am' : 'pm'}` };
});

/** The days and hours customers can come for a pickup, so checkout can offer them a time. */
export default function PickupHours({ isMobile }: { isMobile: boolean }) {
  const [saved, setSaved] = useState<Hours | null>(null);
  const [draft, setDraft] = useState<Hours>({ days: [], from: '09:00', to: '18:00' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    OrdersService.pickupHours()
      .then((h) => {
        setSaved(h);
        setDraft(h);
      })
      .catch(() => {});
  }, []);
  if (!saved) return null;

  const edit = saved.can_edit !== false;
  const changed =
    JSON.stringify([draft.days, draft.from, draft.to]) !== JSON.stringify([saved.days, saved.from, saved.to]);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const h = await OrdersService.savePickupHours({ days: draft.days, from: draft.from, to: draft.to });
      setSaved(h);
      setDraft(h);
      setDone(true);
    } catch (e) {
      setError(apiError(e, "Couldn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const flip = (d: number) => {
    setDone(false);
    setDraft({ ...draft, days: draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d] });
  };

  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 }}>
      <Label>Pickup times</Label>
      <Muted style={{ marginTop: 3 }}>
        Customers who pick up choose when they’ll come, every 2 hours within these hours, from an hour ahead.
        {saved.days.length ? '' : ' No days chosen: they aren’t asked for a time.'}
      </Muted>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
        {DAYS.map((name, d) => (
          <button
            key={name}
            type="button"
            aria-pressed={draft.days.includes(d)}
            disabled={!edit}
            onClick={() => flip(d)}
            style={{
              height: 28,
              padding: '0 10px',
              borderRadius: 999,
              fontSize: 12,
              cursor: edit ? 'pointer' : 'default',
              border: `1px solid ${draft.days.includes(d) ? '#CD1B78' : '#E3DDE1'}`,
              background: draft.days.includes(d) ? '#FDF5F8' : '#fff',
              color: draft.days.includes(d) ? '#CD1B78' : '#5C5460',
              fontWeight: draft.days.includes(d) ? 600 : 400,
            }}
          >
            {name}
          </button>
        ))}
        <span style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, marginLeft: isMobile ? 0 : 6 }}>
          <span style={{ width: 92 }}>
            <Select value={draft.from} onChange={(from) => setDraft({ ...draft, from })} options={CLOCK} />
          </span>
          to
          <span style={{ width: 92 }}>
            <Select value={draft.to} onChange={(to) => setDraft({ ...draft, to })} options={CLOCK} />
          </span>
        </span>
        {edit && changed && (
          <Btn style={{ height: 30 }} disabled={busy} onClick={save}>
            {busy ? 'Saving…' : 'Save'}
          </Btn>
        )}
        {done && !changed && <span style={{ fontSize: 12, color: '#2E7D32' }}>Saved</span>}
      </div>
      {error && (
        <div role="alert" style={{ color: '#C62828', fontSize: 12.5, marginTop: 8 }}>
          {error}
        </div>
      )}
    </div>
  );
}
