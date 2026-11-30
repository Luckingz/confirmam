import {
  CheckItem,
  EvaluationOutcome,
  ExtractedFields,
  VerificationContext,
  Verdict,
} from './types';

const SEVERITY_RANK: Record<string, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const RESULT_RANK: Record<string, number> = {
  fail: 4,
  warn: 3,
  info: 2,
  pass: 1,
  skip: 0,
};

export function rankReasons(checks: CheckItem[]): CheckItem[] {
  return [...checks]
    .filter((c) => c.result !== 'skip')
    .sort((a, b) => {
      const resDiff = (RESULT_RANK[b.result] ?? 0) - (RESULT_RANK[a.result] ?? 0);
      if (resDiff !== 0) return resDiff;
      return (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0);
    });
}

/**
 * Pure verification evaluator enforcing the honesty rule:
 * 1. NEED MORE if extraction unusable or C01 fails (never FLAGGED).
 * 2. Contradictions win: if Flutterwave verifies, but C02/C03 fails -> FLAGGED.
 * 3. DUPLICATE if C06 matched another seller's submission.
 * 4. FLAGGED if any high-severity fail other than C06 duplicate.
 * 5. CONFIRMED ONLY when Flutterwave verification succeeds or seller confirmed receipt in bank app.
 * 6. Otherwise CONSISTENT (never CONFIRMED from screenshot analysis alone).
 */
export function evaluate(
  _extraction: ExtractedFields | null,
  checks: CheckItem[],
  context: Pick<VerificationContext, 'extraction_valid' | 'flutterwave' | 'seller_confirmed'>
): EvaluationOutcome {
  const ranked = rankReasons(checks);

  // 1. NEED MORE check (never FLAGGED)
  const c01 = checks.find((c) => c.code === 'C01');
  if (!context.extraction_valid || (c01 && c01.result === 'fail')) {
    return {
      verdict: 'NEED MORE',
      reasons: ranked,
      confidence_label: 'Insufficient evidence',
    };
  }

  const c06 = checks.find((c) => c.code === 'C06');
  const isCrossSellerDuplicate = c06?.result === 'fail';

  const nonDuplicateHighFails = checks.filter(
    (c) => c.code !== 'C06' && c.severity === 'high' && c.result === 'fail'
  );

  // 2. Contradictions win (e.g., Flutterwave verified, but wrong recipient C02 or wrong amount C03)
  if (context.flutterwave?.verified && nonDuplicateHighFails.length > 0) {
    const contradictionCheck: CheckItem = {
      code: 'C10',
      label: 'Verification contradiction',
      result: 'fail',
      severity: 'high',
      detail: `Flutterwave confirmed payment, but ${nonDuplicateHighFails.map((f) => f.label.toLowerCase()).join(' and ')} failed.`,
      evidence: {},
    };
    return {
      verdict: 'FLAGGED',
      reasons: [contradictionCheck, ...ranked],
      confidence_label: 'Contradiction detected',
    };
  }

  // 3. DUPLICATE (C06 matched another seller)
  if (isCrossSellerDuplicate) {
    return {
      verdict: 'DUPLICATE',
      reasons: ranked,
      confidence_label: 'Cross-seller duplicate match',
    };
  }

  // 4. FLAGGED (at least one high-severity fail other than duplicate)
  if (nonDuplicateHighFails.length > 0) {
    return {
      verdict: 'FLAGGED',
      reasons: ranked,
      confidence_label: 'High-severity discrepancy',
    };
  }

  // 5. CONFIRMED (ONLY via Flutterwave rail verification or seller bank confirmation)
  const flwVerified = Boolean(context.flutterwave?.verified);
  const sellerConfirmed = Boolean(context.seller_confirmed);
  if (flwVerified || sellerConfirmed) {
    const verdict: Verdict = 'CONFIRMED';
    return {
      verdict,
      reasons: ranked,
      confidence_label: flwVerified ? 'Verified on Flutterwave rails' : 'Confirmed by seller bank check',
    };
  }

  // 6. CONSISTENT (screenshot passes checks, not independently verified)
  const hasWarnings = checks.some((c) => c.result === 'warn' || c.result === 'fail');
  return {
    verdict: 'CONSISTENT',
    reasons: ranked,
    confidence_label: hasWarnings ? 'Consistent with minor warnings (unverified)' : 'Consistent (not independently verified)',
  };
}
