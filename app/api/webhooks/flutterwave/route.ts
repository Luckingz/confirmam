import { NextRequest, NextResponse } from 'next/server';
import { appendEvent, readStore, writeStore } from '@/lib/db/store';
import { getFlutterwaveClient } from '@/lib/flutterwave/client';
import { evaluate, runAllChecks } from '@/lib/verify';
import { pipelineBus } from '@/lib/pipeline';
import institutionCodes from '@/data/institution-codes.json';

export async function POST(req: NextRequest) {
  const flw = getFlutterwaveClient();
  const verifHash = req.headers.get('verif-hash');

  if (!flw.validateWebhook(verifHash)) {
    return NextResponse.json({ error: 'Invalid verif-hash' }, { status: 401 });
  }

  const payload = await req.json();
  const data = payload?.data || payload;
  const txId = String(data?.id || '');
  const txRef = String(data?.tx_ref || '');

  if (!txRef) {
    return NextResponse.json({ error: 'Missing tx_ref' }, { status: 400 });
  }

  const store = readStore();

  // Idempotency by Flutterwave transaction ID
  if (txId && store.processed_flw_tx_ids.includes(txId)) {
    return NextResponse.json({ ok: true, idempotent: true });
  }

  const linkRow = store.payment_links.find((p) => p.tx_ref === txRef);
  if (!linkRow) {
    return NextResponse.json({ error: 'Unknown payment link reference' }, { status: 404 });
  }

  // Never trust payload alone: re-verify through Flutterwave API
  const verified = await flw.verifyByReference(txRef, linkRow.amount_kobo);
  if (!verified.verified) {
    return NextResponse.json({ ok: false, detail: verified.detail }, { status: 400 });
  }

  if (txId) store.processed_flw_tx_ids.push(txId);
  linkRow.status = 'successful';
  linkRow.flw_transaction_id = verified.transaction_id || txId;

  const sub = store.submissions.find((s) => s.id === linkRow.submission_id);
  if (sub) {
    const seller = store.sellers.find((s) => s.id === sub.seller_id) || store.sellers[0];
    const ext = store.extractions.find((e) => e.submission_id === sub.id);

    if (ext?.fields) {
      const updatedChecks = runAllChecks(ext.fields, {
        seller: { id: seller.id, account_name: seller.account_name, bank_name: seller.bank_name },
        expectation: { amount_kobo: sub.expected_amount_kobo, note: sub.expected_note },
        now_iso: new Date().toISOString(),
        sha256: sub.sha256,
        phash: sub.phash,
        prior_fingerprints: store.fingerprints.filter((f) => f.submission_id !== sub.id),
        institution_codes: institutionCodes,
        flutterwave: {
          checked: true,
          verified: true,
          amount_kobo: verified.amount_kobo,
          currency: verified.currency,
          tx_ref: verified.tx_ref,
          detail: verified.detail,
        },
        extraction_valid: true,
      });

      const outcome = evaluate(ext.fields, updatedChecks, {
        extraction_valid: true,
        flutterwave: { checked: true, verified: true },
      });

      sub.verdict = outcome.verdict;
      sub.reasons = outcome.reasons;

      // Replace stored checks with updated C10 check
      store.checks = store.checks.filter((c) => c.submission_id !== sub.id);
      for (const chk of updatedChecks) {
        store.checks.push({
          ...chk,
          id: `chk_${Date.now()}_${chk.code}`,
          submission_id: sub.id,
          duration_ms: 5,
        });
      }
    } else {
      sub.verdict = 'CONFIRMED';
    }

    appendEvent(store, sub.id, 'flutterwave_confirmed', {
      tx_ref: txRef,
      flw_transaction_id: linkRow.flw_transaction_id,
      amount_kobo: verified.amount_kobo,
      verdict: sub.verdict,
    });
    writeStore(store);

    // Push live verdict flip over SSE without requiring page refresh
    pipelineBus.emit(`sub:${sub.id}`, {
      event: 'verdict',
      data: {
        verdict: sub.verdict,
        reasons: sub.reasons,
        flutterwave_verified: true,
      },
    });
  } else {
    writeStore(store);
  }

  return NextResponse.json({ ok: true, verdict: sub?.verdict });
}
