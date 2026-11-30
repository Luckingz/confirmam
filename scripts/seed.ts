import fs from 'fs';
import path from 'path';
import { createSubmissionRecord, runVerificationPipeline } from '../lib/pipeline';

async function seed() {
  const cleanPath = path.join(process.cwd(), 'fixtures', '01_clean_receipt.png');
  if (!fs.existsSync(cleanPath)) {
    console.error('Run `npm run fixtures` first.');
    process.exit(1);
  }

  const buf = fs.readFileSync(cleanPath);
  const sub = createSubmissionRecord({
    imageBuffer: buf,
    fileName: '01_clean_receipt.png',
    mimeType: 'image/png',
    sellerId: 'seller_ada',
    channel: 'web',
    expectationText: '25000 for 2 wigs',
  });

  await runVerificationPipeline(sub.id, buf, 'image/png');
  console.log(`Seeded initial case ${sub.case_no} (${sub.id})`);
}

seed();
