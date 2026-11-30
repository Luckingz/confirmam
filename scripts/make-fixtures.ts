import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const FIXTURES_DIR = path.join(process.cwd(), 'fixtures');
const RECORDED_DIR = path.join(FIXTURES_DIR, 'recorded');

function buildReceiptSvg(opts: {
  bankTitle: string;
  amountText: string;
  amountColor?: string;
  amountSize?: number;
  amountYOffset?: number;
  recipient: string;
  accountLast4: string;
  sender: string;
  senderBank: string;
  recipientBank: string;
  dateText: string;
  sessionId?: string;
  reference?: string;
  statusText: string;
  amountWords?: string;
}): string {
  const amtSize = opts.amountSize ?? 34;
  const amtY = 175 + (opts.amountYOffset ?? 0);
  const amtColor = opts.amountColor ?? '#111827';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="760" viewBox="0 0 520 760">
  <rect width="520" height="760" fill="#F8FAFC"/>
  <rect x="24" y="24" width="472" height="712" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <rect x="24" y="24" width="472" height="68" rx="8" fill="#0F172A"/>
  <text x="48" y="65" fill="#F8FAFC" font-family="sans-serif" font-weight="700" font-size="20">${opts.bankTitle}</text>
  <text x="472" y="65" text-anchor="end" fill="#94A3B8" font-family="monospace" font-size="13">TRANSFER ADVICE</text>

  <text x="260" y="130" text-anchor="middle" fill="#475569" font-family="sans-serif" font-size="14">Transaction Amount</text>
  <text x="260" y="${amtY}" text-anchor="middle" fill="${amtColor}" font-family="monospace" font-weight="700" font-size="${amtSize}">${opts.amountText}</text>
  ${opts.amountWords ? `<text x="260" y="204" text-anchor="middle" fill="#64748B" font-family="sans-serif" font-size="12">${opts.amountWords}</text>` : ''}

  <rect x="195" y="220" width="130" height="28" rx="4" fill="#DCFCE7"/>
  <text x="260" y="239" text-anchor="middle" fill="#166534" font-family="sans-serif" font-weight="700" font-size="13">${opts.statusText}</text>

  <line x1="48" y1="272" x2="472" y2="272" stroke="#E2E8F0" stroke-width="1.5"/>

  <text x="48" y="310" fill="#64748B" font-family="sans-serif" font-size="13">Beneficiary Name</text>
  <text x="472" y="310" text-anchor="end" fill="#0F172A" font-family="sans-serif" font-weight="700" font-size="15">${opts.recipient}</text>

  <text x="48" y="352" fill="#64748B" font-family="sans-serif" font-size="13">Beneficiary Account</text>
  <text x="472" y="352" text-anchor="end" fill="#0F172A" font-family="monospace" font-size="14">******${opts.accountLast4} · ${opts.recipientBank}</text>

  <text x="48" y="394" fill="#64748B" font-family="sans-serif" font-size="13">Sender</text>
  <text x="472" y="394" text-anchor="end" fill="#0F172A" font-family="sans-serif" font-size="14">${opts.sender} (${opts.senderBank})</text>

  <text x="48" y="436" fill="#64748B" font-family="sans-serif" font-size="13">Date &amp; Time (WAT)</text>
  <text x="472" y="436" text-anchor="end" fill="#0F172A" font-family="monospace" font-size="14">${opts.dateText}</text>

  ${opts.sessionId ? `
  <text x="48" y="486" fill="#64748B" font-family="sans-serif" font-size="13">NIP Session ID</text>
  <text x="48" y="508" fill="#0F172A" font-family="monospace" font-size="13">${opts.sessionId}</text>
  ` : ''}

  ${opts.reference ? `
  <text x="48" y="546" fill="#64748B" font-family="sans-serif" font-size="13">Processor Reference</text>
  <text x="48" y="568" fill="#0F172A" font-family="monospace" font-size="13">${opts.reference}</text>
  ` : ''}

  <line x1="48" y1="620" x2="472" y2="620" stroke="#E2E8F0" stroke-width="1.5"/>
  <text x="260" y="655" text-anchor="middle" fill="#94A3B8" font-family="monospace" font-size="11">SYNTHETIC DEMO RECEIPT · NOT A REAL BANK</text>
</svg>`;
}

async function main() {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });
  fs.mkdirSync(RECORDED_DIR, { recursive: true });

  const indexMap: Record<string, string> = {};

  // 1. Clean receipt with valid NIP session ID -> CONSISTENT
  const cleanSvg = buildReceiptSvg({
    bankTitle: 'HARBOUR BANK MOBILE',
    amountText: '₦25,000.00',
    recipient: 'ADA OKAFOR',
    accountLast4: '4821',
    sender: 'CHUKA ENO',
    senderBank: 'Harbour Bank',
    recipientBank: 'Iroko MFB',
    dateText: '30 Nov 2026, 10:42:11',
    sessionId: '000013261130104211123456789012',
    statusText: 'Successful',
    amountWords: 'Twenty Five Thousand Naira Only',
  });
  const cleanPng = await sharp(Buffer.from(cleanSvg)).png().toBuffer();
  fs.writeFileSync(path.join(FIXTURES_DIR, '01_clean_receipt.png'), cleanPng);
  const cleanHash = crypto.createHash('sha256').update(cleanPng).digest('hex');
  indexMap[cleanHash] = '01_clean.json';
  fs.writeFileSync(
    path.join(RECORDED_DIR, '01_clean.json'),
    JSON.stringify(
      {
        extraction: {
          amount_kobo: 2500000,
          currency: 'NGN',
          recipient_name: 'ADA OKAFOR',
          recipient_account_last4: '4821',
          sender_name: 'CHUKA ENO',
          sender_bank: 'Harbour Bank',
          recipient_bank: 'Iroko MFB',
          transaction_time: '2026-11-30T10:42:11+01:00',
          session_id: '000013261130104211123456789012',
          reference: null,
          status_text: 'Successful',
          amount_in_words: 'Twenty Five Thousand Naira Only',
          image_kind: 'transfer_receipt',
          field_confidence: { amount_kobo: 0.99, recipient_name: 0.98, transaction_time: 0.97 },
          field_boxes: {
            amount_kobo: [0.22, 0.19, 0.78, 0.25],
            recipient_name: [0.55, 0.38, 0.91, 0.42],
            transaction_time: [0.52, 0.55, 0.91, 0.59],
            session_id: [0.09, 0.64, 0.72, 0.68],
          },
        },
        inspection: {
          tamper_suspected: false,
          rationale: 'Consistent glyph metrics, kerning, and compression across all fields.',
          boxes: [],
        },
      },
      null,
      2
    )
  );

  // 2. Edited amount receipt (font size & baseline shift) -> FLAGGED
  const editedSvg = buildReceiptSvg({
    bankTitle: 'HARBOUR BANK MOBILE',
    amountText: '₦85,000.00',
    amountColor: '#000000',
    amountSize: 39,
    amountYOffset: -4,
    recipient: 'ADA OKAFOR',
    accountLast4: '4821',
    sender: 'CHUKA ENO',
    senderBank: 'Harbour Bank',
    recipientBank: 'Iroko MFB',
    dateText: '30 Nov 2026, 10:42:11',
    sessionId: '000013261130104211123456789012',
    statusText: 'Successful',
    amountWords: 'Twenty Five Thousand Naira Only',
  });
  const editedPng = await sharp(Buffer.from(editedSvg)).png().toBuffer();
  fs.writeFileSync(path.join(FIXTURES_DIR, '02_edited_amount.png'), editedPng);
  const editedHash = crypto.createHash('sha256').update(editedPng).digest('hex');
  indexMap[editedHash] = '02_edited.json';
  fs.writeFileSync(
    path.join(RECORDED_DIR, '02_edited.json'),
    JSON.stringify(
      {
        extraction: {
          amount_kobo: 8500000,
          currency: 'NGN',
          recipient_name: 'ADA OKAFOR',
          recipient_account_last4: '4821',
          sender_name: 'CHUKA ENO',
          sender_bank: 'Harbour Bank',
          recipient_bank: 'Iroko MFB',
          transaction_time: '2026-11-30T10:42:11+01:00',
          session_id: '000013261130104211123456789012',
          reference: null,
          status_text: 'Successful',
          amount_in_words: 'Twenty Five Thousand Naira Only',
          image_kind: 'transfer_receipt',
          field_confidence: { amount_kobo: 0.94, recipient_name: 0.98, transaction_time: 0.97 },
          field_boxes: {
            amount_kobo: [0.21, 0.18, 0.79, 0.25],
            recipient_name: [0.55, 0.38, 0.91, 0.42],
          },
        },
        inspection: {
          tamper_suspected: true,
          rationale: 'Amount digits exhibit vertical baseline shift (+4px) and heavier glyph weight than surrounding template.',
          boxes: [[0.21, 0.18, 0.79, 0.25]],
        },
      },
      null,
      2
    )
  );

  // 3. Clean receipt copy for cross-seller DUPLICATE demo
  fs.writeFileSync(path.join(FIXTURES_DIR, '03_duplicate_other_seller.png'), cleanPng);

  // 4. Wrong recipient receipt -> FLAGGED
  const wrongRecipSvg = buildReceiptSvg({
    bankTitle: 'IROKO MFB DIRECT',
    amountText: '₦25,000.00',
    recipient: 'EMEKA NWOSU',
    accountLast4: '9910',
    sender: 'CHUKA ENO',
    senderBank: 'Iroko MFB',
    recipientBank: 'Harbour Bank',
    dateText: '30 Nov 2026, 11:05:00',
    sessionId: '090110261130110500987654321011',
    statusText: 'Successful',
  });
  const wrongRecipPng = await sharp(Buffer.from(wrongRecipSvg)).png().toBuffer();
  fs.writeFileSync(path.join(FIXTURES_DIR, '04_wrong_recipient.png'), wrongRecipPng);
  const wrongRecipHash = crypto.createHash('sha256').update(wrongRecipPng).digest('hex');
  indexMap[wrongRecipHash] = '04_wrong_recipient.json';
  fs.writeFileSync(
    path.join(RECORDED_DIR, '04_wrong_recipient.json'),
    JSON.stringify(
      {
        extraction: {
          amount_kobo: 2500000,
          currency: 'NGN',
          recipient_name: 'EMEKA NWOSU',
          recipient_account_last4: '9910',
          sender_name: 'CHUKA ENO',
          sender_bank: 'Iroko MFB',
          recipient_bank: 'Harbour Bank',
          transaction_time: '2026-11-30T11:05:00+01:00',
          session_id: '090110261130110500987654321011',
          reference: null,
          status_text: 'Successful',
          amount_in_words: null,
          image_kind: 'transfer_receipt',
          field_confidence: { amount_kobo: 0.99, recipient_name: 0.99 },
          field_boxes: {
            recipient_name: [0.52, 0.38, 0.91, 0.42],
          },
        },
        inspection: { tamper_suspected: false, rationale: 'No visual anomalies.', boxes: [] },
      },
      null,
      2
    )
  );

  // 5. Flutterwave sandbox reference receipt -> CONFIRMED
  const flwSvg = buildReceiptSvg({
    bankTitle: 'FLUTTERWAVE CHECKOUT RECEIPT',
    amountText: '₦25,000.00',
    recipient: 'ADA OKAFOR',
    accountLast4: '4821',
    sender: 'CHUKA ENO',
    senderBank: 'Harbour Bank',
    recipientBank: 'Iroko MFB',
    dateText: '30 Nov 2026, 11:15:00',
    reference: 'FLW-MOCK-20261130-88421',
    statusText: 'Successful',
  });
  const flwPng = await sharp(Buffer.from(flwSvg)).png().toBuffer();
  fs.writeFileSync(path.join(FIXTURES_DIR, '05_flutterwave_verified.png'), flwPng);
  const flwHash = crypto.createHash('sha256').update(flwPng).digest('hex');
  indexMap[flwHash] = '05_flutterwave.json';
  fs.writeFileSync(
    path.join(RECORDED_DIR, '05_flutterwave.json'),
    JSON.stringify(
      {
        extraction: {
          amount_kobo: 2500000,
          currency: 'NGN',
          recipient_name: 'ADA OKAFOR',
          recipient_account_last4: '4821',
          sender_name: 'CHUKA ENO',
          sender_bank: 'Harbour Bank',
          recipient_bank: 'Iroko MFB',
          transaction_time: '2026-11-30T11:15:00+01:00',
          session_id: null,
          reference: 'FLW-MOCK-20261130-88421',
          status_text: 'Successful',
          amount_in_words: null,
          image_kind: 'transfer_receipt',
          field_confidence: { amount_kobo: 0.99, reference: 0.99 },
          field_boxes: {
            reference: [0.09, 0.72, 0.75, 0.76],
          },
        },
        inspection: { tamper_suspected: false, rationale: 'Clean checkout receipt.', boxes: [] },
      },
      null,
      2
    )
  );

  // 6. Blurry / incomplete screenshot -> NEED MORE
  const blurryPng = await sharp(cleanPng)
    .extract({ left: 80, top: 20, width: 320, height: 220 })
    .blur(5)
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(FIXTURES_DIR, '06_blurry_need_more.png'), blurryPng);
  const blurryHash = crypto.createHash('sha256').update(blurryPng).digest('hex');
  indexMap[blurryHash] = '06_blurry.json';
  fs.writeFileSync(
    path.join(RECORDED_DIR, '06_blurry.json'),
    JSON.stringify(
      {
        extraction: {
          amount_kobo: 2500000,
          currency: 'NGN',
          recipient_name: null,
          recipient_account_last4: null,
          sender_name: null,
          sender_bank: null,
          recipient_bank: null,
          transaction_time: null,
          session_id: null,
          reference: null,
          status_text: 'Successful',
          amount_in_words: null,
          image_kind: 'other',
          field_confidence: { amount_kobo: 0.52 },
          field_boxes: {},
        },
        inspection: { tamper_suspected: false, rationale: 'Image heavily cropped and blurred.', boxes: [] },
      },
      null,
      2
    )
  );

  fs.writeFileSync(path.join(RECORDED_DIR, 'index.json'), JSON.stringify(indexMap, null, 2));
  console.log('Generated all 6 synthetic fixtures + recorded replay responses.');
}

main();
