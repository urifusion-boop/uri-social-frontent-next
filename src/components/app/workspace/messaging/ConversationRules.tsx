'use client';

import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  InboxService,
  type ConversationRule,
  type ConversationRuleLimits,
  type ConversationRulePreview,
  type InboxAgentSettings,
} from '@/src/api/InboxService';
import { MSG_MUTED } from './MessagingHeader';
import { Btn, Field, Label, Muted, Pill, Toggle, apiError } from './ui';
import { Modal } from './catalogUi';

const PLACEHOLDER =
  'When someone asks about our delivery fee, explain our delivery options and encourage them to place an order.';

// Starting points for an empty list, from the situations owners ask about most.
const STARTERS = [
  'When someone asks about pricing, explain our plans and invite them to book a demo.',
  "When someone says we're too expensive, explain the value they get before anything else.",
  'When someone messages us from one of our ads, thank them for their interest and explain the offer.',
];

function usedLine(r: ConversationRule): string {
  if (!r.followed_count) return 'Not used yet';
  const times = `Used ${r.followed_count} time${r.followed_count === 1 ? '' : 's'}`;
  if (!r.last_followed_at) return times;
  const last = new Date(r.last_followed_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return `${times} · last ${last}`;
}

function Counter({ length, max }: { length: number; max: number }) {
  return (
    <span style={{ fontSize: 11, color: length > max ? '#C62828' : MSG_MUTED, fontVariantNumeric: 'tabular-nums' }}>
      {length}/{max}
    </span>
  );
}

const iconBtn = { border: 'none', background: 'none', cursor: 'pointer', color: MSG_MUTED, padding: 2 } as const;

/** The Conversation rules panel: the goal, the owner's rules, and a "try it" box. */
export function ConversationRules({
  settings,
  draft,
  setDraft,
  save,
  rules,
  setRules,
  limits,
  setStatus,
  setError,
}: {
  settings: InboxAgentSettings;
  draft: InboxAgentSettings;
  setDraft: (s: InboxAgentSettings) => void;
  save: (next: InboxAgentSettings, okMessage?: string) => Promise<void>;
  rules: ConversationRule[];
  setRules: (update: (prev: ConversationRule[]) => ConversationRule[]) => void;
  limits: ConversationRuleLimits;
  setStatus: (s: string) => void;
  setError: (s: string) => void;
}) {
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [remove, setRemove] = useState<ConversationRule | null>(null);
  const [removing, setRemoving] = useState(false);
  const [tryMsg, setTryMsg] = useState('');
  const [trying, setTrying] = useState(false);
  const [result, setResult] = useState<ConversationRulePreview | null>(null);

  const goalOn = settings.goal_enabled ?? true;
  const full = rules.length >= limits.max;
  const tooLong = text.trim().length > limits.max_length;

  const add = async () => {
    const t = text.trim();
    if (!t || tooLong) return;
    setAdding(true);
    setError('');
    try {
      const made = await InboxService.createConversationRule(t);
      setRules((prev) => [...prev, made]);
      setText('');
      setStatus('Rule added');
    } catch (e) {
      setError(apiError(e, "Couldn't add the rule."));
    } finally {
      setAdding(false);
    }
  };

  const toggle = async (r: ConversationRule, enabled: boolean) => {
    setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, enabled } : x)));
    try {
      await InboxService.updateConversationRule(r.id, { enabled });
    } catch (e) {
      setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, enabled: r.enabled } : x)));
      setError(apiError(e, "Couldn't change the rule."));
    }
  };

  const saveEdit = async () => {
    if (!edit || !edit.text.trim() || edit.text.trim().length > limits.max_length) return;
    setEditSaving(true);
    try {
      const saved = await InboxService.updateConversationRule(edit.id, { text: edit.text.trim() });
      setRules((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
      setEdit(null);
      setStatus('Saved');
    } catch (e) {
      setError(apiError(e, "Couldn't save the rule."));
    } finally {
      setEditSaving(false);
    }
  };

  const tryIt = async () => {
    const m = tryMsg.trim();
    if (!m || trying) return;
    setTrying(true);
    setError('');
    try {
      setResult(await InboxService.previewConversationRules(m));
    } catch (e) {
      setResult(null);
      setError(apiError(e, "Couldn't get Jane's reply. Try again."));
    } finally {
      setTrying(false);
    }
  };

  return (
    <>
      <Muted style={{ marginTop: 12 }}>
        Tell Jane how to handle different customer situations, in your own words. She follows a rule whenever a message
        means the same thing, however it&apos;s worded.
      </Muted>

      {/* The goal: what every sales chat should lead to. */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
        <Label>Conversation goal</Label>
        <Toggle on={goalOn} label="Conversation goal" onChange={(v) => save({ ...settings, goal_enabled: v })} />
      </div>
      <Field
        multiline
        value={draft.goal ?? ''}
        onChange={(v) => setDraft({ ...draft, goal: v })}
        placeholder="e.g. Always guide interested customers towards booking a demo"
        style={{ marginTop: 6, opacity: goalOn ? 1 : 0.6 }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, gap: 8 }}>
        <Muted>
          {!(draft.goal ?? '').trim()
            ? 'Write what every sales chat should lead to: a demo, an order, a booking.'
            : goalOn
              ? 'Jane moves interested customers towards this in every sales chat.'
              : 'Off: Jane keeps it but stops steering towards it.'}
        </Muted>
        {(draft.goal ?? '') !== (settings.goal ?? '') && (
          <Btn kind="outline" style={{ flexShrink: 0 }} onClick={() => save({ ...settings, goal: draft.goal ?? '' })}>
            Save goal
          </Btn>
        )}
      </div>

      {/* The rules. */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 18 }}>
        <Label>Jane&apos;s rules</Label>
        <span style={{ fontSize: 11, color: MSG_MUTED }}>
          {rules.filter((r) => r.enabled).length} on · {rules.length}/{limits.max}
        </span>
      </div>
      <div style={{ marginTop: 4 }}>
        {rules.map((r) => (
          <div
            key={r.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 10,
              padding: '9px 0',
              borderBottom: '1px dashed #EFE6EA',
            }}
          >
            <div style={{ minWidth: 0, opacity: r.enabled ? 1 : 0.55 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.45 }}>{r.text}</div>
              <Muted>{r.enabled ? usedLine(r) : 'Off'}</Muted>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', flexShrink: 0, paddingTop: 1 }}>
              <Toggle on={r.enabled} label="Rule on" onChange={(v) => toggle(r, v)} />
              <button
                type="button"
                aria-label="Edit rule"
                onClick={() => setEdit({ id: r.id, text: r.text })}
                style={iconBtn}
              >
                <Pencil size={14} />
              </button>
              <button type="button" aria-label="Delete rule" onClick={() => setRemove(r)} style={iconBtn}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
        {rules.length === 0 && (
          <>
            <Muted style={{ marginTop: 4 }}>No rules yet. Start from one of these, or write your own:</Muted>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setText(s)}
                  style={{
                    textAlign: 'left',
                    border: '1px solid #F2DCE6',
                    background: '#FFF7FA',
                    color: '#5C5460',
                    borderRadius: 9,
                    padding: '7px 10px',
                    fontSize: 12,
                    lineHeight: 1.4,
                    cursor: 'pointer',
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {full ? (
        <Muted style={{ marginTop: 12 }}>
          You have {limits.max} rules, the most Jane can follow. Combine or delete one to add another.
        </Muted>
      ) : (
        <>
          <Field multiline value={text} onChange={setText} placeholder={PLACEHOLDER} style={{ marginTop: 12 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            <Btn onClick={add} disabled={adding || !text.trim() || tooLong}>
              {adding ? 'Adding…' : 'Add rule'}
            </Btn>
            <Counter length={text.trim().length} max={limits.max_length} />
          </div>
        </>
      )}
      <Muted style={{ marginTop: 8 }}>
        Jane never breaks her safety rules for a rule: refunds, payment problems, safety and legal issues still come to
        you, and she won&apos;t promise anything your rules, FAQs or website don&apos;t say.
      </Muted>

      {/* Try it: Jane's reply to a sample message, nothing sent. */}
      <Label style={{ marginTop: 18 }}>Try it</Label>
      <Muted style={{ marginTop: 2 }}>Type something a customer might say. Nothing is sent.</Muted>
      <Field
        value={tryMsg}
        onChange={setTryMsg}
        onEnter={tryIt}
        placeholder="e.g. Is there a cheaper option?"
        style={{ marginTop: 8 }}
      />
      <Btn kind="outline" style={{ marginTop: 8 }} onClick={tryIt} disabled={trying || !tryMsg.trim()}>
        {trying ? 'Jane is replying…' : "See Jane's reply"}
      </Btn>
      {result && (
        <div
          style={{
            marginTop: 10,
            border: '1px solid #F2DCE6',
            background: '#FFF7FA',
            borderRadius: 10,
            padding: '10px 12px',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: '#AD1457', marginBottom: 4 }}>Jane would reply</div>
          <div style={{ fontSize: 12.5, lineHeight: 1.5, color: '#1a1a1a' }}>
            {result.would_send ? result.reply : result.holding_reply || result.reply}
          </div>
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {result.followed.length ? (
              result.followed.map((f) => (
                <Pill key={f.id} fg="#AD1457" bg="#FDEEF4">
                  Followed: {f.text.length > 60 ? `${f.text.slice(0, 58)}…` : f.text}
                </Pill>
              ))
            ) : (
              <Muted>No rule fitted this message.</Muted>
            )}
          </div>
          <Muted style={{ marginTop: 6, color: result.would_send ? '#15803D' : '#B26A00' }}>
            {result.would_send
              ? 'Jane would send this herself when auto-replies are on.'
              : `Jane would hand this to you: ${result.held_because}. Her draft for you: “${result.reply}”`}
          </Muted>
        </div>
      )}

      {edit && (
        <Modal title="Edit rule" onClose={() => !editSaving && setEdit(null)} width={520}>
          <Field multiline value={edit.text} onChange={(v) => setEdit({ ...edit, text: v })} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            <Muted>Say the situation, then what Jane should do.</Muted>
            <Counter length={edit.text.trim().length} max={limits.max_length} />
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
            <Btn kind="outline" onClick={() => setEdit(null)} disabled={editSaving}>
              Cancel
            </Btn>
            <Btn
              onClick={saveEdit}
              disabled={editSaving || !edit.text.trim() || edit.text.trim().length > limits.max_length}
            >
              {editSaving ? 'Saving…' : 'Save rule'}
            </Btn>
          </div>
        </Modal>
      )}
      {remove && (
        <Modal title="Delete this rule?" onClose={() => !removing && setRemove(null)} width={460}>
          <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.45 }}>{remove.text}</div>
          <Muted style={{ marginTop: 10 }}>
            Jane will stop following it. This can&apos;t be undone. To pause it instead, switch it off.
          </Muted>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
            <Btn kind="outline" onClick={() => setRemove(null)} disabled={removing}>
              Cancel
            </Btn>
            <Btn
              disabled={removing}
              onClick={async () => {
                setRemoving(true);
                try {
                  await InboxService.deleteConversationRule(remove.id);
                  setRules((prev) => prev.filter((x) => x.id !== remove.id));
                  setRemove(null);
                  setStatus('Deleted');
                } catch (e) {
                  setRemove(null);
                  setError(apiError(e, "Couldn't delete the rule."));
                } finally {
                  setRemoving(false);
                }
              }}
            >
              {removing ? 'Deleting…' : 'Delete'}
            </Btn>
          </div>
        </Modal>
      )}
    </>
  );
}
