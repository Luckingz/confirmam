import { NextRequest, NextResponse } from 'next/server';
import { readStore, writeStore } from '@/lib/db/store';
import { createSubmissionRecord } from '@/lib/pipeline';
import { formatNaira } from '@/lib/verify';

export async function POST(req: NextRequest) {
  try {
    const update = await req.json();
    const message = update?.message;
    const callback = update?.callback_query;

    const store = readStore();

    if (callback) {
      const [action, submissionId] = String(callback.data || '').split(':');
      const sub = store.submissions.find((s) => s.id === submissionId);
      if (sub && action === 'received') {
        sub.verdict = 'CONFIRMED';
        writeStore(store);
      }
      return NextResponse.json({ ok: true, action, submissionId });
    }

    if (!message) {
      return NextResponse.json({ ok: true });
    }

    const chatId = String(message.chat?.id || '');
    const text = String(message.text || '').trim();
    let seller = store.sellers.find((s) => s.telegram_chat_id === chatId) || store.sellers[0];

    if (text.startsWith('/start')) {
      return NextResponse.json({
        method: 'sendMessage',
        chat_id: chatId,
        text: 'ConfirmAm Desk ready. Reply with /setup Account Name | Bank Name, /expect 25000 wigs, /ledger, or forward a payment screenshot.',
      });
    }

    if (text.startsWith('/setup')) {
      const parts = text.replace('/setup', '').split('|').map((p) => p.trim());
      if (parts[0]) {
        seller.account_name = parts[0].toUpperCase();
        seller.bank_name = parts[1] || seller.bank_name;
        seller.telegram_chat_id = chatId;
        writeStore(store);
      }
      return NextResponse.json({
        method: 'sendMessage',
        chat_id: chatId,
        text: `Registered: ${seller.account_name} (${seller.bank_name}).`,
      });
    }

    if (text.startsWith('/expect')) {
      const exp = text.replace('/expect', '').trim();
      store.telegram_pending_expectations[chatId] = exp;
      writeStore(store);
      return NextResponse.json({
        method: 'sendMessage',
        chat_id: chatId,
        text: `Expectation set for next screenshot: ${exp}`,
      });
    }

    if (text.startsWith('/ledger')) {
      const subs = store.submissions.filter((s) => s.seller_id === seller.id);
      const confirmed = subs.filter((s) => s.verdict === 'CONFIRMED');
      const total = confirmed.reduce((acc, s) => acc + (s.expected_amount_kobo || 0), 0);
      return NextResponse.json({
        method: 'sendMessage',
        chat_id: chatId,
        text: `Today's Ledger (${seller.display_name}): ${subs.length} cases, ${confirmed.length} confirmed (${formatNaira(total)}).`,
      });
    }

    // Handle forwarded photo
    if (Array.isArray(message.photo) && message.photo.length > 0) {
      const largest = message.photo[message.photo.length - 1];
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (token && largest.file_id) {
        const fileMeta = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${largest.file_id}`).then((r) => r.json());
        const filePath = fileMeta?.result?.file_path;
        if (filePath) {
          const imgRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
          const buf = Buffer.from(await imgRes.arrayBuffer());
          const expectationText = store.telegram_pending_expectations[chatId] || message.caption || null;
          delete store.telegram_pending_expectations[chatId];
          writeStore(store);

          const sub = createSubmissionRecord({
            imageBuffer: buf,
            fileName: 'telegram_receipt.jpg',
            mimeType: 'image/jpeg',
            sellerId: seller.id,
            channel: 'telegram',
            expectationText,
          });

          return NextResponse.json({
            method: 'sendMessage',
            chat_id: chatId,
            text: `${sub.case_no} · PROCESSING
Inspecting screenshot for ${seller.account_name}...`,
            reply_markup: {
              inline_keyboard: [
                [
                  { text: 'I see it in my bank', callback_data: `received:${sub.id}` },
                  { text: 'Not in my bank', callback_data: `not_received:${sub.id}` },
                ],
                [
                  { text: 'Send buyer a pay link', callback_data: `paylink:${sub.id}` },
                  { text: 'Open case file', url: `${process.env.APP_URL || 'http://localhost:3000'}/?case=${sub.id}` },
                ],
              ],
            },
          });
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
