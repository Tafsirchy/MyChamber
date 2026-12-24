import { NextRequest, NextResponse } from 'next/server';
import { DATE_YYYYMMDD_REGEX } from '@mychamber/shared';
import { z } from 'zod';
import { getDhakaTodayDate } from '@/components/site/formatters';
import {
  DomainError,
  getServerContext,
  handleApiError,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ExportTypeSchema = z.enum(['cash', 'patients']);

/**
 * Escapes a single CSV field per RFC 4180 and neutralizes spreadsheet formula injection.
 */
function escapeCsvField(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(str.trimStart())) {
    str = `'${str}`;
  }
  if (
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\r') ||
    str.includes('\n')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvContent(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const lines = [
    headers.map(escapeCsvField).join(','),
    ...rows.map((row) => row.map(escapeCsvField).join(',')),
  ];
  // Prefix UTF-8 BOM for clean Bangla/Unicode rendering in Microsoft Excel
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);

    const rawType = req.nextUrl.searchParams.get('type') ?? 'cash';
    const parsedType = ExportTypeSchema.safeParse(rawType);
    if (!parsedType.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Export type must be either "cash" or "patients".',
        400,
      );
    }

    const type = parsedType.data;
    const rawDate = req.nextUrl.searchParams.get('date');
    const date = rawDate ?? getDhakaTodayDate();
    if (!DATE_YYYYMMDD_REGEX.test(date)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Date must be formatted as YYYY-MM-DD.',
        400,
      );
    }
    const chamberId = req.nextUrl.searchParams.get('chamberId') || undefined;

    const state = await ctx.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    if (type === 'cash') {
      if (actor.role === 'assistant' && !doctor.assistantPermissions.canViewCash) {
        throw new DomainError(
          'FORBIDDEN_CASH',
          'You do not have permission to export cash summaries.',
          403,
        );
      }

      const summary = await ctx.patientFeeService.getDailyCashSummary(
        actor,
        date,
        chamberId,
      );

      const chamberMap = new Map(
        state.chambers
          .filter((c) => c.doctorId === actor.doctorId)
          .map((c) => [c.id, c]),
      );

      const headers = [
        'Date',
        'Chamber',
        'Session ID',
        'Serial',
        'Patient Name',
        'Visit Type',
        'Amount (BDT)',
        'Discount (BDT)',
        'Discount Reason',
        'Received By',
        'Recorded At',
      ];

      const rows = summary.payments.map((p) => [
        summary.date,
        chamberMap.get(p.chamberId)?.name.en ?? p.chamberId,
        p.sessionId,
        p.serial ?? '',
        p.patientName ?? '',
        p.visitType,
        p.amount,
        p.discountAmount,
        p.discountReason ?? '',
        p.receivedBy,
        p.createdAt,
      ]);

      const csv = buildCsvContent(headers, rows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="mychamber-cash-${summary.date}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // type === 'patients'
    if (chamberId) {
      const targetChamber = state.chambers.find(
        (c) => c.id === chamberId && c.doctorId === actor.doctorId,
      );
      if (!targetChamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }
      if (actor.role === 'assistant' && !actor.chamberIds.includes(chamberId)) {
        throw new DomainError(
          'FORBIDDEN_CHAMBER',
          'You do not have permission to access this chamber.',
          403,
        );
      }
    }

    const q = req.nextUrl.searchParams.get('q') ?? '';
    const patients = await ctx.patientFeeService.searchByPhoneOrNo(
      actor.doctorId,
      q,
      actor,
    );

    const allowedChamberIds = new Set(
      state.chambers
        .filter(
          (c) =>
            c.doctorId === actor.doctorId &&
            (!chamberId || c.id === chamberId) &&
            (actor.role !== 'assistant' || actor.chamberIds.includes(c.id)),
        )
        .map((c) => c.id),
    );

    const headers = [
      'Patient No',
      'Name',
      'Age',
      'Gender',
      'Phone',
      'Last Visit Date',
      'No-Show Count',
      'Visits in Scope',
    ];

    const rows = patients.map((patient) => {
      const scopedVisits = patient.visits.filter((v) =>
        allowedChamberIds.has(v.chamberId),
      );
      return [
        patient.patientNo,
        patient.name,
        patient.age,
        patient.gender ?? '',
        patient.phone,
        patient.lastVisitAt ? patient.lastVisitAt.slice(0, 10) : '',
        patient.noShowCount,
        scopedVisits.length,
      ];
    });

    const csv = buildCsvContent(headers, rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="mychamber-patients-${date}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
