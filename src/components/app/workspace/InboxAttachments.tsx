'use client';

import { useEffect, useState } from 'react';
import { FaFileAlt, FaDownload } from 'react-icons/fa';

export interface InboxAttachment {
  type: string; // image | sticker | video | audio | document
  mime_type: string;
  filename: string;
  size: number;
  url: string; // signed, short-lived; empty until the file is kept
  status: string; // stored | pending | too_large | unavailable
  description: string;
  /** set on a catalog photo the business sent */
  catalog_item_id?: string;
  /** what a customer's photo was recognised as in the catalog */
  catalog_match?: { item_id: string; name: string; verdict: 'same' | 'similar' | 'none' } | null;
}

function matchNote(m: NonNullable<InboxAttachment['catalog_match']>): { text: string; good: boolean } {
  if (m.verdict === 'same') return { text: `Matches your ${m.name}`, good: true };
  if (m.verdict === 'similar') return { text: `Similar to your ${m.name}`, good: true };
  return { text: 'Not in your catalog', good: false };
}

// The label WhatsApp messages carry for a file; dropped once the file itself is on screen.
const PLACEHOLDER = /^\[(Photo|Video|Voice note|Document|Sticker)\]\s*/;

export function withoutPlaceholder(text: string, attachments: InboxAttachment[] | undefined): string {
  return attachments && attachments.some((a) => NOUN[a.type]) ? text.replace(PLACEHOLDER, '') : text;
}

const NOUN: Record<string, string> = {
  image: 'photo',
  sticker: 'sticker',
  video: 'video',
  audio: 'voice note',
  document: 'document',
};

function sizeOf(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const note: React.CSSProperties = {
  fontSize: 12,
  color: '#777',
  fontStyle: 'italic',
  padding: '6px 0',
};

function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-label="Photo"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.82)',
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        cursor: 'zoom-out',
      }}
    >
      <img
        src={src}
        alt={alt}
        style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 10, boxShadow: '0 10px 40px rgba(0,0,0,.4)' }}
      />
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        style={{
          position: 'absolute',
          top: 16,
          right: 18,
          width: 34,
          height: 34,
          borderRadius: 999,
          border: 'none',
          background: 'rgba(255,255,255,.15)',
          color: '#fff',
          fontSize: 20,
          cursor: 'pointer',
        }}
      >
        ×
      </button>
    </div>
  );
}

function One({ a }: { a: InboxAttachment }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const noun = NOUN[a.type] || 'file';

  if (a.status === 'too_large')
    return <div style={note}>This {noun} is too large to show here. Open it on your phone.</div>;
  if (!a.url || broken) {
    if (a.status === 'pending') return <div style={note}>Loading {noun}…</div>;
    return <div style={note}>This {noun} couldn't be loaded.</div>;
  }

  if (a.type === 'image' || a.type === 'sticker') {
    const side = a.type === 'sticker' ? 120 : 240;
    return (
      <>
        <img
          src={a.url}
          alt={a.description || (a.catalog_item_id ? 'Product photo' : `Customer ${noun}`)}
          title={a.description ? `Jane sees: ${a.description}` : undefined}
          onClick={() => a.type === 'image' && setOpen(true)}
          onError={() => setBroken(true)}
          style={{
            display: 'block',
            maxWidth: side,
            maxHeight: side,
            width: 'auto',
            borderRadius: 10,
            cursor: a.type === 'image' ? 'zoom-in' : 'default',
            background: 'rgba(0,0,0,.04)',
          }}
        />
        {a.catalog_match && (
          <div
            title="Jane compared this photo with your catalog photos"
            style={{
              marginTop: 4,
              fontSize: 11,
              fontWeight: 600,
              color: matchNote(a.catalog_match).good ? '#2E7D32' : '#777',
            }}
          >
            {matchNote(a.catalog_match).text}
          </div>
        )}
        {open && <Lightbox src={a.url} alt={a.description || 'Customer photo'} onClose={() => setOpen(false)} />}
      </>
    );
  }
  if (a.type === 'video') {
    return (
      <video
        src={a.url}
        controls
        preload="metadata"
        onError={() => setBroken(true)}
        style={{ display: 'block', maxWidth: 260, maxHeight: 260, borderRadius: 10, background: '#000' }}
      />
    );
  }
  if (a.type === 'audio') {
    return <audio src={a.url} controls preload="metadata" style={{ display: 'block', width: 240, height: 36 }} />;
  }
  return (
    <a
      href={a.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 10px',
        borderRadius: 10,
        background: '#fff',
        border: '1px solid rgba(0,0,0,.08)',
        color: '#1a1a1a',
        textDecoration: 'none',
        maxWidth: 260,
      }}
    >
      <FaFileAlt style={{ color: '#C2185B', flexShrink: 0 }} size={18} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontSize: 12.5,
            fontWeight: 700,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {a.filename || 'Document'}
        </span>
        <span style={{ fontSize: 11, color: '#888' }}>{sizeOf(a.size) || 'Open'}</span>
      </span>
      <FaDownload style={{ color: '#999', flexShrink: 0 }} size={12} />
    </a>
  );
}

export default function InboxAttachments({ items }: { items?: InboxAttachment[] }) {
  // Shares, reels and story mentions are links to Instagram posts, not files.
  const files = (items || []).filter((a) => NOUN[a.type]);
  if (!files.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 4 }}>
      {files.map((a, i) => (
        <One key={i} a={a} />
      ))}
    </div>
  );
}
