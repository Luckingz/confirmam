import fs from 'fs';
import path from 'path';
import { CheckItem, ExtractedFields, FingerprintRecord, Verdict } from '../verify/types';

export interface SellerRow {
  id: string;
  display_name: string;
  account_name: string;
  bank_name: string;
  language: string;
  telegram_chat_id: string | null;
  created_at: string;
}

export interface SubmissionRow {
  id: string;
  case_no: string;
  seller_id: string;
  channel: 'web' | 'telegram';
  image_key: string;
  sha256: string;
  phash: string;
  expected_amount_kobo: number | null;
  expected_note: string | null;
  status: 'processing' | 'completed' | 'error';
  verdict: Verdict | null;
  reasons: CheckItem[];
  ela_data_url?: string | null;
  created_at: string;
}

export interface ExtractionRow {
  id: string;
  submission_id: string;
  fields: ExtractedFields | null;
  model: string;
  latency_ms: number;
  raw: unknown;
}

export interface PaymentLinkRow {
  id: string;
  submission_id: string;
  tx_ref: string;
  url: string;
  amount_kobo: number;
  status: 'pending' | 'successful' | 'failed';
  flw_transaction_id: string | null;
  created_at: string;
}

export interface SellerFeedbackRow {
  id: string;
  submission_id: string;
  said: 'received' | 'not_received';
  created_at: string;
}

export interface DisputeRow {
  id: string;
  submission_id: string;
  status: 'open' | 'finalized';
  transcript: Array<{ question: string; answer: string }>;
  summary: {
    parties: string;
    timeline: string;
    evidence_list: string[];
    verified_vs_claimed: string;
    recommended_action: string;
  } | null;
  created_at: string;
}

export interface EventRow {
  id: string;
  submission_id: string;
  type: string;
  payload: Record<string, unknown>;
  at: string;
}

export interface StoreSchema {
  sellers: SellerRow[];
  submissions: SubmissionRow[];
  extractions: ExtractionRow[];
  checks: Array<CheckItem & { id: string; submission_id: string }>;
  fingerprints: FingerprintRecord[];
  payment_links: PaymentLinkRow[];
  seller_feedback: SellerFeedbackRow[];
  disputes: DisputeRow[];
  events: EventRow[];
  processed_flw_tx_ids: string[];
  telegram_pending_expectations: Record<string, string>;
}

const DB_PATH = path.join(process.cwd(), 'storage', 'db.json');

const DEFAULT_SELLERS: SellerRow[] = [
  {
    id: 'seller_ada',
    display_name: 'Ada Okafor (Fabrics)',
    account_name: 'ADA OKAFOR',
    bank_name: 'Iroko MFB',
    language: 'EN',
    telegram_chat_id: null,
    created_at: '2026-11-30T08:00:00+01:00',
  },
  {
    id: 'seller_ibrahim',
    display_name: 'Ibrahim Musa (Dispatch)',
    account_name: 'IBRAHIM MUSA',
    bank_name: 'Harbour Bank',
    language: 'PCM',
    telegram_chat_id: null,
    created_at: '2026-11-30T08:05:00+01:00',
  },
  {
    id: 'seller_bello',
    display_name: 'Mrs Bello (School Bursar)',
    account_name: 'FUNKE BELLO',
    bank_name: 'Harbour Bank',
    language: 'EN',
    telegram_chat_id: null,
    created_at: '2026-11-30T08:10:00+01:00',
  },
];

function initialStore(): StoreSchema {
  return {
    sellers: DEFAULT_SELLERS,
    submissions: [],
    extractions: [],
    checks: [],
    fingerprints: [],
    payment_links: [],
    seller_feedback: [],
    disputes: [],
    events: [],
    processed_flw_tx_ids: [],
    telegram_pending_expectations: {},
  };
}

export function readStore(): StoreSchema {
  try {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    if (!fs.existsSync(DB_PATH)) {
      const init = initialStore();
      fs.writeFileSync(DB_PATH, JSON.stringify(init, null, 2), 'utf-8');
      return init;
    }
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')) as StoreSchema;
    if (!parsed.sellers || parsed.sellers.length === 0) {
      parsed.sellers = DEFAULT_SELLERS;
    }
    return parsed;
  } catch {
    return initialStore();
  }
}

export function writeStore(data: StoreSchema): void {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

export function nextCaseNo(store: StoreSchema): string {
  const num = store.submissions.length + 1;
  return `CFM-${String(num).padStart(4, '0')}`;
}

export function appendEvent(
  store: StoreSchema,
  submissionId: string,
  type: string,
  payload: Record<string, unknown>
): void {
  store.events.push({
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    submission_id: submissionId,
    type,
    payload,
    at: new Date().toISOString(),
  });
}
