import { NextRequest, NextResponse } from 'next/server';
import { createSubmissionRecord } from '@/lib/pipeline';
import { readStore } from '@/lib/db/store';

const rateLimiter = new Map<string, number[]>();

export async function GET() {
  const store = readStore();
  return NextResponse.json({
    sellers: store.sellers,
    submissions: store.submissions,
    demo_mode: process.env.DEMO_MODE || 'replay',
  });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('image') as File | null;
    const sellerId = String(formData.get('sellerId') || 'seller_ada');
    const expectation = formData.get('expectation') ? String(formData.get('expectation')) : null;
    const channel = (formData.get('channel') === 'telegram' ? 'telegram' : 'web') as 'web' | 'telegram';

    if (!file) {
      return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
    }
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: 'Only image files are accepted.' }, { status: 400 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: 'Image exceeds 8MB limit.' }, { status: 400 });
    }

    // Per-seller rate limiting (max 30 submissions/minute)
    const now = Date.now();
    const recent = (rateLimiter.get(sellerId) || []).filter((ts) => now - ts < 60_000);
    if (recent.length >= 30) {
      return NextResponse.json({ error: 'Rate limit exceeded for seller.' }, { status: 429 });
    }
    recent.push(now);
    rateLimiter.set(sellerId, recent);

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const sub = createSubmissionRecord({
      imageBuffer: buffer,
      fileName: file.name,
      mimeType: file.type,
      sellerId,
      channel,
      expectationText: expectation,
    });

    return NextResponse.json({ submissionId: sub.id, caseNo: sub.case_no });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
