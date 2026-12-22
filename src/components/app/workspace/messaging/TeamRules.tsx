'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { OrdersService, type RefundRule, type TeamRules as Rules } from '@/src/api/OrdersService';
import { MSG_MUTED } from './MessagingHeader';
import { NumberInput, Select, money } from './catalogUi';
import { Btn, Muted, Title, apiError } from './ui';

const naira = (kobo: number) => money(kobo / 100, 'NGN');

/** "Up to ₦50,000", "Any amount", "Must ask". */
export function refundText(r: RefundRule) {
  return r.mode === 'any' ? 'Any amount' : r.mode === 'upto' ? `Up to ${naira(r.limit)}` : 'Must ask';
}

/** May this person send a refund that brings the order's refunds to `total`, without asking? Same rule as the server. */
export function canRefundAlone(rules: Rules | null, total: number) {
  if (!rules) return false;
  if (rules.role === 'owner') return true;
  const r = rules.role === 'manager' ? rules.manager_refund : rules.staff_refund;
  return r.mode === 'any' || (r.mode === 'upto' && total <= r.limit);
}

const th: CSSProperties = {
  textAlign: 'left',
  fontWeight: 500,
  color: MSG_MUTED,
  padding: '6px 10px 6px 0',
  fontSize: 12,
};
const td: CSSProperties = { padding: '9px 10px 9px 0', borderTop: '1px solid #F7F2F5', verticalAlign: 'middle' };

function RuleEdit({
  rule,
  modes,
  onChange,
}: {
  rule: RefundRule;
  modes: RefundRule['mode'][];
  onChange: (r: RefundRule) => void;
}) {
  const label = { any: 'Any amount', upto: 'Up to an amount', ask: 'Must ask' };
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <Select
        value={rule.mode}
        onChange={(mode) => onChange({ mode, limit: mode === 'upto' ? rule.limit || 5_000_000 : 0 })}
        options={modes.map((m) => ({ value: m, label: label[m] }))}
        style={{ height: 30, width: 'auto', fontSize: 12.5 }}
      />
      {rule.mode === 'upto' && (
        <NumberInput
          value={rule.limit ? rule.limit / 100 : ''}
          onChange={(v) => onChange({ mode: 'upto', limit: Math.round(Number(v) * 100) || 0 })}
          placeholder="₦"
          min={1}
          style={{ height: 30, width: 110, fontSize: 12.5 }}
        />
      )}
    </div>
  );
}

/** Settings › Who can do what: refund limits for each role and who changes where money goes. The owner edits it. */
export default function TeamRules({ isMobile }: { isMobile: boolean }) {
  const [saved, setSaved] = useState<Rules | null>(null);
  const [draft, setDraft] = useState<Rules | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    OrdersService.teamRules()
      .then((r) => {
        setSaved(r);
        setDraft(r);
      })
      .catch((e) => setStatus(apiError(e, 'Couldn’t load who can do what.')));
  }, []);
  if (!draft || !saved)
    return (
      <>
        <Title>Who can do what</Title>
        <Muted style={{ marginTop: 10 }}>{status || 'Loading…'}</Muted>
      </>
    );

  const edit = draft.can_edit;
  const dirty =
    JSON.stringify([draft.manager_refund, draft.staff_refund, draft.manager_payments]) !==
    JSON.stringify([saved.manager_refund, saved.staff_refund, saved.manager_payments]);
  const save = async () => {
    setBusy(true);
    setStatus('');
    try {
      const r = await OrdersService.saveTeamRules({
        manager_refund: draft.manager_refund,
        staff_refund: draft.staff_refund,
        manager_payments: draft.manager_payments,
      });
      setSaved(r);
      setDraft(r);
      setStatus('Saved');
    } catch (e) {
      setStatus(apiError(e, 'Couldn’t save. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const rows: { who: string; you: boolean; pack: string; refund: ReactNode; pay: ReactNode }[] = [
    { who: 'Owner', you: draft.role === 'owner', pack: 'Yes', refund: 'Any amount', pay: 'Yes' },
    {
      who: 'Manager',
      you: draft.role === 'manager',
      pack: 'Yes',
      refund: edit ? (
        <RuleEdit
          rule={draft.manager_refund}
          modes={['any', 'upto', 'ask']}
          onChange={(manager_refund) => setDraft({ ...draft, manager_refund })}
        />
      ) : (
        refundText(draft.manager_refund)
      ),
      pay: edit ? (
        <Select
          value={draft.manager_payments ? 'yes' : 'no'}
          onChange={(v) => setDraft({ ...draft, manager_payments: v === 'yes' })}
          options={[
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Yes' },
          ]}
          style={{ height: 30, width: 'auto', fontSize: 12.5 }}
        />
      ) : draft.manager_payments ? (
        'Yes'
      ) : (
        'No'
      ),
    },
    {
      who: 'Support',
      you: draft.role === 'staff',
      pack: 'Yes',
      refund: edit ? (
        <RuleEdit
          rule={draft.staff_refund}
          modes={['upto', 'ask']}
          onChange={(staff_refund) => setDraft({ ...draft, staff_refund })}
        />
      ) : (
        refundText(draft.staff_refund)
      ),
      pay: 'No',
    },
    { who: 'Jane', you: false, pack: 'Never', refund: 'Never', pay: 'Never' },
  ];
  const name = (r: (typeof rows)[number]) => (
    <>
      <b>{r.who}</b>
      {r.you && <span style={{ color: MSG_MUTED, fontSize: 11.5 }}> (you)</span>}
    </>
  );

  return (
    <>
      <Title sub="What each person in your team can do with orders and money.">Who can do what</Title>
      {isMobile ? (
        <div style={{ marginTop: 10 }}>
          {rows.map((r) => (
            <div key={r.who} style={{ padding: '9px 0', borderTop: '1px solid #F7F2F5', fontSize: 12.5 }}>
              <div>{name(r)}</div>
              {(
                [
                  ['Pack and send', r.pack],
                  ['Refund', r.refund],
                  ['Payment settings', r.pay],
                ] as [string, ReactNode][]
              ).map(([k, v]) => (
                <div
                  key={k}
                  style={{
                    display: 'flex',
                    gap: 8,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 5,
                  }}
                >
                  <span style={{ color: MSG_MUTED }}>{k}</span>
                  <span>{v}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, marginTop: 12 }}>
          <thead>
            <tr>
              <th style={th}>Person</th>
              <th style={th}>Pack and send</th>
              <th style={th}>Refund</th>
              <th style={th}>Payment settings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.who}>
                <td style={td}>{name(r)}</td>
                <td style={td}>{r.pack}</td>
                <td style={td}>{r.refund}</td>
                <td style={td}>{r.pay}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Muted style={{ marginTop: 10 }}>
        Above their limit, a manager or support person can still ask for a refund. The owner is told and approves or
        declines it on the order; a manager can approve within their own limit. Payment settings are where money goes:
        your online payment account and the bank details Jane gives customers.
      </Muted>
      {edit && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
          <Btn disabled={busy || !dirty} onClick={save}>
            Save
          </Btn>
          {status && (
            <span style={{ fontSize: 12.5, color: status === 'Saved' ? '#2E7D32' : '#C62828' }}>{status}</span>
          )}
        </div>
      )}
      {!edit && <Muted style={{ marginTop: 8 }}>Only the owner can change these.</Muted>}
    </>
  );
}
