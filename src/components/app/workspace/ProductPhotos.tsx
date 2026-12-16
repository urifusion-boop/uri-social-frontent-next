'use client';

// Product photos in a chat reply. Most come from the catalog: the business adds them to an item
// (Catalog → item → Photos), and the team or Jane send them from there. The team can also send a photo
// from their own device. Three pieces:
// - ProductPhotoPicker: the paperclip's popover, to find an item and pick its photos, or upload one;
// - PickedPhotos: the photos waiting to go with the next reply, each removable;
// - SuggestedPhotos: the photos Jane chose for her suggested reply.

import { useEffect, useRef, useState } from 'react';
import { InboxService, type CatalogPictureItem, type PickedPicture } from '@/src/api/InboxService';

const FONT = "'Urbanist', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
export const MAX_PHOTOS = 3;

const thumb = (side: number): React.CSSProperties => ({
  width: side,
  height: side,
  objectFit: 'cover',
  borderRadius: 8,
  display: 'block',
  background: 'rgba(0,0,0,.05)',
});

export const photoKey = (p: PickedPicture) => (p.upload_id ? `up:${p.upload_id}` : `${p.item_id}:${p.index}`);

export function ProductPhotoPicker({
  conversationId,
  picked,
  onChange,
  onClose,
}: {
  conversationId: string;
  picked: PickedPicture[];
  onChange: (next: PickedPicture[]) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInput = useRef<HTMLInputElement | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      setUploadError('Use a JPG, PNG or WEBP photo.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('That photo is over 10 MB. Pick a smaller one.');
      return;
    }
    setUploading(true);
    try {
      const photo = await InboxService.uploadTeamPhoto(conversationId, file);
      onChange([...picked, photo].slice(0, MAX_PHOTOS));
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setUploadError(typeof detail === 'string' ? detail : "Couldn't upload that photo. Try again.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };
  const [items, setItems] = useState<CatalogPictureItem[] | null>(null);
  const [error, setError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () => {
        InboxService.listCatalogPictures(q.trim())
          .then((rows) => {
            setItems(rows);
            setError('');
          })
          .catch(() => setError("Couldn't load your catalog photos."));
      },
      q ? 250 : 0
    );
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q]);

  const isPicked = (itemId: string, index: number) => picked.some((p) => p.item_id === itemId && p.index === index);
  const toggle = (item: CatalogPictureItem, index: number) => {
    if (isPicked(item.item_id, index)) {
      onChange(picked.filter((p) => !(p.item_id === item.item_id && p.index === index)));
    } else if (picked.length < MAX_PHOTOS) {
      onChange([...picked, { item_id: item.item_id, index, url: item.pictures[index], name: item.name }]);
    }
  };

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 998 }} />
      <div
        role="dialog"
        aria-label="Send a product photo"
        style={{
          position: 'absolute',
          bottom: 40,
          left: 0,
          zIndex: 999,
          width: 340,
          maxWidth: 'calc(100vw - 32px)',
          background: '#fff',
          borderRadius: 12,
          boxShadow: '0 10px 30px rgba(0,0,0,.16)',
          border: '1px solid rgba(0,0,0,.08)',
          padding: 12,
          fontFamily: FONT,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 800, color: '#1a1a1a' }}>Send a photo</div>
        <div style={{ fontSize: 11.5, color: '#888', marginTop: 2, marginBottom: 8 }}>
          {`Up to ${MAX_PHOTOS} photos per reply. Catalog photos go with the item's name and price.`}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          style={{ display: 'none' }}
          onChange={(e) => upload(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading || picked.length >= MAX_PHOTOS}
          style={{
            width: '100%',
            padding: '7px 10px',
            marginBottom: 8,
            borderRadius: 8,
            border: '1px dashed rgba(173,20,87,.5)',
            background: 'rgba(173,20,87,.04)',
            color: '#AD1457',
            fontSize: 12.5,
            fontWeight: 700,
            fontFamily: FONT,
            cursor: uploading || picked.length >= MAX_PHOTOS ? 'not-allowed' : 'pointer',
            opacity: picked.length >= MAX_PHOTOS ? 0.5 : 1,
          }}
        >
          {uploading ? 'Uploading…' : 'Upload from this device'}
        </button>
        {uploadError && <div style={{ fontSize: 12, color: '#8E1338', marginBottom: 8 }}>{uploadError}</div>}
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search your catalog…"
          aria-label="Search your catalog"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '7px 10px',
            borderRadius: 8,
            border: '1px solid rgba(0,0,0,.14)',
            fontSize: 12.5,
            fontFamily: FONT,
            outline: 'none',
          }}
        />
        <div style={{ maxHeight: 300, overflowY: 'auto', marginTop: 8 }}>
          {error && <div style={{ fontSize: 12, color: '#8E1338', padding: '8px 2px' }}>{error}</div>}
          {!error && items === null && <div style={{ fontSize: 12, color: '#999', padding: '8px 2px' }}>Loading…</div>}
          {!error && items?.length === 0 && (
            <div style={{ fontSize: 12, color: '#777', padding: '8px 2px', lineHeight: 1.5 }}>
              {q
                ? 'No catalog item with photos matches that.'
                : 'No photos in your catalog yet. Add them under Messaging → Catalog → an item → Photos.'}
            </div>
          )}
          {items?.map((item) => (
            <div key={item.item_id} style={{ padding: '6px 2px', borderTop: '1px solid rgba(0,0,0,.05)' }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#333' }}>{item.caption}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {item.pictures.map((url, i) => {
                  const on = isPicked(item.item_id, i);
                  const full = !on && picked.length >= MAX_PHOTOS;
                  return (
                    <button
                      key={url + i}
                      type="button"
                      onClick={() => toggle(item, i)}
                      disabled={full}
                      aria-pressed={on}
                      aria-label={`${on ? 'Remove' : 'Add'} photo ${i + 1} of ${item.name}`}
                      title={full ? `Up to ${MAX_PHOTOS} photos per reply` : i === 0 ? 'Main photo' : undefined}
                      style={{
                        padding: 0,
                        border: on ? '2px solid #AD1457' : '2px solid transparent',
                        borderRadius: 10,
                        background: 'transparent',
                        cursor: full ? 'not-allowed' : 'pointer',
                        opacity: full ? 0.45 : 1,
                        position: 'relative',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" style={thumb(56)} />
                      {on && (
                        <span
                          style={{
                            position: 'absolute',
                            top: 3,
                            right: 3,
                            width: 16,
                            height: 16,
                            borderRadius: 8,
                            background: '#AD1457',
                            color: '#fff',
                            fontSize: 11,
                            lineHeight: '16px',
                            textAlign: 'center',
                            fontWeight: 800,
                          }}
                        >
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '6px 14px',
              borderRadius: 8,
              border: 'none',
              background: '#AD1457',
              color: '#fff',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: FONT,
            }}
          >
            Done
          </button>
        </div>
      </div>
    </>
  );
}

export function PickedPhotos({ picked, onRemove }: { picked: PickedPicture[]; onRemove: (p: PickedPicture) => void }) {
  if (!picked.length) return null;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8, fontFamily: FONT }}>
      {picked.map((p) => (
        <div
          key={photoKey(p)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 6px 4px 4px',
            borderRadius: 10,
            background: '#fff',
            border: '1px solid rgba(0,0,0,.1)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt="" style={thumb(32)} />
          <span
            style={{
              fontSize: 12,
              color: '#333',
              maxWidth: 140,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {p.name}
          </span>
          <button
            type="button"
            onClick={() => onRemove(p)}
            aria-label={`Don't send the photo of ${p.name}`}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#999',
              cursor: 'pointer',
              fontSize: 14,
              lineHeight: 1,
              padding: '0 2px',
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function SuggestedPhotos({ pictures }: { pictures: { url: string; name: string }[] }) {
  if (!pictures.length) return null;
  return (
    <div style={{ marginBottom: 8, fontFamily: FONT }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: '#555', marginBottom: 6 }}>
        {pictures.length === 1 ? 'Sends this photo from your catalog:' : 'Sends these photos from your catalog:'}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {pictures.map((p, i) => (
          <div key={p.url + i} style={{ width: 64 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.name} style={thumb(64)} />
            <div
              style={{
                fontSize: 10.5,
                color: '#777',
                marginTop: 3,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {p.name}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
