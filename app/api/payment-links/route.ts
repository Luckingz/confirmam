import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { STRINGS, LangCode } from '@/data/strings';
import { appendEvent, readStore, writeStore } from '@/lib/db/store';
import { getFlutterwaveClient } from '@/lib/flutterwave/client';
import { formatNaira } from '@/lib/verify';

const CreateLinkBody = z.object({
  submissionId: z.string().min(1),
  buyerName: z.string().default('Customer'),
  language: z.enum(['EN', 'PCM', 'YO', 'HA', 'IG']).default('EN'),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = CreateLinkBody.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const store = readStore();
    const sub = store.submissions.find((s) => s.id === parsed.data.submissionId);
    if (!sub) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }

    const seller = store.sellers.find((s) => s.id === sub.seller_id) || store.sellers[0];
    const ext = store.extractions.find((e) => e.submission_id === sub.id);
    const amountKobo = sub.expected_amount_kobo ?? ext?.fields?.amount_kobo ?? 2500000;

    const appUrl = process.env.APP_URL || req.nextUrl.origin;
    const flw = getFlutterwaveClient();
    const link = await flw.createPaymentLink({
      submissionId: sub.id,
      sellerId: seller.id,
      sellerName: seller.display_name,
      buyerName: parsed.data.buyerName,
      amountKobo,
      redirectUrl: `${appUrl}/?confirmed_case=${sub.id}`,
    });

    const row = {
      id: `pl_${Date.now()}`,
      submission_id: sub.id,
      tx_ref: link.tx_ref,
      url: link.url,
      amount_kobo: amountKobo,
      status: 'pending' as const,
      flw_transaction_id: null,
      created_at: new Date().toISOString(),
    };

    store.payment_links.push(row);
    appendEvent(store, sub.id, 'payment_link_created', { tx_ref: link.tx_ref, amount_kobo: amountKobo });
    writeStore(store);

    const lang = parsed.data.language as LangCode;
    const buyerMessage = STRINGS[lang].pay_link_template(
      formatNaira(amountKobo),
      seller.account_name,
      link.url
    );

    return NextResponse.json({
      paymentLink: row,
      buyerMessage,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
