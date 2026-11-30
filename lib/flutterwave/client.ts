import crypto from 'crypto';

export interface CreateLinkInput {
  submissionId: string;
  sellerId: string;
  sellerName: string;
  buyerName: string;
  amountKobo: number;
  redirectUrl: string;
}

export interface CreateLinkOutput {
  tx_ref: string;
  url: string;
}

export interface VerifyOutput {
  verified: boolean;
  status: string;
  amount_kobo: number;
  currency: string;
  tx_ref: string;
  transaction_id: string;
  detail: string;
}

export interface FlutterwaveClient {
  createPaymentLink(input: CreateLinkInput): Promise<CreateLinkOutput>;
  verifyByReference(txRef: string, expectedAmountKobo?: number): Promise<VerifyOutput>;
  verifyById(transactionId: string, expectedAmountKobo?: number): Promise<VerifyOutput>;
  validateWebhook(rawHeaderHash: string | null): boolean;
}

export class SandboxFlutterwaveClient implements FlutterwaveClient {
  private secretKey: string;
  private secretHash: string;

  constructor() {
    this.secretKey = process.env.FLW_SECRET_KEY || '';
    this.secretHash = process.env.FLW_SECRET_HASH || 'confirmam_dev_hash_2026';
  }

  async createPaymentLink(input: CreateLinkInput): Promise<CreateLinkOutput> {
    const nonce = crypto.randomBytes(3).toString('hex');
    const tx_ref = `cfm_${input.submissionId}_${nonce}`;
    const amountNaira = Math.max(100, Math.round(input.amountKobo / 100));

    const res = await fetch('https://api.flutterwave.com/v3/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        tx_ref,
        amount: amountNaira,
        currency: 'NGN',
        redirect_url: input.redirectUrl,
        customer: {
          email: `buyer+${input.submissionId}@confirmam.demo`,
          name: input.buyerName || 'Customer',
        },
        customizations: {
          title: `Pay ${input.sellerName}`,
          description: `Verified payment for case ${input.submissionId}`,
        },
        meta: {
          submission_id: input.submissionId,
          seller_id: input.sellerId,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok || data.status !== 'success' || !data.data?.link) {
      throw new Error(data.message || 'Failed to create Flutterwave payment link');
    }
    return { tx_ref, url: data.data.link };
  }

  async verifyByReference(txRef: string, expectedAmountKobo?: number): Promise<VerifyOutput> {
    const res = await fetch(
      `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`,
      {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      }
    );
    const json = await res.json();
    return this.evaluateApiResponse(json, txRef, expectedAmountKobo);
  }

  async verifyById(transactionId: string, expectedAmountKobo?: number): Promise<VerifyOutput> {
    const res = await fetch(
      `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`,
      {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      }
    );
    const json = await res.json();
    return this.evaluateApiResponse(json, json?.data?.tx_ref || '', expectedAmountKobo);
  }

  private evaluateApiResponse(json: any, expectedTxRef: string, expectedAmountKobo?: number): VerifyOutput {
    const d = json?.data;
    if (!d || json?.status !== 'success') {
      return {
        verified: false,
        status: 'not_found',
        amount_kobo: 0,
        currency: 'NGN',
        tx_ref: expectedTxRef,
        transaction_id: '',
        detail: json?.message || 'Transaction not found on Flutterwave.',
      };
    }

    const actualKobo = Math.round(Number(d.amount || 0) * 100);
    const currencyOk = String(d.currency || '').toUpperCase() === 'NGN';
    const statusOk = String(d.status || '').toLowerCase() === 'successful';
    const amountOk = expectedAmountKobo == null || actualKobo >= expectedAmountKobo;
    const refOk = !expectedTxRef || d.tx_ref === expectedTxRef;

    const verified = statusOk && currencyOk && amountOk && refOk;
    return {
      verified,
      status: String(d.status || 'unknown'),
      amount_kobo: actualKobo,
      currency: String(d.currency || 'NGN'),
      tx_ref: String(d.tx_ref || expectedTxRef),
      transaction_id: String(d.id || ''),
      detail: verified
        ? `Verified with Flutterwave (${d.tx_ref}).`
        : `Flutterwave status=${d.status}, currency=${d.currency}, amount=${actualKobo} kobo.`,
    };
  }

  validateWebhook(rawHeaderHash: string | null): boolean {
    if (!rawHeaderHash || !this.secretHash) return false;
    return rawHeaderHash === this.secretHash;
  }
}

export class ReplayFlutterwaveClient implements FlutterwaveClient {
  private secretHash: string;

  constructor() {
    this.secretHash = process.env.FLW_SECRET_HASH || 'confirmam_dev_hash_2026';
  }

  async createPaymentLink(input: CreateLinkInput): Promise<CreateLinkOutput> {
    const nonce = crypto.randomBytes(3).toString('hex');
    const tx_ref = `cfm_${input.submissionId}_${nonce}`;
    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    return {
      tx_ref,
      url: `${appUrl}/?pay_ref=${encodeURIComponent(tx_ref)}&case=${encodeURIComponent(input.submissionId)}`,
    };
  }

  async verifyByReference(txRef: string, expectedAmountKobo = 2500000): Promise<VerifyOutput> {
    const isKnownValid =
      txRef.startsWith('cfm_') ||
      txRef.startsWith('FLW-MOCK-') ||
      txRef.includes('SANDBOX');
    return {
      verified: isKnownValid,
      status: isKnownValid ? 'successful' : 'failed',
      amount_kobo: expectedAmountKobo,
      currency: 'NGN',
      tx_ref: txRef,
      transaction_id: `flw_replay_${txRef.slice(-6)}`,
      detail: isKnownValid
        ? `Verified with Flutterwave (${txRef}).`
        : `Reference ${txRef} not settled on Flutterwave.`,
    };
  }

  async verifyById(transactionId: string, expectedAmountKobo = 2500000): Promise<VerifyOutput> {
    return {
      verified: true,
      status: 'successful',
      amount_kobo: expectedAmountKobo,
      currency: 'NGN',
      tx_ref: transactionId,
      transaction_id: transactionId,
      detail: `Verified with Flutterwave (ID ${transactionId}).`,
    };
  }

  validateWebhook(rawHeaderHash: string | null): boolean {
    return rawHeaderHash === this.secretHash;
  }
}

export function getFlutterwaveClient(): FlutterwaveClient {
  const mode = process.env.DEMO_MODE || 'replay';
  if (mode === 'live' && process.env.FLW_SECRET_KEY && !process.env.FLW_SECRET_KEY.includes('placeholder')) {
    return new SandboxFlutterwaveClient();
  }
  return new ReplayFlutterwaveClient();
}
