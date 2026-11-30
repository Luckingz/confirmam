import { NextRequest, NextResponse } from 'next/server';
import { readStore } from '@/lib/db/store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readStore();
  const dispute = store.disputes.find((d) => d.id === id || d.submission_id === id);
  if (!dispute) {
    return NextResponse.json({ error: 'Dispute not found' }, { status: 404 });
  }
  const submission = store.submissions.find((s) => s.id === dispute.submission_id) || null;
  const seller = submission ? store.sellers.find((s) => s.id === submission.seller_id) || null : null;
  const extraction = submission ? store.extractions.find((e) => e.submission_id === submission.id) || null : null;

  return NextResponse.json({ dispute, submission, seller, extraction });
}
