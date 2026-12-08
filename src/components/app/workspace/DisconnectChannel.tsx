'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { FaCheckCircle, FaWhatsapp } from 'react-icons/fa';
import { InboxService, type WhatsAppNumber } from '@/src/api/InboxService';
import { ToastService } from '@/src/utils/toast.util';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import { ConfirmDialog, Modal } from './messaging/catalogUi';
import { Btn, Muted, apiError } from './messaging/ui';
import { MSG_INK, MSG_MUTED, MSG_PINK } from './messaging/MessagingHeader';

type Platform = 'instagram' | 'facebook' | 'whatsapp';

/** One numbered step in a guide, with the words to tap shown in bold. */
function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span
        aria-hidden
        style={{
          flex: 'none',
          width: 24,
          height: 24,
          borderRadius: 999,
          background: '#FCE4EC',
          color: MSG_PINK,
          fontSize: 12,
          fontWeight: 800,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {n}
      </span>
      <span style={{ fontSize: 13.5, lineHeight: 1.5, color: MSG_INK, paddingTop: 2 }}>{children}</span>
    </li>
  );
}

function Steps({ children }: { children: ReactNode }) {
  return (
    <ol
      style={{ listStyle: 'none', padding: 0, margin: '14px 0 0', display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      {children}
    </ol>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        marginTop: 16,
        background: '#F7F4F6',
        borderRadius: 12,
        padding: '10px 12px',
        fontSize: 12.5,
        lineHeight: 1.5,
        color: MSG_MUTED,
      }}
    >
      {children}
    </div>
  );
}

/**
 * What to do in the WhatsApp Business app once Onebox has let go of the number. Disconnecting here only
 * stops Onebox; Meta keeps the number linked to Uri Social until the owner removes it on their phone.
 */
function WhatsAppPhoneGuide({ number, onClose }: { number: WhatsAppNumber | null; onClose: () => void }) {
  const phone = number?.display_phone_number || 'your number';
  const sharedWithApp = number?.coexistence ?? true;
  return (
    <Modal title="Done in Uri Social. One last step on your phone" onClose={onClose} width={500}>
      <div
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          background: '#EEF8F2',
          color: '#1E7A45',
          borderRadius: 12,
          padding: '10px 12px',
          fontSize: 13,
          fontWeight: 600,
        }}
      >
        <FaCheckCircle style={{ flex: 'none' }} />
        <span>{phone} is disconnected from Onebox. Jane won&apos;t see or answer its messages any more.</span>
      </div>

      {sharedWithApp ? (
        <>
          <div style={{ marginTop: 16, fontSize: 14, fontWeight: 700, color: MSG_INK, display: 'flex', gap: 8 }}>
            <FaWhatsapp style={{ color: '#25D366', fontSize: 18 }} />
            Now remove Uri Social in your WhatsApp Business app
          </div>
          <Steps>
            <Step n={1}>
              Open the <strong>WhatsApp Business</strong> app on the phone that uses {phone}.
            </Step>
            <Step n={2}>
              Open <strong>Settings</strong>. On Android, tap the <strong>⋮</strong> menu at the top right first. On
              iPhone, it&apos;s at the bottom right.
            </Step>
            <Step n={3}>
              Tap <strong>Account</strong>, then <strong>Business apps and services</strong>. (On some phones it&apos;s
              called <strong>Business Platform</strong>.)
            </Step>
            <Step n={4}>
              Tap <strong>Uri Social</strong> (it may show as <strong>uri-business-app</strong>), then{' '}
              <strong>Disconnect</strong>.
            </Step>
          </Steps>
          <Note>
            Your chats, contacts and catalogue stay on your phone, and WhatsApp keeps working as normal. Can&apos;t find
            the option? Update the WhatsApp Business app from your app store and look again. You can connect again any
            time from this page.
          </Note>
        </>
      ) : (
        <>
          <div style={{ marginTop: 16, fontSize: 14, fontWeight: 700, color: MSG_INK }}>
            Want to use {phone} in the WhatsApp Business app again?
          </div>
          <Muted style={{ display: 'block', marginTop: 6 }}>
            This number was connected as &ldquo;Uri Social only&rdquo;, so it isn&apos;t in the app on your phone. To
            move it back:
          </Muted>
          <Steps>
            <Step n={1}>
              Open <strong>business.facebook.com</strong>, go to <strong>WhatsApp Manager</strong>, then{' '}
              <strong>Phone numbers</strong>.
            </Step>
            <Step n={2}>
              Select {phone} and <strong>delete</strong> it from your WhatsApp Business account.
            </Step>
            <Step n={3}>
              Install the <strong>WhatsApp Business</strong> app, enter {phone} and type in the code WhatsApp sends you.
            </Step>
          </Steps>
          <Note>
            Not moving it back? You don&apos;t need to do anything else. You can connect again from this page.
          </Note>
        </>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
        <Btn onClick={onClose}>Got it</Btn>
      </div>
    </Modal>
  );
}

/**
 * Disconnecting a channel from Onebox: a confirmation in the app's look, then, for WhatsApp, the steps
 * the owner still has to take on their phone.
 */
export function DisconnectChannel({
  platform,
  label,
  accountName,
  onClose,
  onDisconnected,
}: {
  platform: Platform;
  label: string;
  accountName: string;
  onClose: () => void;
  onDisconnected: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [number, setNumber] = useState<WhatsAppNumber | null>(null);
  const [guide, setGuide] = useState(false);
  const who = accountName || `your ${label} account`;

  // Remember which number this is (and how it was connected) before it is gone, for the phone guide.
  useEffect(() => {
    if (platform !== 'whatsapp') return;
    InboxService.whatsappNumbers()
      .then((list) => setNumber(list[0] ?? null))
      .catch(() => setNumber(null));
  }, [platform]);

  if (guide) return <WhatsAppPhoneGuide number={number} onClose={onClose} />;

  // Instagram and Facebook messages follow Connected Accounts: removing them only here would be undone on
  // the next visit, so send the owner to the one place that really disconnects them.
  if (platform !== 'whatsapp') {
    return (
      <Modal title={`Disconnect ${label}?`} onClose={onClose} width={460}>
        <Muted>
          {who}&apos;s messages reach Onebox through <strong>Connected Accounts</strong>, so that&apos;s where you
          disconnect it.
        </Muted>
        <Steps>
          <Step n={1}>
            Open <strong>Connected Accounts</strong>.
          </Step>
          <Step n={2}>
            Find {who} under {label} and click <strong>Disconnect</strong>.
          </Step>
        </Steps>
        <Note>
          This also stops Uri Social posting to {who}. Past conversations stay in Onebox. You can connect again any
          time.
        </Note>
        <div style={{ display: 'flex', gap: 8, marginTop: 18, justifyContent: 'flex-end' }}>
          <Btn kind="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn onClick={() => router.push('/workspace/?tab=connections')}>Open Connected Accounts</Btn>
        </div>
      </Modal>
    );
  }

  const disconnect = async () => {
    setBusy(true);
    try {
      await InboxService.unlinkChannel('whatsapp');
      onDisconnected();
      setGuide(true);
    } catch (e) {
      ToastService.showToast(apiError(e, 'WhatsApp could not be disconnected. Please try again.'), ToastTypeEnum.Error);
    } finally {
      setBusy(false);
    }
  };

  const phone = number?.display_phone_number || who;
  return (
    <ConfirmDialog
      title="Disconnect WhatsApp?"
      confirmLabel="Disconnect"
      danger
      busy={busy}
      onConfirm={disconnect}
      onCancel={onClose}
    >
      <Muted>
        Customer messages to <strong>{phone}</strong> will stop coming into Onebox, and Jane won&apos;t see or answer
        them. Past conversations stay here.
      </Muted>
      <Note>Next, we&apos;ll show you the quick step to finish on your phone.</Note>
    </ConfirmDialog>
  );
}
