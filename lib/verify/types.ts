export type Box = [number, number, number, number]; // [x1, y1, x2, y2] normalized 0..1

export interface ExtractedFields {
  amount_kobo: number | null;
  currency: string | null;
  recipient_name: string | null;
  recipient_account_last4: string | null;
  sender_name: string | null;
  sender_bank: string | null;
  recipient_bank: string | null;
  transaction_time: string | null;
  session_id: string | null;
  reference: string | null;
  status_text: string | null;
  amount_in_words: string | null;
  image_kind: 'transfer_receipt' | 'sms_alert' | 'other';
  field_confidence: Record<string, number>;
  field_boxes: Record<string, Box>;
}

export type CheckResultStatus = 'pass' | 'fail' | 'warn' | 'skip' | 'info';
export type CheckSeverity = 'high' | 'medium' | 'low';

export interface CheckEvidence {
  values?: Record<string, unknown>;
  boxes?: Box[];
  ela_hotspot_ratio?: number;
  matched_submission_id?: string;
  matched_case_no?: string;
}

export interface CheckItem {
  code: 'C01' | 'C02' | 'C03' | 'C04' | 'C05' | 'C06' | 'C07' | 'C08' | 'C09' | 'C10';
  label: string;
  result: CheckResultStatus;
  severity: CheckSeverity;
  detail: string;
  evidence: CheckEvidence;
  duration_ms?: number;
}

export type Verdict = 'CONFIRMED' | 'CONSISTENT' | 'FLAGGED' | 'DUPLICATE' | 'NEED MORE';

export interface FingerprintRecord {
  submission_id: string;
  case_no: string;
  seller_id: string;
  sha256: string;
  phash: string;
  session_id: string | null;
  reference: string | null;
  amount_kobo: number | null;
  recipient_norm: string | null;
  created_at: string;
}

export interface VerificationContext {
  seller: {
    id: string;
    account_name: string;
    bank_name: string;
  };
  expectation?: {
    amount_kobo: number | null;
    note: string | null;
  };
  now_iso: string;
  sha256: string;
  phash: string;
  prior_fingerprints: FingerprintRecord[];
  institution_codes: Record<string, string>;
  visual_inspection?: {
    tamper_suspected: boolean;
    rationale: string;
    boxes: Box[];
    ela_hotspot_ratio: number;
  };
  flutterwave?: {
    checked: boolean;
    verified: boolean;
    amount_kobo?: number;
    currency?: string;
    tx_ref?: string;
    detail?: string;
  };
  seller_confirmed?: boolean;
  extraction_valid: boolean;
}

export interface EvaluationOutcome {
  verdict: Verdict;
  reasons: CheckItem[];
  confidence_label: string;
}
