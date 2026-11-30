import { NextRequest } from 'next/server';
import { pipelineBus } from '@/lib/pipeline';
import { readStore } from '@/lib/db/store';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}
data: ${JSON.stringify(data)}

`));
        } catch {
          // Closed stream
        }
      };

      // Immediately replay current state if already completed or partially populated
      const store = readStore();
      const sub = store.submissions.find((s) => s.id === id);
      const ext = store.extractions.find((e) => e.submission_id === id);
      const chks = store.checks.filter((c) => c.submission_id === id);

      if (ext?.fields) {
        send('extracted', { stage: 'extraction', duration_ms: ext.latency_ms, valid: true, fields: ext.fields });
      }
      for (const chk of chks) {
        send('check', { check: chk });
      }
      if (sub?.status === 'completed' && sub.verdict) {
        send('verdict', { verdict: sub.verdict, reasons: sub.reasons });
      }

      const listener = (payload: { event: string; data: unknown }) => {
        send(payload.event, payload.data);
      };

      pipelineBus.on(`sub:${id}`, listener);

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          clearInterval(keepAlive);
        }
      }, 15000);

      req.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        pipelineBus.off(`sub:${id}`, listener);
        try {
          controller.close();
        } catch {
          // Ignore
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
