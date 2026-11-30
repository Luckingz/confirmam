'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LangCode, STRINGS } from '@/data/strings';
import { formatNaira } from '@/lib/verify/format';
import { Box, CheckItem, ExtractedFields, Verdict } from '@/lib/verify/types';
import { CheckGlyph } from './CheckGlyph';
import { Stamp } from './Stamp';
import styles from './DeskConsole.module.css';

interface Seller {
  id: string;
  display_name: string;
  account_name: string;
  bank_name: string;
  language: string;
}

interface SubmissionSummary {
  id: string;
  case_no: string;
  seller_id: string;
  channel: string;
  image_key: string;
  expected_amount_kobo: number | null;
  expected_note: string | null;
  status: string;
  verdict: Verdict | null;
  reasons: CheckItem[];
  ela_data_url?: string | null;
  created_at: string;
}

const DISPUTE_QUESTIONS = [
  'What exact time did the buyer initiate the transfer?',
  'What exact amount in Naira was debited?',
  'Which bank app or USSD channel did the buyer use?',
  'Did the buyer receive a debit SMS or session ID?',
  'Have you refreshed your own bank statement for that timestamp?',
];

export function DeskConsole({
  initialSellers,
  initialSubmissions,
  demoMode,
}: {
  initialSellers: Seller[];
  initialSubmissions: SubmissionSummary[];
  demoMode: string;
}) {
  const router = useRouter();
  const [sellers] = useState<Seller[]>(initialSellers);
  const [selectedSellerId, setSelectedSellerId] = useState<string>(initialSellers[0]?.id || 'seller_ada');
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>(initialSubmissions);
  const [activeId, setActiveId] = useState<string | null>(initialSubmissions[0]?.id || null);

  const [expectation, setExpectation] = useState<string>('25000 for 2 wigs');
  const [lang, setLang] = useState<LangCode>('EN');
  const [mobileTab, setMobileTab] = useState<'thread' | 'exhibit' | 'file'>('file');
  const [exhibitMode, setExhibitMode] = useState<'original' | 'markup' | 'amount' | 'ela'>('markup');

  // Active case details
  const [fields, setFields] = useState<ExtractedFields | null>(null);
  const [revealedLines, setRevealedLines] = useState<number>(0);
  const [checks, setChecks] = useState<CheckItem[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [reasons, setReasons] = useState<CheckItem[]>([]);
  const [stageLabel, setStageLabel] = useState<string>('Idle');
  const [highlightedCode, setHighlightedCode] = useState<string | null>(null);

  // Payment link & simulation
  const [payLinkData, setPayLinkData] = useState<{ tx_ref: string; url: string; buyerMessage: string } | null>(null);
  const [simulatingPay, setSimulatingPay] = useState(false);

  // Dispute modal
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeStep, setDisputeStep] = useState(0);
  const [disputeAnswers, setDisputeAnswers] = useState<string[]>(['', '', '', '', '']);
  const [disputeId, setDisputeId] = useState<string | null>(null);

  // Shortcuts & privacy notice
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [consentDismissed, setConsentDismissed] = useState(false);
  const gPressedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSub = submissions.find((s) => s.id === activeId) || null;
  const copy = STRINGS[lang];

  const loadSubmissionDetails = useCallback(async (id: string) => {
    const res = await fetch(`/api/submissions/${id}`);
    if (!res.ok) return;
    const data = await res.json();
    setFields(data.extraction?.fields || null);
    setRevealedLines(12);
    setChecks(data.checks || []);
    setVerdict(data.submission?.verdict || null);
    setReasons(data.submission?.reasons || []);
    setDisputeId(data.dispute?.id || null);
    const latestLink = data.paymentLinks?.[data.paymentLinks.length - 1];
    if (latestLink) {
      setPayLinkData({
        tx_ref: latestLink.tx_ref,
        url: latestLink.url,
        buyerMessage: STRINGS[lang].pay_link_template(
          formatNaira(latestLink.amount_kobo),
          data.seller?.account_name || 'Merchant',
          latestLink.url
        ),
      });
    } else {
      setPayLinkData(null);
    }
  }, [lang]);

  // Connect to SSE stream for live updates (both initial pipeline & live webhook flip)
  useEffect(() => {
    if (!activeId) return;
    loadSubmissionDetails(activeId);

    const es = new EventSource(`/api/submissions/${activeId}/stream`);
    es.addEventListener('stage', (e) => {
      const payload = JSON.parse((e as MessageEvent).data);
      setStageLabel(`${payload.stage} (${payload.duration_ms}ms)`);
    });
    es.addEventListener('extracted', (e) => {
      const payload = JSON.parse((e as MessageEvent).data);
      if (payload.fields) {
        setFields(payload.fields);
        // Thermal-print reveal stepped at 70ms per line driven by SSE arrival
        setRevealedLines(1);
        let step = 1;
        const timer = setInterval(() => {
          step += 1;
          setRevealedLines(step);
          if (step >= 10) clearInterval(timer);
        }, 70);
      }
    });
    es.addEventListener('check', (e) => {
      const payload = JSON.parse((e as MessageEvent).data);
      if (payload.check) {
        setChecks((prev) => {
          const filtered = prev.filter((c) => c.code !== payload.check.code);
          return [...filtered, payload.check];
        });
      }
    });
    es.addEventListener('verdict', (e) => {
      const payload = JSON.parse((e as MessageEvent).data);
      setVerdict(payload.verdict);
      setReasons(payload.reasons || []);
      setStageLabel('Complete');
      setSubmissions((prev) =>
        prev.map((s) => (s.id === activeId ? { ...s, verdict: payload.verdict, status: 'completed' } : s))
      );
    });

    return () => es.close();
  }, [activeId, loadSubmissionDetails]);

  // Keyboard shortcuts: J/K cases, 1-4 exhibit modes, G then L ledger, ? shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (e.key.toLowerCase() === 'g') {
        gPressedRef.current = true;
        setTimeout(() => {
          gPressedRef.current = false;
        }, 900);
        return;
      }
      if (e.key.toLowerCase() === 'l' && gPressedRef.current) {
        e.preventDefault();
        router.push('/ledger');
        return;
      }
      if (e.key === '1') setExhibitMode('original');
      if (e.key === '2') setExhibitMode('markup');
      if (e.key === '3') setExhibitMode('amount');
      if (e.key === '4') setExhibitMode('ela');

      if (e.key.toLowerCase() === 'j' || e.key.toLowerCase() === 'k') {
        if (submissions.length === 0) return;
        const idx = submissions.findIndex((s) => s.id === activeId);
        const nextIdx =
          e.key.toLowerCase() === 'j'
            ? (idx + 1) % submissions.length
            : (idx - 1 + submissions.length) % submissions.length;
        setActiveId(submissions[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeId, router, submissions]);

  const handleUploadFile = async (file: File) => {
    setStageLabel('Uploading...');
    setVerdict(null);
    setChecks([]);
    setFields(null);
    setRevealedLines(0);

    const fd = new FormData();
    fd.append('image', file);
    fd.append('sellerId', selectedSellerId);
    if (expectation.trim()) fd.append('expectation', expectation.trim());

    const res = await fetch('/api/submissions', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Upload failed');
      return;
    }

    const listRes = await fetch('/api/submissions');
    const listData = await listRes.json();
    setSubmissions(listData.submissions || []);
    setActiveId(data.submissionId);
    setMobileTab('file');
  };

  const handleSellerFeedback = async (said: 'received' | 'not_received') => {
    if (!activeId) return;
    await fetch(`/api/submissions/${activeId}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ said }),
    });
    if (said === 'not_received') {
      setDisputeStep(0);
      setDisputeOpen(true);
    }
  };

  const handleCreatePayLink = async () => {
    if (!activeId) return;
    const res = await fetch('/api/payment-links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        submissionId: activeId,
        buyerName: fields?.sender_name || 'Buyer',
        language: lang,
      }),
    });
    const data = await res.json();
    if (res.ok && data.paymentLink) {
      setPayLinkData({
        tx_ref: data.paymentLink.tx_ref,
        url: data.paymentLink.url,
        buyerMessage: data.buyerMessage,
      });
    }
  };

  const handleSimulateBuyerPayment = async () => {
    if (!payLinkData) return;
    setSimulatingPay(true);
    try {
      await fetch('/api/webhooks/flutterwave', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'verif-hash': 'confirmam_dev_hash_2026',
        },
        body: JSON.stringify({
          event: 'charge.completed',
          data: {
            id: `flw_sim_${Date.now()}`,
            tx_ref: payLinkData.tx_ref,
            status: 'successful',
            currency: 'NGN',
          },
        }),
      });
    } finally {
      setSimulatingPay(false);
    }
  };

  const handleSubmitDispute = async () => {
    if (!activeId) return;
    const transcript = DISPUTE_QUESTIONS.map((q, idx) => ({
      question: q,
      answer: disputeAnswers[idx] || 'Not provided',
    }));
    const res = await fetch('/api/disputes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissionId: activeId, transcript }),
    });
    const data = await res.json();
    if (res.ok && data.dispute) {
      setDisputeId(data.dispute.id);
      setDisputeOpen(false);
    }
  };

  // Collect markup boxes from checks with numbers 1..N
  const markupCallouts: Array<{ num: number; code: string; label: string; box: Box }> = [];
  checks.forEach((chk) => {
    if ((chk.result === 'fail' || chk.result === 'warn') && chk.evidence?.boxes?.length) {
      chk.evidence.boxes.forEach((box) => {
        markupCallouts.push({
          num: markupCallouts.length + 1,
          code: chk.code,
          label: `${chk.code} ${chk.label}`,
          box,
        });
      });
    }
  });

  const receiptRows: Array<{ key: string; val: string }> = fields
    ? [
        { key: 'Amount', val: fields.amount_kobo != null ? formatNaira(fields.amount_kobo) : 'NULL' },
        { key: 'Recipient', val: fields.recipient_name || 'NULL' },
        { key: 'Acct Last4', val: fields.recipient_account_last4 ? `****${fields.recipient_account_last4}` : 'NULL' },
        { key: 'Sender', val: fields.sender_name || 'NULL' },
        { key: 'Banks', val: `${fields.sender_bank || '?'} -> ${fields.recipient_bank || '?'}` },
        { key: 'Time (WAT)', val: fields.transaction_time || 'NULL' },
        { key: 'Session ID', val: fields.session_id || 'NONE' },
        { key: 'Reference', val: fields.reference || 'NONE' },
        { key: 'Status', val: fields.status_text || 'NULL' },
      ]
    : [];

  return (
    <div className={styles.shell}>
      {/* Top Bar */}
      <header className={styles.topBar}>
        <div className={styles.wordmark}>
          <span>ConfirmAm</span>
          <span className={styles.wordmarkSub}>Payment-Truth Desk</span>
        </div>

        <div className={styles.controlGroup}>
          <label htmlFor="seller-select" className={styles.wordmarkSub}>Seller</label>
          <select
            id="seller-select"
            className={styles.selectInput}
            value={selectedSellerId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedSellerId(id);
              const found = sellers.find((s) => s.id === id);
              if (found && ['EN', 'PCM', 'YO', 'HA', 'IG'].includes(found.language)) {
                setLang(found.language as LangCode);
              }
            }}
          >
            {sellers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.display_name} · {s.account_name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.controlGroup}>
          <label htmlFor="expect-input" className={styles.wordmarkSub}>Expecting ₦</label>
          <input
            id="expect-input"
            className={styles.expectInput}
            value={expectation}
            onChange={(e) => setExpectation(e.target.value)}
            placeholder="25000 for 2 wigs"
          />
        </div>

        <div className={styles.langGroup} role="group" aria-label="Language switch">
          {(['EN', 'PCM', 'YO', 'HA', 'IG'] as LangCode[]).map((code) => (
            <button
              key={code}
              type="button"
              className={`${styles.langBtn} ${lang === code ? styles.langBtnActive : ''}`}
              onClick={() => setLang(code)}
            >
              {code}
            </button>
          ))}
        </div>

        <Link href="/ledger" className={styles.navBtn}>
          Ledger (G L)
        </Link>

        <button type="button" className={styles.navBtn} onClick={() => setShortcutsOpen(true)}>
          ?
        </button>

        <span className={styles.demoBadge}>
          MODE: {demoMode.toUpperCase()}
        </span>
      </header>

      {/* NDPA 2023 Privacy Notice */}
      {!consentDismissed && (
        <div className={styles.consentStrip}>
          <span>
            NDPA 2023 Notice: Account numbers are masked to the last 4 digits. Synthetic demo receipts only; uploads are retained solely for active verification & dispute audit.
          </span>
          <button type="button" className={styles.navBtn} onClick={() => setConsentDismissed(true)}>
            Acknowledge
          </button>
        </div>
      )}

      {/* Three-Column Desk Grid */}
      <main className={styles.grid}>
        {/* Column 1: Thread (3 cols) */}
        <section className={`${styles.colThread} ${mobileTab !== 'thread' ? styles.hiddenMobile : ''}`}>
          <div className={styles.colHeader}>
            <span>01 · Desk Thread</span>
            <span>{submissions.length} cases</span>
          </div>

          <div className={styles.caseStrip}>
            {submissions.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.caseTab} ${s.id === activeId ? styles.caseTabActive : ''}`}
                onClick={() => setActiveId(s.id)}
              >
                {s.case_no} {s.verdict ? `· ${s.verdict}` : ''}
              </button>
            ))}
          </div>

          <div
            className={styles.dropZone}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleUploadFile(f);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadFile(f);
              }}
            />
            <strong>Drop receipt screenshot or click to upload</strong>
            <div className={styles.wordmarkSub} style={{ marginTop: 4 }}>
              PNG / JPG · Max 8MB · Stage: {stageLabel}
            </div>
          </div>

          <div className={styles.threadFeed}>
            {!activeSub ? (
              <p style={{ color: 'var(--soft-ink)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                {copy.empty_desk}
              </p>
            ) : (
              <>
                <div className={styles.msgSeller}>
                  <div className={styles.msgMeta}>
                    SELLER · {new Date(activeSub.created_at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })} WAT
                  </div>
                  <div>
                    Submitted {activeSub.case_no}
                    {activeSub.expected_amount_kobo
                      ? ` · Expecting ${formatNaira(activeSub.expected_amount_kobo)}`
                      : ''}
                    {activeSub.expected_note ? ` (${activeSub.expected_note})` : ''}
                  </div>
                </div>

                {verdict && (
                  <div className={styles.msgDesk}>
                    <div className={styles.msgMeta}>
                      CONFIRMAM · {activeSub.case_no} · {verdict}
                      {copy.needs_native_review ? ' [needs_native_review]' : ''}
                    </div>
                    <p style={{ fontWeight: 600, marginBottom: 4 }}>
                      {verdict === 'CONFIRMED' && copy.verdict_confirmed}
                      {verdict === 'CONSISTENT' && copy.verdict_consistent}
                      {verdict === 'FLAGGED' && copy.verdict_flagged}
                      {verdict === 'DUPLICATE' && copy.verdict_duplicate}
                      {verdict === 'NEED MORE' && copy.verdict_need_more}
                    </p>
                    <p style={{ fontSize: 13, color: 'var(--soft-ink)' }}>
                      {verdict === 'CONFIRMED' && copy.confirmed_advice}
                      {verdict === 'CONSISTENT' && copy.consistent_advice}
                      {verdict === 'FLAGGED' && copy.flagged_advice}
                      {verdict === 'DUPLICATE' && copy.duplicate_advice}
                      {verdict === 'NEED MORE' && copy.need_more_advice}
                    </p>
                  </div>
                )}

                {payLinkData && (
                  <div className={styles.payLinkBox}>
                    <div className={styles.msgMeta}>BUYER MESSAGE ({lang})</div>
                    <div>{payLinkData.buyerMessage}</div>
                    {demoMode === 'replay' && verdict !== 'CONFIRMED' && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className={styles.btnGreen}
                          onClick={handleSimulateBuyerPayment}
                          disabled={simulatingPay}
                        >
                          {simulatingPay ? 'Posting signed webhook...' : 'Simulate buyer payment'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {activeSub && (
            <div className={styles.actionBar}>
              <div className={styles.actionRow}>
                <button
                  type="button"
                  className={styles.btnGreen}
                  onClick={() => handleSellerFeedback('received')}
                >
                  I see it in my bank
                </button>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => handleSellerFeedback('not_received')}
                >
                  Not in my bank
                </button>
              </div>
              <div className={styles.actionRow}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleCreatePayLink}
                >
                  Send buyer a pay link
                </button>
                {disputeId ? (
                  <Link href={`/dispute/${disputeId}`} className={styles.navBtn}>
                    Open Dispute A4
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => setDisputeOpen(true)}
                  >
                    Build Dispute File
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Column 2: Exhibit (5 cols) */}
        <section className={`${styles.colExhibit} ${mobileTab !== 'exhibit' ? styles.hiddenMobile : ''}`}>
          <div className={styles.modeBar}>
            <span className={styles.wordmarkSub}>02 · Exhibit Surface</span>
            <div className={styles.modeGroup} role="group" aria-label="Exhibit view modes">
              {(
                [
                  ['original', '1 Original'],
                  ['markup', '2 Markup'],
                  ['amount', '3 Amount crop'],
                  ['ela', '4 ELA'],
                ] as const
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  className={`${styles.modeBtn} ${exhibitMode === modeKey ? styles.modeBtnActive : ''}`}
                  onClick={() => setExhibitMode(modeKey)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.exhibitCanvasWrap}>
            {!activeSub ? (
              <div style={{ padding: 32, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--soft-ink)' }}>
                {copy.empty_desk}
              </div>
            ) : (
              <>
                <img
                  src={
                    exhibitMode === 'ela' && activeSub.ela_data_url
                      ? activeSub.ela_data_url
                      : `/api/files/${activeSub.image_key}`
                  }
                  alt={`Exhibit for ${activeSub.case_no}`}
                  className={`${styles.exhibitImg} ${exhibitMode === 'amount' ? styles.amountCropImg : ''}`}
                />

                {exhibitMode === 'markup' &&
                  markupCallouts.map((c) => {
                    const [x1, y1, x2, y2] = c.box;
                    const isActive = highlightedCode === c.code;
                    return (
                      <div
                        key={`${c.code}-${c.num}`}
                        className={`${styles.calloutRect} ${isActive ? styles.calloutRectActive : ''}`}
                        style={{
                          left: `${x1 * 100}%`,
                          top: `${y1 * 100}%`,
                          width: `${Math.max(4, (x2 - x1) * 100)}%`,
                          height: `${Math.max(3, (y2 - y1) * 100)}%`,
                        }}
                        onMouseEnter={() => setHighlightedCode(c.code)}
                        onMouseLeave={() => setHighlightedCode(null)}
                        title={c.label}
                      >
                        <span className={styles.calloutFlag}>
                          #{c.num} {c.code}
                        </span>
                      </div>
                    );
                  })}
              </>
            )}
          </div>
        </section>

        {/* Column 3: Case File (4 cols) */}
        <section className={`${styles.colFile} ${mobileTab !== 'file' ? styles.hiddenMobile : ''}`}>
          <div className={styles.receiptSlip}>
            <div className={styles.receiptHeader}>
              <div>
                <div className={styles.wordmarkSub}>CONFIRMAM CASE FILE</div>
                <div className={styles.caseTitle}>{activeSub?.case_no || 'CFM-0000'}</div>
              </div>
              <div className={styles.wordmarkSub}>
                {activeSub
                  ? new Date(activeSub.created_at).toLocaleString('en-NG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })
                  : 'READY'}
              </div>
            </div>

            {!activeSub ? (
              <div style={{ padding: '48px 0', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--soft-ink)' }}>
                {copy.empty_desk}
              </div>
            ) : (
              <>
                {/* Thermal-print reveal of extracted fields */}
                <div>
                  {receiptRows.slice(0, revealedLines).map((row, i) => (
                    <div key={row.key} className={styles.fieldRow}>
                      <span className={styles.fieldKey}>{row.key}</span>
                      <span className={styles.fieldVal}>
                        {row.val}
                        {i === revealedLines - 1 && revealedLines < receiptRows.length && (
                          <span className={styles.caret} />
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Checks ledger with dotted leaders */}
                <div className={styles.checksSection}>
                  <div className={styles.wordmarkSub} style={{ marginBottom: 6 }}>
                    VERIFICATION CHECKS ({checks.length}/10)
                  </div>
                  {checks.map((chk) => {
                    const isHighlighted = highlightedCode === chk.code;
                    return (
                      <div
                        key={chk.code}
                        className={`${styles.checkRow} ${isHighlighted ? styles.checkRowHighlighted : ''}`}
                        onMouseEnter={() => setHighlightedCode(chk.code)}
                        onMouseLeave={() => setHighlightedCode(null)}
                        onFocus={() => setHighlightedCode(chk.code)}
                        onBlur={() => setHighlightedCode(null)}
                        tabIndex={0}
                      >
                        <div className={styles.leaderLine}>
                          <CheckGlyph status={chk.result} />
                          <span>
                            {chk.code} {chk.label}
                          </span>
                          <span className={styles.dots} />
                          <strong
                            style={{
                              color:
                                chk.result === 'fail'
                                  ? 'var(--red)'
                                  : chk.result === 'pass'
                                  ? 'var(--green)'
                                  : 'var(--ochre)',
                            }}
                          >
                            {chk.result.toUpperCase()}
                          </strong>
                        </div>
                        <div className={styles.checkDetail}>{chk.detail}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Verdict Stamp & Top 3 Reasons */}
                <div className={styles.stampSection}>
                  {verdict ? (
                    <>
                      <Stamp verdict={verdict} caseNo={activeSub.case_no} />
                      <div style={{ textAlign: 'left', marginTop: 10 }}>
                        <div className={styles.wordmarkSub} style={{ marginBottom: 4 }}>
                          TOP EVIDENCE REASONS
                        </div>
                        {reasons.slice(0, 3).map((r) => (
                          <div key={r.code} style={{ fontSize: 12, marginBottom: 4 }}>
                            <strong>[{r.code}]</strong> {r.detail}
                          </div>
                        ))}
                      </div>
                      <div style={{ marginTop: 10, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--soft-ink)' }}>
                        {verdict === 'CONFIRMED'
                          ? 'Verified with Flutterwave or seller confirmation.'
                          : 'Honesty rule: screenshot analysis alone never issues CONFIRMED.'}
                      </div>
                    </>
                  ) : (
                    <div className={styles.wordmarkSub} style={{ padding: '20px 0' }}>
                      Running verification checks...
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className={styles.footerBar}>
        <span>ConfirmAm · Lagos Payment-Truth Desk</span>
        <span>
          {demoMode === 'replay'
            ? 'SIMULATION ON (DEMO_MODE=replay) · Recorded responses & signed webhook simulator active'
            : 'LIVE SANDBOX MODE · Flutterwave v3 & Gemini Vision active'}
        </span>
      </footer>

      {/* Mobile Bottom Tab Bar (< 1100px) */}
      <nav className={styles.mobileTabBar} aria-label="Desk columns">
        <button
          type="button"
          className={`${styles.mobileTabBtn} ${mobileTab === 'thread' ? styles.mobileTabBtnActive : ''}`}
          onClick={() => setMobileTab('thread')}
        >
          Thread
        </button>
        <button
          type="button"
          className={`${styles.mobileTabBtn} ${mobileTab === 'exhibit' ? styles.mobileTabBtnActive : ''}`}
          onClick={() => setMobileTab('exhibit')}
        >
          Exhibit
        </button>
        <button
          type="button"
          className={`${styles.mobileTabBtn} ${mobileTab === 'file' ? styles.mobileTabBtnActive : ''}`}
          onClick={() => setMobileTab('file')}
        >
          File
        </button>
      </nav>

      {/* Dispute Chat Modal */}
      {disputeOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalBox}>
            <div className={styles.wordmarkSub}>DISPUTE EVIDENCE INTAKE ({disputeStep + 1}/5)</div>
            <h3 style={{ margin: '8px 0 12px' }}>{DISPUTE_QUESTIONS[disputeStep]}</h3>
            <input
              className={styles.expectInput}
              style={{ width: '100%', marginBottom: 12 }}
              value={disputeAnswers[disputeStep]}
              onChange={(e) => {
                const next = [...disputeAnswers];
                next[disputeStep] = e.target.value;
                setDisputeAnswers(next);
              }}
              placeholder="Enter answer..."
            />
            <div className={styles.actionRow}>
              {disputeStep < 4 ? (
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => setDisputeStep((s) => s + 1)}
                >
                  Next Question
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.btnGreen}
                  onClick={handleSubmitDispute}
                >
                  Generate Printable Case File
                </button>
              )}
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setDisputeOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div className={styles.modalOverlay} onClick={() => setShortcutsOpen(false)}>
          <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div className={styles.wordmarkSub}>DESK KEYBOARD SHORTCUTS</div>
            <div style={{ marginTop: 10, fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 2 }}>
              <div><strong>J / K</strong> — Next / Previous submission</div>
              <div><strong>1 – 4</strong> — Switch Exhibit mode (Original, Markup, Amount, ELA)</div>
              <div><strong>G then L</strong> — Open Seller Ledger</div>
              <div><strong>?</strong> — Toggle this shortcut sheet</div>
            </div>
            <button
              type="button"
              className={styles.btnPrimary}
              style={{ marginTop: 12 }}
              onClick={() => setShortcutsOpen(false)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
