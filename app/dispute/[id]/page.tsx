import React from 'react';
import Link from 'next/link';
import { readStore } from '@/lib/db/store';
import { Stamp } from '@/components/Stamp';

export const dynamic = 'force-dynamic';

export default async function DisputePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const store = readStore();
  const dispute = store.disputes.find((d) => d.id === id || d.submission_id === id);

  if (!dispute) {
    return (
      <div style={{ padding: 32, fontFamily: 'var(--font-mono)' }}>
        Dispute record not found. <Link href="/">Return to Desk</Link>
      </div>
    );
  }

  const sub = store.submissions.find((s) => s.id === dispute.submission_id);

  return (
    <div style={{ background: 'var(--desk)', minHeight: '100vh', padding: '24px 16px' }}>
      <div className="no-print" style={{ maxWidth: 794, margin: '0 auto 12px', display: 'flex', justifyContent: 'space-between' }}>
        <Link href="/" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          ← Back to Desk
        </Link>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          Press Ctrl+P / Cmd+P to print A4 Case File
        </span>
      </div>

      {/* A4 Sheet */}
      <article
        style={{
          maxWidth: 794,
          margin: '0 auto',
          background: 'var(--paper)',
          border: '1px solid var(--ink)',
          padding: '36px 40px',
          color: 'var(--ink)',
        }}
      >
        <header style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)', paddingBottom: 14, marginBottom: 20 }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>
              CONFIRMAM · PAYMENT DISPUTE DOSSIER
            </div>
            <h1 style={{ fontSize: 28, letterSpacing: '-0.02em' }}>
              Case {sub?.case_no || dispute.submission_id}
            </h1>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, marginTop: 4 }}>
              Dispute ID: {dispute.id} · Issued: {new Date(dispute.created_at).toLocaleString('en-NG')} WAT
            </div>
          </div>
          {sub?.verdict && <Stamp verdict={sub.verdict} caseNo={sub.case_no} />}
        </header>

        {dispute.summary && (
          <>
            <section style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--rule)' }}>
              <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                1. Parties
              </h2>
              <p>{dispute.summary.parties}</p>
            </section>

            <section style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--rule)' }}>
              <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                2. Timeline
              </h2>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{dispute.summary.timeline}</p>
            </section>

            <section style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--rule)' }}>
              <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                3. Cryptographic & Rails Evidence
              </h2>
              <ul style={{ paddingLeft: 18, fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.8 }}>
                {dispute.summary.evidence_list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>

            <section style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--rule)' }}>
              <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                4. Verified vs. Claimed Status
              </h2>
              <p style={{ fontWeight: 600 }}>{dispute.summary.verified_vs_claimed}</p>
            </section>

            <section style={{ marginBottom: 20, paddingBottom: 12, borderBottom: '1px solid var(--rule)' }}>
              <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                5. Recommended Next Action
              </h2>
              <p>{dispute.summary.recommended_action}</p>
            </section>
          </>
        )}

        <section style={{ marginBottom: 28 }}>
          <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>
            6. Party Intake Transcript
          </h2>
          {dispute.transcript.map((item, i) => (
            <div key={i} style={{ marginBottom: 8, fontSize: 13 }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>
                Q{i + 1}: {item.question}
              </div>
              <div>A: {item.answer}</div>
            </div>
          ))}
        </section>

        <footer style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, paddingTop: 24, borderTop: '1px dashed var(--ink)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          <div>
            <div style={{ borderBottom: '1px solid var(--ink)', height: 28, marginBottom: 4 }} />
            Merchant / Desk Clerk Signature & Date
          </div>
          <div>
            <div style={{ borderBottom: '1px solid var(--ink)', height: 28, marginBottom: 4 }} />
            Bank / Payment Processor Escalation Stamp
          </div>
        </footer>
      </article>
    </div>
  );
}
