import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { appendEvent, readStore, writeStore } from '@/lib/db/store';
import { evaluate } from '@/lib/verify';
import { pipelineBus } from '@/lib/pipeline';

const FeedbackSchema = z.object({
  said: z.enum(['received', 'not_received']),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();
  const parsed = FeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid feedback payload' }, { status: 400 });
  }

  const store = readStore();
  const sub = store.submissions.find((s) => s.id === id);
  if (!sub) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }

  store.seller_feedback.push({
    id: `fb_${Date.now()}`,
    submission_id: id,
    said: parsed.data.said,
    created_at: new Date().toISOString(),
  });
  appendEvent(store, id, 'seller_feedback', { said: parsed.data.said });

  if (parsed.data.said === 'received') {
    const ext = store.extractions.find((e) => e.submission_id === id);
    const chks = store.checks.filter((c) => c.submission_id === id);
    const outcome = evaluate(ext?.fields || null, chks, {
      extraction_valid: true,
      seller_confirmed: true,
    });
    sub.verdict = outcome.verdict;
    sub.reasons = outcome.reasons;
    appendEvent(store, id, 'verdict_flipped', { verdict: 'CONFIRMED', source: 'seller_feedback' });
  }

  writeStore(store);

  pipelineBus.emit(`sub:${id}`, {
    event: 'verdict',
    data: { verdict: sub.verdict, reasons: sub.reasons },
  });

  return NextResponse.json({ ok: true, verdict: sub.verdict });
}
