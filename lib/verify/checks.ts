import { formatNaira, hammingDistance } from './format';
import { CheckItem, ExtractedFields, VerificationContext } from './types';

export { formatNaira };

const TITLES = new Set([
  'MR',
  'MRS',
  'MISS',
  'MS',
  'ALHAJI',
  'ALHAJA',
  'CHIEF',
  'DR',
  'ENGR',
  'PASTOR',
  'REV',
]);

export function normalizeName(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !TITLES.has(t))
    .sort()
    .join(' ');
}

export function jaroWinkler(s1: string, s2: string): number {
  if (s1 === s2) return 1.0;
  if (!s1 || !s2) return 0.0;

  const matchDistance = Math.floor(Math.max(s1.length, s2.length) / 2) - 1;
  const s1Matches = new Array(s1.length).fill(false);
  const s2Matches = new Array(s2.length).fill(false);

  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, s2.length);
    for (let j = start; j < end; j++) {
      if (s2Matches[j]) continue;
      if (s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0.0;

  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < s1.length; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const jaro =
    (matches / s1.length + matches / s2.length + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  for (let i = 0; i < Math.min(4, s1.length, s2.length); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}


export function parseExpectation(input: string | null | undefined): {
  amount_kobo: number | null;
  note: string | null;
} {
  if (!input || !input.trim()) return { amount_kobo: null, note: null };
  const cleaned = input.trim();
  const match = cleaned.match(
    /(?:₦|ngn|n)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(k)?(?:\s+(?:for\s+)?(.+))?$/i
  );
  if (!match) return { amount_kobo: null, note: cleaned };

  let numeric = parseFloat(match[1].replace(/,/g, ''));
  if (match[2]?.toLowerCase() === 'k') numeric *= 1000;
  const amount_kobo = Number.isFinite(numeric) ? Math.round(numeric * 100) : null;
  const note = match[3]?.trim() || null;
  return { amount_kobo, note };
}

function wordsToKobo(words: string | null | undefined): number | null {
  if (!words) return null;
  const clean = words
    .toLowerCase()
    .replace(/naira|only|and|kobo|,|-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return null;

  const units: Record<string, number> = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  };
  const scales: Record<string, number> = {
    hundred: 100,
    thousand: 1000,
    million: 1000000,
  };

  let total = 0;
  let current = 0;
  let matchedAny = false;
  for (const token of clean.split(' ')) {
    if (token in units) {
      current += units[token];
      matchedAny = true;
    } else if (token === 'hundred') {
      current = (current || 1) * 100;
      matchedAny = true;
    } else if (token in scales) {
      total += (current || 1) * scales[token];
      current = 0;
      matchedAny = true;
    }
  }
  total += current;
  return matchedAny ? total * 100 : null;
}

export function runAllChecks(fields: ExtractedFields, ctx: VerificationContext): CheckItem[] {
  const checks: CheckItem[] = [];

  // C01: Completeness
  const hasId = Boolean(fields.reference || fields.session_id);
  const missing: string[] = [];
  if (fields.amount_kobo == null || fields.amount_kobo <= 0) missing.push('amount');
  if (!fields.recipient_name) missing.push('recipient');
  if (!fields.transaction_time) missing.push('timestamp');
  if (!hasId) missing.push('session ID or reference');

  checks.push({
    code: 'C01',
    label: 'Completeness',
    result: missing.length === 0 ? 'pass' : 'fail',
    severity: 'medium',
    detail:
      missing.length === 0
        ? 'Amount, recipient, timestamp, and identifier present.'
        : `Missing required fields: ${missing.join(', ')}.`,
    evidence: { values: { missing } },
  });

  // C02: Recipient match
  const normExtracted = normalizeName(fields.recipient_name);
  const normSeller = normalizeName(ctx.seller.account_name);
  const score = jaroWinkler(normExtracted, normSeller);
  if (!fields.recipient_name) {
    checks.push({
      code: 'C02',
      label: 'Recipient match',
      result: 'skip',
      severity: 'high',
      detail: 'Recipient name missing on receipt.',
      evidence: {},
    });
  } else if (score >= 0.88) {
    checks.push({
      code: 'C02',
      label: 'Recipient match',
      result: 'pass',
      severity: 'high',
      detail: `Matches ${ctx.seller.account_name} (${Math.round(score * 100)}% similarity).`,
      evidence: {
        values: { extracted: fields.recipient_name, expected: ctx.seller.account_name, similarity: Number(score.toFixed(3)) },
        boxes: fields.field_boxes.recipient_name ? [fields.field_boxes.recipient_name] : [],
      },
    });
  } else {
    checks.push({
      code: 'C02',
      label: 'Recipient match',
      result: 'fail',
      severity: 'high',
      detail: `Receipt shows "${fields.recipient_name}" instead of registered account "${ctx.seller.account_name}".`,
      evidence: {
        values: { extracted: fields.recipient_name, expected: ctx.seller.account_name, similarity: Number(score.toFixed(3)) },
        boxes: fields.field_boxes.recipient_name ? [fields.field_boxes.recipient_name] : [],
      },
    });
  }

  // C03: Amount match
  if (ctx.expectation?.amount_kobo == null || fields.amount_kobo == null) {
    checks.push({
      code: 'C03',
      label: 'Amount match',
      result: 'skip',
      severity: 'high',
      detail: ctx.expectation?.amount_kobo == null ? 'No expected amount entered.' : 'Amount missing.',
      evidence: {},
    });
  } else if (fields.amount_kobo === ctx.expectation.amount_kobo) {
    checks.push({
      code: 'C03',
      label: 'Amount match',
      result: 'pass',
      severity: 'high',
      detail: `Matches expected ${formatNaira(ctx.expectation.amount_kobo)}.`,
      evidence: {
        values: { expected_kobo: ctx.expectation.amount_kobo, actual_kobo: fields.amount_kobo },
        boxes: fields.field_boxes.amount_kobo ? [fields.field_boxes.amount_kobo] : [],
      },
    });
  } else {
    const diffKobo = Math.abs(fields.amount_kobo - ctx.expectation.amount_kobo);
    const dir = fields.amount_kobo < ctx.expectation.amount_kobo ? 'short by' : 'over by';
    checks.push({
      code: 'C03',
      label: 'Amount match',
      result: 'fail',
      severity: 'high',
      detail: `Receipt shows ${formatNaira(fields.amount_kobo)}, ${dir} ${formatNaira(diffKobo)} vs expected ${formatNaira(ctx.expectation.amount_kobo)}.`,
      evidence: {
        values: { expected_kobo: ctx.expectation.amount_kobo, actual_kobo: fields.amount_kobo, diff_kobo: diffKobo },
        boxes: fields.field_boxes.amount_kobo ? [fields.field_boxes.amount_kobo] : [],
      },
    });
  }

  // C04: Session ID structure (heuristic)
  if (!fields.session_id) {
    checks.push({
      code: 'C04',
      label: 'Session ID structure',
      result: 'skip',
      severity: 'low',
      detail: 'No NIP session ID present.',
      evidence: {},
    });
  } else if (!/^\d{30}$/.test(fields.session_id)) {
    checks.push({
      code: 'C04',
      label: 'Session ID structure',
      result: 'warn',
      severity: 'low',
      detail: `Non-30-digit session ID (${fields.session_id.length} chars); formats vary across institutions.`,
      evidence: {
        values: { session_id: fields.session_id },
        boxes: fields.field_boxes.session_id ? [fields.field_boxes.session_id] : [],
      },
    });
  } else {
    const instCode = fields.session_id.slice(0, 6);
    const tsPart = fields.session_id.slice(6, 18); // yyMMddHHmmss
    const mappedBank = ctx.institution_codes[instCode];
    const bankMismatch =
      mappedBank &&
      fields.sender_bank &&
      !fields.sender_bank.toLowerCase().includes(mappedBank.toLowerCase().split(' ')[0]);

    let timeDriftSec: number | null = null;
    if (fields.transaction_time) {
      const yy = 2000 + parseInt(tsPart.slice(0, 2), 10);
      const mm = parseInt(tsPart.slice(2, 4), 10) - 1;
      const dd = parseInt(tsPart.slice(4, 6), 10);
      const hh = parseInt(tsPart.slice(6, 8), 10);
      const min = parseInt(tsPart.slice(8, 10), 10);
      const ss = parseInt(tsPart.slice(10, 12), 10);
      const embeddedUtcMs = Date.UTC(yy, mm, dd, hh - 1, min, ss); // WAT is UTC+1
      const displayedMs = Date.parse(fields.transaction_time);
      if (!Number.isNaN(displayedMs)) {
        timeDriftSec = Math.round(Math.abs(embeddedUtcMs - displayedMs) / 1000);
      }
    }

    if (bankMismatch) {
      checks.push({
        code: 'C04',
        label: 'Session ID structure',
        result: 'fail',
        severity: 'high',
        detail: `Session prefix ${instCode} belongs to ${mappedBank}, but receipt shows ${fields.sender_bank}.`,
        evidence: {
          values: { instCode, mappedBank, sender_bank: fields.sender_bank },
          boxes: fields.field_boxes.session_id ? [fields.field_boxes.session_id] : [],
        },
      });
    } else if (timeDriftSec !== null && timeDriftSec > 120) {
      checks.push({
        code: 'C04',
        label: 'Session ID structure',
        result: 'fail',
        severity: 'high',
        detail: `Session ID timestamp differs from receipt time by ${timeDriftSec}s (>120s).`,
        evidence: {
          values: { tsPart, transaction_time: fields.transaction_time, drift_seconds: timeDriftSec },
          boxes: fields.field_boxes.session_id ? [fields.field_boxes.session_id] : [],
        },
      });
    } else {
      checks.push({
        code: 'C04',
        label: 'Session ID structure',
        result: 'pass',
        severity: 'low',
        detail: `Valid 30-digit NIP session ID${mappedBank ? ` (${mappedBank})` : ''}; timestamp aligns within 2 min.`,
        evidence: {
          values: { instCode, mappedBank, timeDriftSec },
          boxes: fields.field_boxes.session_id ? [fields.field_boxes.session_id] : [],
        },
      });
    }
  }

  // C05: Time plausibility
  if (!fields.transaction_time || Number.isNaN(Date.parse(fields.transaction_time))) {
    checks.push({
      code: 'C05',
      label: 'Time plausibility',
      result: 'skip',
      severity: 'medium',
      detail: 'Missing or unparseable timestamp.',
      evidence: {},
    });
  } else {
    const txMs = Date.parse(fields.transaction_time);
    const nowMs = Date.parse(ctx.now_iso);
    const diffMs = txMs - nowMs;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    if (diffMs > 5 * 60 * 1000) {
      checks.push({
        code: 'C05',
        label: 'Time plausibility',
        result: 'fail',
        severity: 'medium',
        detail: `Receipt timestamp is ${Math.round(diffMs / 60000)} minutes in the future.`,
        evidence: {
          values: { transaction_time: fields.transaction_time, now: ctx.now_iso },
          boxes: fields.field_boxes.transaction_time ? [fields.field_boxes.transaction_time] : [],
        },
      });
    } else if (nowMs - txMs > sevenDaysMs) {
      const daysOld = Math.floor((nowMs - txMs) / (24 * 60 * 60 * 1000));
      checks.push({
        code: 'C05',
        label: 'Time plausibility',
        result: 'info',
        severity: 'low',
        detail: `Stale receipt: dated ${daysOld} days ago.`,
        evidence: {
          values: { transaction_time: fields.transaction_time, days_old: daysOld },
          boxes: fields.field_boxes.transaction_time ? [fields.field_boxes.transaction_time] : [],
        },
      });
    } else {
      checks.push({
        code: 'C05',
        label: 'Time plausibility',
        result: 'pass',
        severity: 'low',
        detail: 'Timestamp is current and plausible.',
        evidence: { values: { transaction_time: fields.transaction_time } },
      });
    }
  }

  // C06: Exact duplicate
  const exactMatch = ctx.prior_fingerprints.find(
    (fp) =>
      fp.sha256 === ctx.sha256 ||
      (fields.session_id && fp.session_id === fields.session_id) ||
      (fields.reference && fp.reference === fields.reference)
  );

  if (!exactMatch) {
    checks.push({
      code: 'C06',
      label: 'Exact duplicate',
      result: 'pass',
      severity: 'high',
      detail: 'No prior submission shares this hash, session ID, or reference.',
      evidence: {},
    });
  } else if (exactMatch.seller_id === ctx.seller.id) {
    checks.push({
      code: 'C06',
      label: 'Exact duplicate',
      result: 'info',
      severity: 'low',
      detail: `You sent this earlier (${exactMatch.case_no}).`,
      evidence: { matched_submission_id: exactMatch.submission_id, matched_case_no: exactMatch.case_no },
    });
  } else {
    const gapMinutes = Math.max(
      1,
      Math.round(Math.abs(Date.parse(ctx.now_iso) - Date.parse(exactMatch.created_at)) / 60000)
    );
    checks.push({
      code: 'C06',
      label: 'Exact duplicate',
      result: 'fail',
      severity: 'high',
      detail: `Same receipt reached another seller (${exactMatch.case_no}, ${gapMinutes} min gap).`,
      evidence: {
        matched_submission_id: exactMatch.submission_id,
        matched_case_no: exactMatch.case_no,
        values: { gap_minutes: gapMinutes },
      },
    });
  }

  // C07: Near duplicate
  const nearMatch = ctx.prior_fingerprints.find((fp) => {
    if (fp.sha256 === ctx.sha256) return false;
    const dist = hammingDistance(ctx.phash, fp.phash);
    if (dist > 6) return false;
    const amountChanged =
      fp.amount_kobo !== null && fields.amount_kobo !== null && fp.amount_kobo !== fields.amount_kobo;
    const recipientChanged =
      Boolean(fp.recipient_norm && normExtracted && fp.recipient_norm !== normExtracted);
    return amountChanged || recipientChanged;
  });

  if (nearMatch) {
    const dist = hammingDistance(ctx.phash, nearMatch.phash);
    checks.push({
      code: 'C07',
      label: 'Near duplicate',
      result: 'fail',
      severity: 'high',
      detail: `Layout matches ${nearMatch.case_no} (dHash distance ${dist}/64) with altered amount or recipient.`,
      evidence: {
        matched_submission_id: nearMatch.submission_id,
        matched_case_no: nearMatch.case_no,
        values: { dhash_distance: dist, prior_amount_kobo: nearMatch.amount_kobo, current_amount_kobo: fields.amount_kobo },
        boxes: fields.field_boxes.amount_kobo ? [fields.field_boxes.amount_kobo] : [],
      },
    });
  } else {
    checks.push({
      code: 'C07',
      label: 'Near duplicate',
      result: 'pass',
      severity: 'high',
      detail: 'No edited near-duplicate found.',
      evidence: {},
    });
  }

  // C08: Visual tamper inspection + ELA (medium severity; never decisive alone)
  if (!ctx.visual_inspection) {
    checks.push({
      code: 'C08',
      label: 'Visual tamper inspection',
      result: 'skip',
      severity: 'medium',
      detail: 'Visual crop inspection skipped.',
      evidence: {},
    });
  } else if (ctx.visual_inspection.tamper_suspected) {
    checks.push({
      code: 'C08',
      label: 'Visual tamper inspection',
      result: 'warn',
      severity: 'medium',
      detail: ctx.visual_inspection.rationale,
      evidence: {
        boxes: ctx.visual_inspection.boxes,
        ela_hotspot_ratio: ctx.visual_inspection.ela_hotspot_ratio,
      },
    });
  } else {
    checks.push({
      code: 'C08',
      label: 'Visual tamper inspection',
      result: 'pass',
      severity: 'medium',
      detail: 'No font, baseline, or compression anomalies detected in field crops.',
      evidence: {
        ela_hotspot_ratio: ctx.visual_inspection.ela_hotspot_ratio,
      },
    });
  }

  // C09: Internal consistency
  const issues: string[] = [];
  if (fields.status_text && !/success|completed|approved|paid/i.test(fields.status_text)) {
    issues.push(`status reads "${fields.status_text}"`);
  }
  if (fields.currency && !['NGN', '₦'].includes(fields.currency.toUpperCase())) {
    issues.push(`unexpected currency ${fields.currency}`);
  }
  const parsedWordsKobo = wordsToKobo(fields.amount_in_words);
  if (parsedWordsKobo !== null && fields.amount_kobo !== null && parsedWordsKobo !== fields.amount_kobo) {
    issues.push(
      `amount digits (${formatNaira(fields.amount_kobo)}) disagree with amount in words (${formatNaira(parsedWordsKobo)})`
    );
  }

  if (issues.length > 0) {
    checks.push({
      code: 'C09',
      label: 'Internal consistency',
      result: 'fail',
      severity: 'high',
      detail: `Receipt contradicts itself: ${issues.join('; ')}.`,
      evidence: {
        values: { issues },
        boxes: fields.field_boxes.amount_kobo ? [fields.field_boxes.amount_kobo] : [],
      },
    });
  } else {
    checks.push({
      code: 'C09',
      label: 'Internal consistency',
      result: 'pass',
      severity: 'medium',
      detail: 'Status text, currency, and amount figures are internally consistent.',
      evidence: {},
    });
  }

  // C10: Flutterwave verification
  if (!ctx.flutterwave || !ctx.flutterwave.checked) {
    checks.push({
      code: 'C10',
      label: 'Flutterwave verification',
      result: 'skip',
      severity: 'high',
      detail: 'No Flutterwave reference present on receipt.',
      evidence: {},
    });
  } else if (ctx.flutterwave.verified) {
    checks.push({
      code: 'C10',
      label: 'Flutterwave verification',
      result: 'pass',
      severity: 'high',
      detail: ctx.flutterwave.detail || `Verified with Flutterwave (${ctx.flutterwave.tx_ref}).`,
      evidence: {
        values: {
          tx_ref: ctx.flutterwave.tx_ref,
          amount_kobo: ctx.flutterwave.amount_kobo,
          currency: ctx.flutterwave.currency,
        },
        boxes: fields.field_boxes.reference ? [fields.field_boxes.reference] : [],
      },
    });
  } else {
    checks.push({
      code: 'C10',
      label: 'Flutterwave verification',
      result: 'fail',
      severity: 'high',
      detail: ctx.flutterwave.detail || 'Flutterwave reference could not be verified as successful.',
      evidence: {
        values: { tx_ref: ctx.flutterwave.tx_ref },
        boxes: fields.field_boxes.reference ? [fields.field_boxes.reference] : [],
      },
    });
  }

  return checks;
}
