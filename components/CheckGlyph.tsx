import React from 'react';
import { CheckResultStatus } from '@/lib/verify/types';

export function CheckGlyph({ status }: { status: CheckResultStatus }) {
  if (status === 'pass') {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <polyline points="2,6.5 4.8,9.2 10,3" fill="none" stroke="#1F5A3D" strokeWidth="1.8" />
      </svg>
    );
  }
  if (status === 'fail') {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <line x1="2.5" y1="2.5" x2="9.5" y2="9.5" stroke="#B2301A" strokeWidth="1.8" />
        <line x1="9.5" y1="2.5" x2="2.5" y2="9.5" stroke="#B2301A" strokeWidth="1.8" />
      </svg>
    );
  }
  if (status === 'warn' || status === 'info') {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <polygon points="6,1.8 11,10.2 1,10.2" fill="none" stroke="#9A6A0B" strokeWidth="1.5" />
        <line x1="6" y1="4.8" x2="6" y2="7.5" stroke="#9A6A0B" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <line x1="2.5" y1="6" x2="9.5" y2="6" stroke="#5B5548" strokeWidth="1.5" />
    </svg>
  );
}
