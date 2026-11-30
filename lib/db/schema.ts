import { pgTable, text, bigint, integer, jsonb, timestamp, index } from 'drizzle-orm/pg-core';

export const sellers = pgTable('sellers', {
  id: text('id').primaryKey(),
  displayName: text('display_name').notNull(),
  accountName: text('account_name').notNull(),
  bankName: text('bank_name').notNull(),
  language: text('language').notNull().default('EN'),
  telegramChatId: text('telegram_chat_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const submissions = pgTable('submissions', {
  id: text('id').primaryKey(),
  caseNo: text('case_no').notNull().unique(),
  sellerId: text('seller_id').notNull().references(() => sellers.id),
  channel: text('channel').notNull().default('web'),
  imageKey: text('image_key').notNull(),
  sha256: text('sha256').notNull(),
  phash: text('phash').notNull(),
  expectedAmountKobo: bigint('expected_amount_kobo', { mode: 'number' }),
  expectedNote: text('expected_note'),
  status: text('status').notNull().default('processing'),
  verdict: text('verdict'),
  reasonsJson: jsonb('reasons_json'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const extractions = pgTable('extractions', {
  id: text('id').primaryKey(),
  submissionId: text('submission_id').notNull().references(() => submissions.id),
  fieldsJson: jsonb('fields_json').notNull(),
  model: text('model').notNull(),
  latencyMs: integer('latency_ms').notNull(),
  rawJson: jsonb('raw_json'),
});

export const checks = pgTable('checks', {
  id: text('id').primaryKey(),
  submissionId: text('submission_id').notNull().references(() => submissions.id),
  code: text('code').notNull(),
  label: text('label').notNull(),
  result: text('result').notNull(),
  severity: text('severity').notNull(),
  detail: text('detail').notNull(),
  evidenceJson: jsonb('evidence_json'),
  durationMs: integer('duration_ms').notNull(),
});

export const fingerprints = pgTable(
  'fingerprints',
  {
    id: text('id').primaryKey(),
    submissionId: text('submission_id').notNull().references(() => submissions.id),
    sellerId: text('seller_id').notNull(),
    sha256: text('sha256').notNull(),
    phash: text('phash').notNull(),
    sessionId: text('session_id'),
    reference: text('reference'),
    amountKobo: bigint('amount_kobo', { mode: 'number' }),
    recipientNorm: text('recipient_norm'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_fp_sha256').on(table.sha256),
    index('idx_fp_session').on(table.sessionId),
    index('idx_fp_ref').on(table.reference),
    index('idx_fp_phash').on(table.phash),
  ]
);

export const paymentLinks = pgTable('payment_links', {
  id: text('id').primaryKey(),
  submissionId: text('submission_id').notNull().references(() => submissions.id),
  txRef: text('tx_ref').notNull().unique(),
  url: text('url').notNull(),
  amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
  status: text('status').notNull().default('pending'),
  flwTransactionId: text('flw_transaction_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sellerFeedback = pgTable('seller_feedback', {
  id: text('id').primaryKey(),
  submissionId: text('submission_id').notNull().references(() => submissions.id),
  said: text('said').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const disputes = pgTable('disputes', {
  id: text('id').primaryKey(),
  submissionId: text('submission_id').notNull().references(() => submissions.id),
  status: text('status').notNull().default('open'),
  transcriptJson: jsonb('transcript_json').notNull(),
  summaryJson: jsonb('summary_json'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const events = pgTable('events', {
  id: text('id').primaryKey(),
  submissionId: text('submission_id').notNull(),
  type: text('type').notNull(),
  payloadJson: jsonb('payload_json').notNull(),
  at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
});
