import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import institutionCodes from '../data/institution-codes.json';
import { computeEla, cropNormalizedBox } from './ela';
import { computeDHash } from './phash';
import { extractReceiptFields, inspectVisualCrops } from './llm/gemini';
import { getFlutterwaveClient } from './flutterwave/client';
import {
  appendEvent,
  nextCaseNo,
  readStore,
  SubmissionRow,
  writeStore,
} from './db/store';
import {
  Box,
  CheckItem,
  evaluate,
  normalizeName,
  parseExpectation,
  runAllChecks,
  VerificationContext,
} from './verify';

// Global event bus so SSE listeners receive live pipeline & webhook updates immediately
const globalForBus = globalThis as unknown as { confirmAmBus?: EventEmitter };
export const pipelineBus = globalForBus.confirmAmBus || new EventEmitter();
pipelineBus.setMaxListeners(100);
if (!globalForBus.confirmAmBus) globalForBus.confirmAmBus = pipelineBus;

export function saveImageToStorage(buffer: Buffer, originalName: string): string {
  const ext = path.extname(originalName || '.png') || '.png';
  const key = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  const uploadDir = path.join(process.cwd(), 'storage', 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  fs.writeFileSync(path.join(uploadDir, key), buffer);
  return key;
}

export function createSubmissionRecord(params: {
  imageBuffer: Buffer;
  fileName: string;
  mimeType: string;
  sellerId: string;
  channel: 'web' | 'telegram';
  expectationText?: string | null;
}): SubmissionRow {
  const store = readStore();
  const seller = store.sellers.find((s) => s.id === params.sellerId) || store.sellers[0];
  const sha256 = crypto.createHash('sha256').update(params.imageBuffer).digest('hex');
  const imageKey = saveImageToStorage(params.imageBuffer, params.fileName);
  const parsedExp = parseExpectation(params.expectationText);
  const id = `sub_${crypto.randomBytes(5).toString('hex')}`;
  const caseNo = nextCaseNo(store);

  const sub: SubmissionRow = {
    id,
    case_no: caseNo,
    seller_id: seller.id,
    channel: params.channel,
    image_key: imageKey,
    sha256,
    phash: '0000000000000000',
    expected_amount_kobo: parsedExp.amount_kobo,
    expected_note: parsedExp.note,
    status: 'processing',
    verdict: null,
    reasons: [],
    ela_data_url: null,
    created_at: new Date().toISOString(),
  };

  store.submissions.unshift(sub);
  appendEvent(store, id, 'submission_created', { case_no: caseNo, seller_id: seller.id, channel: params.channel });
  writeStore(store);

  // Run pipeline asynchronously so POST returns submissionId immediately and SSE streams every stage
  setImmediate(() => {
    runVerificationPipeline(id, params.imageBuffer, params.mimeType).catch((err) => {
      console.error('Pipeline error:', err);
    });
  });

  return sub;
}

export async function runVerificationPipeline(
  submissionId: string,
  imageBuffer: Buffer,
  mimeType: string
): Promise<void> {
  const emit = (event: string, data: Record<string, unknown>) => {
    pipelineBus.emit(`sub:${submissionId}`, { event, data });
  };

  // Stage 1: Perceptual dHash + ELA
  const t0 = Date.now();
  const phash = await computeDHash(imageBuffer);
  const ela = await computeEla(imageBuffer);
  {
    const s = readStore();
    const row = s.submissions.find((x) => x.id === submissionId);
    if (row) {
      row.phash = phash;
      row.ela_data_url = ela.elaDataUrl;
      writeStore(s);
    }
  }
  emit('stage', { stage: 'fingerprint', duration_ms: Date.now() - t0, phash, ela_hotspot_ratio: ela.hotspotRatio });

  // Stage 2: Vision Extraction
  const t1 = Date.now();
  const storeSnap = readStore();
  const sub = storeSnap.submissions.find((x) => x.id === submissionId);
  if (!sub) return;
  const seller = storeSnap.sellers.find((s) => s.id === sub.seller_id) || storeSnap.sellers[0];

  const extracted = await extractReceiptFields(imageBuffer, mimeType, sub.sha256);
  {
    const s = readStore();
    s.extractions.push({
      id: `ext_${crypto.randomBytes(4).toString('hex')}`,
      submission_id: submissionId,
      fields: extracted.fields,
      model: extracted.model,
      latency_ms: extracted.latencyMs,
      raw: extracted.raw,
    });
    appendEvent(s, submissionId, 'extracted', { valid: extracted.valid, model: extracted.model, latency_ms: extracted.latencyMs });
    writeStore(s);
  }
  emit('extracted', {
    stage: 'extraction',
    duration_ms: Date.now() - t1,
    valid: extracted.valid,
    fields: extracted.fields,
  });

  // If extraction failed, degrade cleanly to NEED MORE
  if (!extracted.valid || !extracted.fields) {
    const outcome = evaluate(null, [], { extraction_valid: false });
    const s = readStore();
    const row = s.submissions.find((x) => x.id === submissionId);
    if (row) {
      row.status = 'completed';
      row.verdict = outcome.verdict;
      row.reasons = outcome.reasons;
      appendEvent(s, submissionId, 'verdict_issued', { verdict: outcome.verdict });
      writeStore(s);
    }
    emit('verdict', { verdict: outcome.verdict, reasons: outcome.reasons, confidence_label: outcome.confidence_label });
    return;
  }

  // Stage 3: Crop visual inspection (C08)
  const t2 = Date.now();
  const cropTargets: Array<{ label: string; box: Box }> = [];
  for (const key of ['amount_kobo', 'recipient_name', 'transaction_time'] as const) {
    const b = extracted.fields.field_boxes?.[key];
    if (b) cropTargets.push({ label: key, box: b });
  }
  const crops = await Promise.all(
    cropTargets.map(async (c) => ({
      label: c.label,
      box: c.box,
      buffer: await cropNormalizedBox(imageBuffer, c.box),
    }))
  );
  const visualResult = await inspectVisualCrops(crops, ela.hotspotRatio, sub.sha256);
  emit('stage', {
    stage: 'visual_inspection',
    duration_ms: Date.now() - t2,
    tamper_suspected: visualResult.tamper_suspected,
  });

  // Stage 4: Flutterwave verification if reference present (C10)
  const t3 = Date.now();
  let flwContext: VerificationContext['flutterwave'] = { checked: false, verified: false };
  const ref = extracted.fields.reference;
  if (ref && /^(FLW|CFM_|TXN)/i.test(ref)) {
    const flw = getFlutterwaveClient();
    const ver = await flw.verifyByReference(ref, sub.expected_amount_kobo ?? extracted.fields.amount_kobo ?? undefined);
    flwContext = {
      checked: true,
      verified: ver.verified,
      amount_kobo: ver.amount_kobo,
      currency: ver.currency,
      tx_ref: ver.tx_ref,
      detail: ver.detail,
    };
  }
  emit('stage', { stage: 'rails_check', duration_ms: Date.now() - t3, checked: flwContext.checked });

  // Stage 5: Run deterministic & composite checks C01..C10
  const t4 = Date.now();
  const currentStore = readStore();
  const ctx: VerificationContext = {
    seller: {
      id: seller.id,
      account_name: seller.account_name,
      bank_name: seller.bank_name,
    },
    expectation: {
      amount_kobo: sub.expected_amount_kobo,
      note: sub.expected_note,
    },
    now_iso: new Date().toISOString(),
    sha256: sub.sha256,
    phash,
    prior_fingerprints: currentStore.fingerprints,
    institution_codes: institutionCodes,
    visual_inspection: {
      tamper_suspected: visualResult.tamper_suspected,
      rationale: visualResult.rationale,
      boxes: visualResult.boxes,
      ela_hotspot_ratio: ela.hotspotRatio,
    },
    flutterwave: flwContext,
    extraction_valid: true,
  };

  const checks: CheckItem[] = runAllChecks(extracted.fields, ctx);
  for (const chk of checks) {
    emit('check', { check: chk });
  }

  // Stage 6: Evaluate final verdict & persist fingerprint
  const outcome = evaluate(extracted.fields, checks, ctx);
  const finalStore = readStore();
  const row = finalStore.submissions.find((x) => x.id === submissionId);
  if (row) {
    row.status = 'completed';
    row.verdict = outcome.verdict;
    row.reasons = outcome.reasons;
  }

  for (const chk of checks) {
    finalStore.checks.push({
      ...chk,
      id: `chk_${crypto.randomBytes(4).toString('hex')}`,
      submission_id: submissionId,
      duration_ms: Date.now() - t4,
    });
  }

  finalStore.fingerprints.push({
    submission_id: submissionId,
    case_no: sub.case_no,
    seller_id: seller.id,
    sha256: sub.sha256,
    phash,
    session_id: extracted.fields.session_id,
    reference: extracted.fields.reference,
    amount_kobo: extracted.fields.amount_kobo,
    recipient_norm: normalizeName(extracted.fields.recipient_name),
    created_at: sub.created_at,
  });

  appendEvent(finalStore, submissionId, 'verdict_issued', {
    verdict: outcome.verdict,
    amount_kobo: extracted.fields.amount_kobo,
    seller_id: seller.id,
  });
  writeStore(finalStore);

  emit('verdict', {
    verdict: outcome.verdict,
    reasons: outcome.reasons,
    confidence_label: outcome.confidence_label,
  });
}
