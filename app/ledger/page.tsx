import React from 'react';
import Link from 'next/link';
import { readStore } from '@/lib/db/store';
import { formatNaira } from '@/lib/verify/checks';

export const dynamic = 'force-dynamic';

export default function LedgerPage() {
  const store = readStore();
  let confirmedValueKobo = 0;
  let flaggedCount = 0;
  let duplicatesCaught = 0;
  const multiSellerHashes = new Set<string>();

  for (const s of store.submissions) {
    const ext = store.extractions.find((e) => e.submission_id === s.id);
    const amt = ext?.fields?.amount_kobo ?? s.expected_amount_kobo ?? 0;
    if (s.verdict === 'CONFIRMED') confirmedValueKobo += amt;
    if (s.verdict === 'FLAGGED') flaggedCount++;
    if (s.verdict === 'DUPLICATE') {
      duplicatesCaught++;
      multiSellerHashes.add(s.sha256);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', color: 'var(--ink)', padding: 24 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--rule-strong)', paddingBottom: 12, marginBottom: 20 }}>
        <div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>CONFIRMAM · DAILY AUDIT LEDGER</div>
          <h1 style={{ fontSize: 28, letterSpacing: '-0.02em' }}>Merchant Settlement & Risk Ledger</h1>
        </div>
        <Link
          href="/"
          style={{ padding: '8px 14px', border: '1px solid var(--ink)', textDecoration: 'none', fontFamily: 'var(--font-mono)', fontSize: 12 }}
        >
          Back to Desk
        </Link>
      </header>

      {/* Daily Summary Hairline Strip */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', border: '1px solid var(--rule-strong)', marginBottom: 24 }}>
        <div style={{ padding: 14, borderRight: '1px solid var(--rule)' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>CONFIRMED VALUE</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 700, color: 'var(--green)' }}>
            {formatNaira(confirmedValueKobo)}
          </div>
        </div>
        <div style={{ padding: 14, borderRight: '1px solid var(--rule)' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>FLAGGED COUNT</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 700, color: 'var(--red)' }}>
            {flaggedCount}
          </div>
        </div>
        <div style={{ padding: 14, borderRight: '1px solid var(--rule)' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>DUPLICATES CAUGHT</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 700, color: 'var(--red)' }}>
            {duplicatesCaught}
          </div>
        </div>
        <div style={{ padding: 14 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>MULTI-SELLER RECEIPTS</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 700 }}>
            {multiSellerHashes.size}
          </div>
        </div>
      </section>

      {/* Hairline Ledger Table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--ink)', textAlign: 'left' }}>
            <th style={{ padding: '8px 6px' }}>CASE</th>
            <th style={{ padding: '8px 6px' }}>SELLER</th>
            <th style={{ padding: '8px 6px' }}>SENDER</th>
            <th style={{ padding: '8px 6px' }}>AMOUNT</th>
            <th style={{ padding: '8px 6px' }}>SESSION / REF</th>
            <th style={{ padding: '8px 6px' }}>VERDICT</th>
          </tr>
        </thead>
        <tbody>
          {store.submissions.map((s) => {
            const seller = store.sellers.find((sel) => sel.id === s.seller_id);
            const ext = store.extractions.find((e) => e.submission_id === s.id);
            const amt = ext?.fields?.amount_kobo ?? s.expected_amount_kobo;
            return (
              <tr key={s.id} style={{ borderBottom: '1px solid var(--rule)' }}>
                <td style={{ padding: '10px 6px', fontWeight: 600 }}>{s.case_no}</td>
                <td style={{ padding: '10px 6px' }}>{seller?.display_name || s.seller_id}</td>
                <td style={{ padding: '10px 6px' }}>{ext?.fields?.sender_name || '—'}</td>
                <td className="tabular" style={{ padding: '10px 6px' }}>
                  {amt != null ? formatNaira(amt) : '—'}
                </td>
                <td style={{ padding: '10px 6px' }}>
                  {ext?.fields?.session_id || ext?.fields?.reference || '—'}
                </td>
                <td
                  style={{
                    padding: '10px 6px',
                    fontWeight: 700,
                    color:
                      s.verdict === 'CONFIRMED'
                        ? 'var(--green)'
                        : s.verdict === 'FLAGGED' || s.verdict === 'DUPLICATE'
                        ? 'var(--red)'
                        : 'var(--ochre)',
                  }}
                >
                  {s.verdict || s.status.toUpperCase()}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
