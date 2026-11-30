import { NextRequest, NextResponse } from 'next/server';
import { readStore } from '@/lib/db/store';

export async function GET(req: NextRequest) {
  const sellerId = req.nextUrl.searchParams.get('sellerId');
  const store = readStore();

  const subs = sellerId
    ? store.submissions.filter((s) => s.seller_id === sellerId)
    : store.submissions;

  let confirmedValueKobo = 0;
  let flaggedCount = 0;
  let duplicatesCaught = 0;
  const multiSellerHashes = new Set<string>();

  for (const s of subs) {
    const ext = store.extractions.find((e) => e.submission_id === s.id);
    const amt = ext?.fields?.amount_kobo ?? s.expected_amount_kobo ?? 0;
    if (s.verdict === 'CONFIRMED') confirmedValueKobo += amt;
    if (s.verdict === 'FLAGGED') flaggedCount++;
    if (s.verdict === 'DUPLICATE') {
      duplicatesCaught++;
      multiSellerHashes.add(s.sha256);
    }
  }

  const rows = subs.map((s) => {
    const seller = store.sellers.find((sel) => sel.id === s.seller_id);
    const ext = store.extractions.find((e) => e.submission_id === s.id);
    return {
      ...s,
      seller_name: seller?.display_name || s.seller_id,
      extracted_amount_kobo: ext?.fields?.amount_kobo ?? null,
      sender_name: ext?.fields?.sender_name ?? null,
      session_id: ext?.fields?.session_id ?? null,
    };
  });

  return NextResponse.json({
    summary: {
      confirmed_value_kobo: confirmedValueKobo,
      flagged_count: flaggedCount,
      duplicates_caught: duplicatesCaught,
      multi_seller_receipts: multiSellerHashes.size,
      total_cases: subs.length,
    },
    rows,
    events: store.events.slice(-50).reverse(),
  });
}
