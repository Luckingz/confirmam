import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { appendEvent, readStore, writeStore } from '@/lib/db/store';
import { formatNaira } from '@/lib/verify';

const CreateDisputeSchema = z.object({
  submissionId: z.string().min(1),
  transcript: z.array(z.object({ question: z.string(), answer: z.string() })).max(5),
});

export async function POST(req: NextRequest) {
  const parsed = CreateDisputeSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid dispute payload' }, { status: 400 });
  }

  const store = readStore();
  const sub = store.submissions.find((s) => s.id === parsed.data.submissionId);
  if (!sub) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }

  const seller = store.sellers.find((s) => s.id === sub.seller_id) || store.sellers[0];
  const ext = store.extractions.find((e) => e.submission_id === sub.id);
  const amountStr = ext?.fields?.amount_kobo ? formatNaira(ext.fields.amount_kobo) : 'Unspecified amount';

  const summary = {
    parties: `Merchant: ${seller.account_name} (${seller.bank_name}) | Sender: ${ext?.fields?.sender_name || 'Unknown'} (${ext?.fields?.sender_bank || 'Unknown Bank'})`,
    timeline: `Receipt timestamp: ${ext?.fields?.transaction_time || 'Unknown'} | Desk logged: ${sub.created_at}`,
    evidence_list: [
      `Case Number: ${sub.case_no}`,
      `Image SHA-256: ${sub.sha256}`,
      `Perceptual dHash: ${sub.phash}`,
      `NIP Session ID: ${ext?.fields?.session_id || 'None provided'}`,
      `Payment Reference: ${ext?.fields?.reference || 'None provided'}`,
    ],
    verified_vs_claimed:
      sub.verdict === 'CONFIRMED'
        ? `VERIFIED: ${amountStr} settled on payment rails or confirmed by merchant.`
        : `CLAIMED ONLY (${sub.verdict}): Screenshot claims ${amountStr}, not yet settled in merchant account.`,
    recommended_action: ext?.fields?.session_id
      ? `Log a NIBSS NIP trace with ${ext.fields.sender_bank || 'sending bank'} using Session ID ${ext.fields.session_id}.`
      : 'Request official bank statement PDF from sender and escalate with payment processor.',
  };

  const dispute = {
    id: `dsp_${Date.now()}`,
    submission_id: sub.id,
    status: 'finalized' as const,
    transcript: parsed.data.transcript,
    summary,
    created_at: new Date().toISOString(),
  };

  store.disputes = store.disputes.filter((d) => d.submission_id !== sub.id);
  store.disputes.push(dispute);
  appendEvent(store, sub.id, 'dispute_created', { dispute_id: dispute.id });
  writeStore(store);

  return NextResponse.json({ dispute });
}
