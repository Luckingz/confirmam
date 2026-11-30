'use client';

import React from 'react';
import { Verdict } from '@/lib/verify/types';
import styles from './Stamp.module.css';

function rotationFromCaseNo(caseNo: string): number {
  let hash = 0;
  for (let i = 0; i < caseNo.length; i++) {
    hash = (hash * 31 + caseNo.charCodeAt(i)) % 10;
  }
  // Deterministic rotation between -5 and +4 degrees
  return hash - 5;
}

function colorForVerdict(verdict: Verdict): string {
  switch (verdict) {
    case 'CONFIRMED':
      return '#1F5A3D';
    case 'FLAGGED':
    case 'DUPLICATE':
      return '#B2301A';
    case 'CONSISTENT':
    case 'NEED MORE':
    default:
      return '#9A6A0B';
  }
}

export function Stamp({ verdict, caseNo }: { verdict: Verdict; caseNo: string }) {
  const color = colorForVerdict(verdict);
  const angle = rotationFromCaseNo(caseNo);
  const filterId = `ink-rough-${caseNo.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className={styles.stampWrap} aria-live="polite" role="status">
      <svg
        className={styles.stampSvg}
        viewBox="0 0 240 104"
        style={{ transform: `rotate(${angle}deg)` }}
        aria-label={`Verdict stamp: ${verdict}`}
      >
        <defs>
          <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.4" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <g filter={`url(#${filterId})`} transform={`rotate(${angle} 120 52)`}>
          <rect x="6" y="8" width="228" height="88" rx="2" fill="none" stroke={color} strokeWidth="3.5" />
          <rect x="12" y="14" width="216" height="76" rx="1" fill="none" stroke={color} strokeWidth="1.2" />
          <text
            x="120"
            y="56"
            textAnchor="middle"
            fill={color}
            fontFamily="var(--font-sans), sans-serif"
            fontWeight="700"
            fontSize={verdict.length > 9 ? '23' : '26'}
            letterSpacing="3.5"
          >
            {verdict}
          </text>
          <text
            x="120"
            y="77"
            textAnchor="middle"
            fill={color}
            fontFamily="var(--font-mono), monospace"
            fontSize="10"
            letterSpacing="1.5"
          >
            {caseNo} · DESK STAMP
          </text>
        </g>
      </svg>
    </div>
  );
}
