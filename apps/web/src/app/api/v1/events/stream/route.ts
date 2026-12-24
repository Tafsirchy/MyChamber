import { NextRequest } from 'next/server';
import type { RealtimeEvent } from '@/server/adapters/types';
import {
  DomainError,
  getServerContext,
  handleApiError,
} from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CASH_PAYLOAD_KEYS = new Set([
  'feePaid',
  'expectedCash',
  'countedCash',
  'cashVariance',
  'amount',
  'discountAmount',
]);

function sanitizePublicPayload(
  payload: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!payload) return undefined;
  const safe: Record<string, unknown> = {};
  const allowedKeys = [
    'serial',
    'currentSerial',
    'status',
    'booked',
    'onlineBooked',
    'walkInBooked',
    'lastSerial',
    'delayMinutes',
    'source',
  ];
  for (const key of allowedKeys) {
    if (key in payload) {
      safe[key] = payload[key];
    }
  }
  return safe;
}

function stripCashPayload(
  payload: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!payload) return undefined;
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!CASH_PAYLOAD_KEYS.has(key)) {
      safe[key] = value;
    }
  }
  return safe;
}

export async function GET(req: NextRequest) {
  const ctx = getServerContext();
  const actor = await ctx.authAdapter.getSession(req);
  const doctorId = actor?.doctorId ?? DEMO_DOCTOR_ID;

  const sessionFilter = req.nextUrl.searchParams.get('sessionId');
  const chamberFilter = req.nextUrl.searchParams.get('chamberId');

  if (
    actor?.role === 'assistant' &&
    chamberFilter &&
    !actor.chamberIds.includes(chamberFilter)
  ) {
    return handleApiError(
      new DomainError(
        'FORBIDDEN_CHAMBER',
        'You do not have permission to subscribe to this chamber.',
        403,
      ),
    );
  }

  const encoder = new TextEncoder();

  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let dispatchChain = Promise.resolve();

      const sendChunk = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup?.();
        }
      };

      const sendEvent = (eventName: string, data: unknown) => {
        sendChunk(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      sendEvent('connected', {
        doctorId,
        authenticated: Boolean(actor),
        at: new Date().toISOString(),
      });

      const unsubscribe = ctx.realtimeBus.subscribe(
        doctorId,
        (event: RealtimeEvent) => {
          if (sessionFilter && event.sessionId !== sessionFilter) {
            return;
          }
          if (chamberFilter && event.chamberId !== chamberFilter) {
            return;
          }
          if (
            actor?.role === 'assistant' &&
            (!event.chamberId || !actor.chamberIds.includes(event.chamberId))
          ) {
            return;
          }

          if (actor?.role === 'assistant') {
            dispatchChain = dispatchChain
              .then(async () => {
                if (closed) return;
                const freshState = await ctx.store.read();
                if (closed) return;
                const doctor = freshState.doctors.find(
                  (d) => d.id === actor.doctorId,
                );
                const canViewCash = Boolean(
                  doctor?.assistantPermissions.canViewCash,
                );
                const outbound: RealtimeEvent = canViewCash
                  ? event
                  : {
                      ...event,
                      payload: stripCashPayload(event.payload),
                    };
                sendEvent(outbound.type, outbound);
              })
              .catch(() => {
                cleanup?.();
              });
            return;
          }

          const outbound: RealtimeEvent = actor
            ? event
            : {
                ...event,
                payload: sanitizePublicPayload(event.payload),
              };
          sendEvent(outbound.type, outbound);
        },
      );

      const heartbeat = setInterval(() => {
        sendChunk(`: ping ${Date.now()}\n\n`);
      }, 25000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      req.signal.addEventListener('abort', cleanup, { once: true });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
