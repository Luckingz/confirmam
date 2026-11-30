import React from 'react';
import { DeskConsole } from '@/components/DeskConsole';
import { readStore } from '@/lib/db/store';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const store = readStore();
  return (
    <DeskConsole
      initialSellers={store.sellers}
      initialSubmissions={store.submissions}
      demoMode={process.env.DEMO_MODE || 'replay'}
    />
  );
}
