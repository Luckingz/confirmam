import { NextRequest, NextResponse } from 'next/server';
import { readStore } from '@/lib/db/store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readStore();
  const submission = store.submissions.find((s) => s.id === id);
  if (!submission) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }

  const seller = store.sellers.find((s) => s.id === submission.seller_id) || null;
  const extraction = store.extractions.find((e) => e.submission_id === id) || null;
  const checks = store.checks.filter((c) => c.submission_id === id);
  const paymentLinks = store.payment_links.filter((p) => p.submission_id === id);
  const feedback = store.seller_feedback.filter((f) => f.submission_id === id);
  const dispute = store.disputes.find((d) => d.submission_id === id) || null;
  const events = store.events.filter((e) => e.submission_id === id);

  return NextResponse.json({
    submission,
    seller,
    extraction,
    checks,
    paymentLinks,
    feedback,
    dispute,
    events,
  });
}
