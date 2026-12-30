'use client';

import { useState, type ReactNode } from 'react';
import {
  AudioLines,
  ChartLine,
  Check,
  ChevronDown,
  LayoutDashboard,
  Mail,
  Package,
  ShoppingBag,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
  type LucideIcon,
  Wallet,
} from 'lucide-react';

export const MSG_FONT = "'Urbanist', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
export const MSG_PINK = '#E0156B';
export const MSG_PINK_DARK = '#C2185B';
export const MSG_BG = '#FDF5F8';
export const MSG_INK = '#1B1520';
export const MSG_MUTED = '#6D6572';
export const MSG_LINE = '#F1EBEE';

/** The Messaging sections, in the order the sidebar shows them. "settings"
 *  (channels, AI usage, tags, alerts) is both a sidebar item and the gear in the header. */
export type MessagingSection =
  | 'overview'
  | 'inbox'
  | 'automations'
  | 'quick'
  | 'audience'
  | 'catalog'
  | 'orders'
  | 'cases'
  | 'wallet'
  | 'voice'
  | 'insights'
  | 'settings';

/** Quick Replies is hidden for now: its tab and sidebar entry are gone, and with this off the chat
 *  box has no saved-replies button or "/" shortcut, and an old link opens the Inbox. The page and
 *  the saved replies stay; to bring it back, put the tab and sidebar entries back and flip this. */
export const QUICK_REPLIES_ENABLED = false;

/** The sections and their labels/icons, in sidebar order. Drives the header title for
 *  the active section. (Navigation itself is the sidebar; there is no in-page tab row.) */
export const MESSAGING_TABS: { id: MessagingSection; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: Mail },
  { id: 'automations', label: 'Automations', icon: SlidersHorizontal },
  { id: 'audience', label: 'Audience', icon: Users },
  { id: 'catalog', label: 'Products & Services', icon: Package },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'cases', label: 'Compliance', icon: ShieldCheck },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'voice', label: 'Brand Voice', icon: AudioLines },
  { id: 'insights', label: 'Insights', icon: ChartLine },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export interface ConnectionsSummary {
  label: string;
  fg: string;
  bg: string;
  dot: string;
}

/** The page header shared by every Messaging screen: the pink mail tile, the active
 *  section's title + subtitle, the channels pill (opens Settings › Channels), the gear
 *  (Settings) and the "customers waiting" bell. */
/** One line under each section's title, so the header says where you are. */
const SECTION_SUB: Partial<Record<MessagingSection, string>> = {
  overview: 'Your whole conversation-to-sale operation at a glance.',
  inbox: 'Every conversation across your channels, in one place.',
  automations: 'The rules Jane follows when she replies on her own.',
  audience: 'The people who message you — grouped, tagged and searchable.',
  catalog: 'What Jane can show, recommend and sell for you.',
  orders: 'Track and manage every order placed from a chat.',
  cases: 'Conversations Jane handed to you to take over.',
  wallet: 'Your balance, payouts and delivery funds.',
  voice: 'How Jane sounds when she speaks for your brand.',
  insights: 'How your messaging and sales are performing.',
  settings: 'Channels, business details, team, AI usage, tags and alerts.',
};

export default function MessagingHeader({
  active,
  onSelect,
  connections,
  extra,
  compact = false,
}: {
  active: MessagingSection;
  onSelect: (section: MessagingSection) => void;
  connections: ConnectionsSummary;
  /** e.g. the "customers waiting" bell, shown left of the gear */
  extra?: ReactNode;
  /** phones: smaller tile, no subtitle, the channels pill shrinks to its dot */
  compact?: boolean;
}) {
  // The title reflects the section you're in (Inbox, Orders, Settings…), so every
  // page says where you are. Navigation lives in the sidebar, not an in-page tab row.
  const sectionTitle = MESSAGING_TABS.find((t) => t.id === active)?.label ?? 'Automated Messaging';
  const sectionSub =
    SECTION_SUB[active] ?? 'Manage conversations, automate replies and turn messages into customers.';
  // Phones have no sidebar, so the section title doubles as the switcher: tap it to jump between
  // Overview, Inbox, Orders, Insights, Settings and the rest. Desktop keeps the sidebar untouched.
  const [navOpen, setNavOpen] = useState(false);
  const titleInner = (
    <>
      <h1
        style={{
          margin: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          fontSize: compact ? 17 : 20,
          fontWeight: 700,
          letterSpacing: -0.3,
          color: MSG_INK,
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{sectionTitle}</span>
        {compact && <ChevronDown size={17} color={MSG_PINK} strokeWidth={2.4} style={{ flexShrink: 0 }} />}
      </h1>
      {compact ? (
        <div style={{ fontSize: 11.5, color: MSG_MUTED, marginTop: 1 }}>Tap to switch section</div>
      ) : (
        <div style={{ fontSize: 12.5, color: MSG_MUTED, marginTop: 2 }}>{sectionSub}</div>
      )}
    </>
  );
  return (
    <div style={{ fontFamily: MSG_FONT, padding: compact ? '12px 14px 4px' : '16px 24px 0', background: MSG_BG }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 10 : 18 }}>
        <div
          style={{
            width: compact ? 38 : 44,
            height: compact ? 38 : 42,
            borderRadius: 11,
            background: MSG_PINK,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(224,21,107,.25)',
            flexShrink: 0,
          }}
        >
          <Mail size={compact ? 19 : 21} color="#fff" strokeWidth={1.8} />
        </div>
        {compact ? (
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-haspopup="menu"
            aria-expanded={navOpen}
            aria-label={`${sectionTitle} — switch messaging section`}
            style={{
              minWidth: 0,
              textAlign: 'left',
              border: 'none',
              background: 'transparent',
              padding: 0,
              cursor: 'pointer',
              fontFamily: MSG_FONT,
            }}
          >
            {titleInner}
          </button>
        ) : (
          <div style={{ minWidth: 0 }}>{titleInner}</div>
        )}
        <div style={{ flex: 1 }} />
        <button
          type="button"
          onClick={() => onSelect('settings')}
          aria-label={connections.label}
          title={connections.label}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            height: 32,
            padding: compact ? '0 10px' : '0 14px',
            borderRadius: 18,
            border: 'none',
            background: connections.bg,
            color: connections.fg,
            fontSize: 12.5,
            fontWeight: 600,
            fontFamily: MSG_FONT,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: connections.dot }} />
          {!compact && connections.label}
        </button>
        {extra}
        <button
          type="button"
          aria-label="Messaging settings"
          onClick={() => onSelect('settings')}
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            border: active === 'settings' ? `2px solid ${MSG_PINK}` : '1px solid #ECE6EA',
            background: active === 'settings' ? '#FDF1F6' : '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Settings size={18} color={active === 'settings' ? MSG_PINK : '#3A3240'} strokeWidth={1.8} />
        </button>
      </div>
      {compact && navOpen && (
        <div
          role="dialog"
          aria-label="Go to messaging section"
          onClick={() => setNavOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(20,16,26,.38)',
            display: 'flex',
            flexDirection: 'column',
            fontFamily: MSG_FONT,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: '0 0 20px 20px',
              boxShadow: '0 18px 40px rgba(20,16,26,.22)',
              padding: '10px 10px 14px',
              maxHeight: '82vh',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 8px 8px',
              }}
            >
              <b style={{ fontSize: 13, color: MSG_INK }}>Go to…</b>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setNavOpen(false)}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  border: 'none',
                  background: '#F3EEF1',
                  color: MSG_MUTED,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>
            {MESSAGING_TABS.filter((t) => QUICK_REPLIES_ENABLED || t.id !== 'quick').map((t) => {
              const Icon = t.icon;
              const current = t.id === active;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setNavOpen(false);
                    onSelect(t.id);
                  }}
                  aria-current={current || undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    width: '100%',
                    textAlign: 'left',
                    padding: '12px 11px',
                    border: 'none',
                    borderRadius: 13,
                    background: current ? MSG_BG : 'transparent',
                    cursor: 'pointer',
                    fontFamily: MSG_FONT,
                  }}
                >
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      background: current ? MSG_PINK : '#F3EEF5',
                      color: current ? '#fff' : '#6B5F71',
                    }}
                  >
                    <Icon size={18} strokeWidth={1.9} />
                  </span>
                  <span style={{ flex: 1, fontWeight: 700, fontSize: 14, color: MSG_INK }}>{t.label}</span>
                  {current && <Check size={18} color={MSG_PINK} strokeWidth={2.4} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
