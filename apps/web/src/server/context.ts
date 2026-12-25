import path from 'node:path';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { DemoAuthAdapter } from './adapters/auth-adapter';
import { createEmailAdapter } from './adapters/email-adapter';
import { LocalFileStore, type FileStore } from './adapters/local-file-store';
import { LocalJsonStore } from './adapters/local-json-store';
import { SseRealtimeBus } from './adapters/realtime-bus';
import { MockSmsAdapter } from './adapters/sms-adapter';
import type {
  Actor,
  AuthAdapter,
  DataStore,
  EmailAdapter,
  RealtimeBus,
  SessionRequestLike,
  SmsAdapter,
} from './adapters/types';
import { BookingService, DomainError } from './services/booking-service';
import { ContentService } from './services/content-service';
import { PatientFeeService } from './services/patient-fee-service';
import { QueueService } from './services/queue-service';
import { DoorQrService, ReminderService } from './services/reminder-service';
import { ReportService } from './services/report-service';
import { ScheduleService } from './services/schedule-service';

export interface FullServerContext {
  store: DataStore;
  fileStore: FileStore;
  smsAdapter: SmsAdapter;
  emailAdapter: EmailAdapter;
  realtimeBus: RealtimeBus;
  authAdapter: AuthAdapter;
  bookingService: BookingService;
  queueService: QueueService;
  patientFeeService: PatientFeeService;
  scheduleService: ScheduleService;
  contentService: ContentService;
  reportService: ReportService;
  doorQrService: DoorQrService;
  reminderService: ReminderService;
}

/**
 * Creates an isolated server context with all adapters and domain services wired.
 */
export function createServerContext(
  dbPath?: string,
  uploadsDir?: string,
): FullServerContext {
  const store = new LocalJsonStore(dbPath);
  const resolvedUploadsDir =
    uploadsDir ??
    (dbPath
      ? path.join(path.dirname(path.resolve(dbPath)), 'uploads')
      : undefined);
  const fileStore = new LocalFileStore(resolvedUploadsDir);
  const smsAdapter = new MockSmsAdapter(store);
  const emailAdapter = createEmailAdapter(store);
  const realtimeBus = new SseRealtimeBus();
  const authAdapter = new DemoAuthAdapter(store);
  const bookingService = new BookingService(
    store,
    smsAdapter,
    realtimeBus,
    emailAdapter,
  );
  const queueService = new QueueService(
    store,
    smsAdapter,
    realtimeBus,
    emailAdapter,
  );
  const patientFeeService = new PatientFeeService(store, realtimeBus);
  const scheduleService = new ScheduleService(
    store,
    smsAdapter,
    realtimeBus,
    emailAdapter,
  );
  const contentService = new ContentService(store);
  const reportService = new ReportService(
    store,
    fileStore,
    realtimeBus,
    undefined,
    emailAdapter,
  );
  const doorQrService = new DoorQrService(store, smsAdapter, realtimeBus);
  const reminderService = new ReminderService(store, smsAdapter);

  return {
    store,
    fileStore,
    smsAdapter,
    emailAdapter,
    realtimeBus,
    authAdapter,
    bookingService,
    queueService,
    patientFeeService,
    scheduleService,
    contentService,
    reportService,
    doorQrService,
    reminderService,
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __mychamberFullServerContext: FullServerContext | undefined;
}

/**
 * Returns the process-wide unified server context singleton across Next.js App Router handlers.
 */
export function getServerContext(): FullServerContext {
  if (!globalThis.__mychamberFullServerContext) {
    const envDbPath = process.env.MYCHAMBER_DB_PATH?.trim() || undefined;
    const envUploadsDir =
      process.env.MYCHAMBER_UPLOADS_DIR?.trim() || undefined;
    globalThis.__mychamberFullServerContext = createServerContext(
      envDbPath,
      envUploadsDir,
    );
  }
  return globalThis.__mychamberFullServerContext;
}

/**
 * Resolves the authenticated Actor from the request session cookie or throws 401 UNAUTHORIZED.
 */
export async function requireActor(
  req: SessionRequestLike,
  ctx: FullServerContext = getServerContext(),
): Promise<Actor> {
  const actor = await ctx.authAdapter.getSession(req);
  if (!actor) {
    throw new DomainError('UNAUTHORIZED', 'Authentication is required.', 401);
  }
  return actor;
}

/**
 * Safely parses a JSON request body, treating an empty body as `{}`.
 */
export async function parseJsonBody<T = Record<string, unknown>>(
  req: Request,
): Promise<T> {
  const text = await req.text();
  if (!text.trim()) {
    return {} as T;
  }
  return JSON.parse(text) as T;
}

/**
 * Converts DomainError, ZodError, and JSON parse errors into consistent API JSON error responses.
 */
export function handleApiError(err: unknown): NextResponse {
  if (err instanceof DomainError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.status },
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: err.issues[0]?.message ?? 'Invalid request payload.',
          details: { issues: err.issues },
        },
      },
      { status: 400 },
    );
  }

  if (err instanceof SyntaxError) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      },
      { status: 400 },
    );
  }

  console.error('[api/v1] Unexpected error:', err);
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred.',
      },
    },
    { status: 500 },
  );
}

export {
  BookingService,
  ContentService,
  DomainError,
  DoorQrService,
  LocalFileStore,
  PatientFeeService,
  QueueService,
  ReminderService,
  ReportService,
  ScheduleService,
};
