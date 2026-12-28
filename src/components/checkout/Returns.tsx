import { useState } from 'react';
import { Checkout, CheckoutProblem, CheckoutService, MyReturn, ReturnRequest } from '@/src/api/CheckoutService';
import s from './checkout.module.css';

const MOST_PHOTOS = 4;

const STATE: Record<MyReturn['status'], (shop: string) => string> = {
  requested: (shop) => `Waiting for ${shop} to answer`,
  approved: () => 'Approved',
  rejected: () => 'Not accepted',
  received: (shop) => `${shop} has it and is checking it`,
  resolved: () => 'Return complete',
};

/** Asking to send something back, and the shop's answer. The shop decides; nothing here moves money. */
export function Returns({
  order,
  token,
  busy,
  errors,
  onReturn,
}: {
  order: Checkout;
  token: string;
  busy: boolean;
  errors: Record<string, string>;
  onReturn: (body: ReturnRequest) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [wants, setWants] = useState('');
  const [photos, setPhotos] = useState<{ id: string; src: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setPhotoError('');
    try {
      for (const file of Array.from(files).slice(0, MOST_PHOTOS - photos.length)) {
        const id = await CheckoutService.addPhoto(token, file);
        setPhotos((p) => [...p, { id, src: URL.createObjectURL(file) }]);
      }
    } catch (e) {
      setPhotoError(e instanceof CheckoutProblem ? e.message : 'That photo didn’t upload. Try again.');
    } finally {
      setUploading(false);
    }
  };

  const lines = order.lines.filter((l) => order.returnable[l.id] > 0);
  const line = lines.find((l) => l.id === picked) ?? (lines.length === 1 ? lines[0] : undefined);
  const most = line ? order.returnable[line.id] : 1;
  const count = Math.min(quantity, most);
  if (!lines.length && !order.my_returns.length) return null;

  const send = async () => {
    if (!line) return;
    if (await onReturn({ line_id: line.id, quantity: count, reason, note, wants, photos: photos.map((p) => p.id) })) {
      setOpen(false);
      setPicked('');
      setQuantity(1);
      setReason('');
      setNote('');
      setWants('');
      setPhotos([]);
    }
  };

  return (
    <section aria-label="Returns">
      <h2>Returns</h2>
      {order.my_returns.map((r) => (
        <div key={r.id} className={s.box}>
          <b>{r.item}</b>
          <small>
            {r.reason}
            {r.wants && `\n${r.wants === 'exchange' ? 'You asked for an exchange' : 'You asked for your money back'}`}
          </small>
          {!!r.photos?.length && (
            <div className={s.photos}>
              {r.photos.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt="Your photo" />
              ))}
            </div>
          )}
          <div style={{ marginTop: 4, fontWeight: 700 }}>{STATE[r.status](order.shop.name)}</div>
          {r.note && <small>{r.note}</small>}
          {r.status === 'approved' && !r.note && <small>{order.shop.name} will arrange it with you in the chat.</small>}
        </div>
      ))}
      {!!lines.length && !open && (
        <>
          {order.returns && <p className={s.mute}>{order.returns}</p>}
          <button type="button" className={s.second} onClick={() => setOpen(true)}>
            Return an item
          </button>
        </>
      )}
      {!!lines.length && open && (
        <div className={s.box} style={{ background: '#fff' }}>
          {lines.length > 1 && (
            <fieldset className={s.chips}>
              <legend>Which item?</legend>
              {lines.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={line?.id === l.id}
                  onClick={() => {
                    setPicked(l.id);
                    setQuantity(1);
                  }}
                >
                  {l.name}
                  {l.variant ? `, ${l.variant}` : ''}
                </button>
              ))}
            </fieldset>
          )}
          {lines.length === 1 && line && (
            <b>
              {line.name}
              {line.variant ? `, ${line.variant}` : ''}
            </b>
          )}
          {most > 1 && (
            <div style={{ marginBottom: 10 }}>
              <div className={s.qty} role="group" aria-label="How many">
                <button
                  type="button"
                  aria-label="One less"
                  disabled={count <= 1}
                  onClick={() => setQuantity(count - 1)}
                >
                  −
                </button>
                <span aria-live="polite">{count}</span>
                <button
                  type="button"
                  aria-label="One more"
                  disabled={count >= most}
                  onClick={() => setQuantity(count + 1)}
                >
                  +
                </button>
              </div>
            </div>
          )}
          <fieldset className={s.chips}>
            <legend>What’s wrong?</legend>
            {order.return_reasons.map((r) => (
              <button key={r.key} type="button" aria-pressed={reason === r.key} onClick={() => setReason(r.key)}>
                {r.label}
              </button>
            ))}
          </fieldset>
          <label className={s.field}>
            {reason === 'other' ? 'Tell the shop what’s wrong' : 'Anything to add? (optional)'}
            <input
              value={note}
              maxLength={200}
              aria-invalid={!!errors.note}
              onChange={(e) => setNote(e.target.value)}
            />
            {(errors.note || errors.quantity || errors.reason) && (
              <span className={s.bad} role="alert">
                {errors.note || errors.quantity || errors.reason}
              </span>
            )}
          </label>
          <div className={s.photos}>
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label="Remove this photo"
                onClick={() => setPhotos((all) => all.filter((x) => x.id !== p.id))}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt="" />
                <i aria-hidden="true">×</i>
              </button>
            ))}
            {photos.length < MOST_PHOTOS && (
              <label className={s.addPhoto}>
                {uploading ? 'Adding…' : photos.length ? 'Add another' : 'Add photos'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading || busy}
                  onChange={(e) => {
                    addPhotos(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
          {photoError && (
            <span className={s.bad} role="alert" style={{ marginBottom: 8 }}>
              {photoError}
            </span>
          )}
          <fieldset className={s.chips}>
            <legend>What would you like?</legend>
            {(
              [
                ['exchange', 'Exchange'],
                ['refund', 'Money back'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={wants === key}
                onClick={() => setWants(wants === key ? '' : key)}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <button type="button" className={s.cta} disabled={busy || uploading || !line || !reason} onClick={send}>
            {busy ? 'Sending…' : `Ask ${order.shop.name}`}
          </button>
          <button type="button" className={s.second} disabled={busy} onClick={() => setOpen(false)}>
            Never mind
          </button>
        </div>
      )}
    </section>
  );
}
