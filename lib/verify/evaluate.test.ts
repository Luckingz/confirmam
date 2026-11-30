import { describe, expect, it } from 'vitest';
import institutionCodes from '../../data/institution-codes.json';
import { evaluate, parseExpectation, runAllChecks } from './index';
import { ExtractedFields, VerificationContext } from './types';

const baseFields: ExtractedFields = {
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
  field_confidence: { amount_kobo: 0.99 },
  field_boxes: { amount_kobo: [0.1, 0.2, 0.8, 0.3] },
};

const baseCtx: VerificationContext = {
  seller: { id: 'seller_ada', account_name: 'ADA OKAFOR', bank_name: 'Iroko MFB' },
  expectation: { amount_kobo: 2500000, note: '2 wigs' },
  now_iso: '2026-11-30T10:45:00+01:00',
  sha256: 'hash_clean_1',
  phash: '0000000000000000',
  prior_fingerprints: [],
  institution_codes: institutionCodes,
  extraction_valid: true,
};

describe('ConfirmAm verification engine', () => {
  it('parses single-line seller expectations cleanly', () => {
    expect(parseExpectation('25000 for 2 wigs')).toEqual({
      amount_kobo: 2500000,
      note: '2 wigs',
    });
    expect(parseExpectation('₦12,500.50 ankara')).toEqual({
      amount_kobo: 1250050,
      note: 'ankara',
    });
  });

  it('never issues CONFIRMED from screenshot analysis alone (honesty rule)', () => {
    const checks = runAllChecks(baseFields, baseCtx);
    const outcome = evaluate(baseFields, checks, baseCtx);
    expect(outcome.verdict).toBe('CONSISTENT');
  });

  it('issues CONFIRMED when Flutterwave verifies the transaction', () => {
    const ctx: VerificationContext = {
      ...baseCtx,
      flutterwave: {
        checked: true,
        verified: true,
        amount_kobo: 2500000,
        currency: 'NGN',
        tx_ref: 'cfm_001_abc',
      },
    };
    const checks = runAllChecks(baseFields, ctx);
    const outcome = evaluate(baseFields, checks, ctx);
    expect(outcome.verdict).toBe('CONFIRMED');
  });

  it('issues CONFIRMED when seller confirms receipt in bank app', () => {
    const ctx: VerificationContext = { ...baseCtx, seller_confirmed: true };
    const checks = runAllChecks(baseFields, ctx);
    const outcome = evaluate(baseFields, checks, ctx);
    expect(outcome.verdict).toBe('CONFIRMED');
  });

  it('contradictions win: Flutterwave verified + wrong recipient -> FLAGGED', () => {
    const fields = { ...baseFields, recipient_name: 'EMMA NWOSU' };
    const ctx: VerificationContext = {
      ...baseCtx,
      flutterwave: { checked: true, verified: true, amount_kobo: 2500000, currency: 'NGN', tx_ref: 'cfm_001' },
    };
    const checks = runAllChecks(fields, ctx);
    const outcome = evaluate(fields, checks, ctx);
    expect(outcome.verdict).toBe('FLAGGED');
    expect(outcome.reasons[0].detail).toContain('Flutterwave confirmed payment');
  });

  it('flags edited near-duplicate receipts (C07)', () => {
    const editedFields = { ...baseFields, amount_kobo: 8500000, amount_in_words: null };
    const ctx: VerificationContext = {
      ...baseCtx,
      sha256: 'hash_edited_2',
      phash: '0000000000000003', // Hamming distance 2 <= 6
      expectation: { amount_kobo: 8500000, note: 'fabric' },
      prior_fingerprints: [
        {
          submission_id: 'sub_1',
          case_no: 'CFM-0001',
          seller_id: 'seller_ada',
          sha256: 'hash_clean_1',
          phash: '0000000000000000',
          session_id: '000013261130104211123456789012',
          reference: null,
          amount_kobo: 2500000,
          recipient_norm: 'ADA OKAFOR',
          created_at: '2026-11-30T10:43:00+01:00',
        },
      ],
    };
    const checks = runAllChecks(editedFields, ctx);
    const outcome = evaluate(editedFields, checks, ctx);
    expect(outcome.verdict).toBe('FLAGGED');
    expect(outcome.reasons[0].code).toBe('C07');
  });

  it('returns DUPLICATE when same receipt reaches a second seller (C06)', () => {
    const ctx: VerificationContext = {
      ...baseCtx,
      seller: { id: 'seller_ibrahim', account_name: 'IBRAHIM MUSA', bank_name: 'Harbour Bank' },
      prior_fingerprints: [
        {
          submission_id: 'sub_1',
          case_no: 'CFM-0001',
          seller_id: 'seller_ada',
          sha256: 'hash_clean_1',
          phash: '0000000000000000',
          session_id: '000013261130104211123456789012',
          reference: null,
          amount_kobo: 2500000,
          recipient_norm: 'ADA OKAFOR',
          created_at: '2026-11-30T10:43:00+01:00',
        },
      ],
    };
    const checks = runAllChecks(baseFields, ctx);
    const outcome = evaluate(baseFields, checks, ctx);
    expect(outcome.verdict).toBe('DUPLICATE');
    expect(outcome.reasons[0].code).toBe('C06');
  });

  it('returns NEED MORE and never FLAGGED when C01 completeness fails', () => {
    const incompleteFields: ExtractedFields = {
      ...baseFields,
      amount_kobo: null,
      session_id: null,
      reference: null,
    };
    const checks = runAllChecks(incompleteFields, baseCtx);
    const outcome = evaluate(incompleteFields, checks, baseCtx);
    expect(outcome.verdict).toBe('NEED MORE');
  });

  it('detects NIP session ID institution and timestamp mismatch (C04)', () => {
    const badSessionFields: ExtractedFields = {
      ...baseFields,
      session_id: '000015261130124211123456789012', // 000015 = Zenith, not Harbour Bank
    };
    const checks = runAllChecks(badSessionFields, baseCtx);
    const c04 = checks.find((c) => c.code === 'C04');
    expect(c04?.result).toBe('fail');
    expect(c04?.severity).toBe('high');
  });
});
