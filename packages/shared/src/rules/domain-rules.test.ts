import { describe, expect, it } from 'vitest';
import {
  ALLOWED_STATUS_TRANSITIONS,
  AppointmentStatusSchema,
  BookingModeSchema,
  OnlineBookingInputSchema,
  PanelBookingInputSchema,
  canTransitionStatus,
  detectScheduleConflicts,
  getDhakaTodayDate,
  suggestVisitFee,
  type Chamber,
  type ScheduleRule,
} from '../index';

describe('OnlineBookingInputSchema', () => {
  const validAdultInput = {
    sessionId: 'sess-1',
    patientName: 'Rahim Uddin',
    age: 34,
    gender: 'male' as const,
    phone: '01711000001',
    visitType: 'new' as const,
    privacyConsent: true,
  };

  it('rejects age < 18 without guardianConsent: true', () => {
    const missingConsent = OnlineBookingInputSchema.safeParse({
      ...validAdultInput,
      age: 12,
    });
    expect(missingConsent.success).toBe(false);

    const falseConsent = OnlineBookingInputSchema.safeParse({
      ...validAdultInput,
      age: 17,
      guardianConsent: false,
    });
    expect(falseConsent.success).toBe(false);

    const withGuardianConsent = OnlineBookingInputSchema.safeParse({
      ...validAdultInput,
      age: 12,
      guardianConsent: true,
    });
    expect(withGuardianConsent.success).toBe(true);
  });

  it('allows age >= 18 without guardianConsent', () => {
    const result = OnlineBookingInputSchema.safeParse({
      ...validAdultInput,
      age: 18,
    });
    expect(result.success).toBe(true);
  });

  it('rejects privacyConsent: false', () => {
    const result = OnlineBookingInputSchema.safeParse({
      ...validAdultInput,
      privacyConsent: false,
    });
    expect(result.success).toBe(false);
  });

  it('validates booking modes and panel booking input', () => {
    expect(BookingModeSchema.options).toEqual(['full', 'quota', 'info_only']);
    expect(AppointmentStatusSchema.options).toEqual([
      'booked',
      'arrived',
      'in_consultation',
      'done',
      'skipped',
      'cancelled',
      'no_show',
    ]);

    const panelResult = PanelBookingInputSchema.safeParse({
      sessionId: 'sess-1',
      patientName: 'Karim Mia',
      age: 45,
      phone: '01812345678',
      visitType: 'follow_up',
      source: 'walk_in',
    });
    expect(panelResult.success).toBe(true);
  });
});

describe('canTransitionStatus', () => {
  it('allows valid chamber queue transitions', () => {
    expect(canTransitionStatus('booked', 'arrived')).toBe(true);
    expect(canTransitionStatus('arrived', 'in_consultation')).toBe(true);
    expect(canTransitionStatus('in_consultation', 'done')).toBe(true);
    expect(canTransitionStatus('arrived', 'skipped')).toBe(true);
    expect(canTransitionStatus('skipped', 'in_consultation')).toBe(true);
    expect(canTransitionStatus('booked', 'cancelled')).toBe(true);
    expect(canTransitionStatus('booked', 'no_show')).toBe(true);
    expect(ALLOWED_STATUS_TRANSITIONS.booked).toContain('arrived');
  });

  it('rejects invalid transitions from terminal statuses', () => {
    expect(canTransitionStatus('done', 'booked')).toBe(false);
    expect(canTransitionStatus('cancelled', 'arrived')).toBe(false);
    expect(canTransitionStatus('no_show', 'in_consultation')).toBe(false);
  });
});

describe('suggestVisitFee', () => {
  const chamber: Pick<Chamber, 'fees' | 'followUpDays' | 'reportFreeDays'> = {
    fees: {
      new: 1000,
      followUp: 600,
      report: 0,
    },
    reportFreeDays: 7,
    followUpDays: 14,
  };

  const now = new Date('2026-12-24T12:00:00Z');
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  it('returns 0 when lastVisitAt is 5 days ago and requestedType is report', () => {
    const result = suggestVisitFee(chamber, daysAgo(5), 'report', now);
    expect(result).toEqual({
      visitType: 'report',
      suggestedFee: 0,
      reason: 'free_report_window',
    });
  });

  it('suggests follow_up fee when lastVisitAt is 12 days ago', () => {
    const followUpReq = suggestVisitFee(chamber, daysAgo(12), 'follow_up', now);
    expect(followUpReq).toEqual({
      visitType: 'follow_up',
      suggestedFee: 600,
      reason: 'follow_up_window',
    });

    const expiredReportReq = suggestVisitFee(
      chamber,
      daysAgo(12).toISOString(),
      'report',
      now,
    );
    expect(expiredReportReq).toEqual({
      visitType: 'follow_up',
      suggestedFee: 600,
      reason: 'follow_up_window',
    });
  });

  it('suggests new fee when lastVisitAt is 30 days ago or null even if follow_up requested', () => {
    const expired = suggestVisitFee(chamber, daysAgo(30), 'follow_up', now);
    expect(expired).toEqual({
      visitType: 'new',
      suggestedFee: 1000,
      reason: 'new_or_expired',
    });

    const firstTime = suggestVisitFee(chamber, null, 'follow_up', now);
    expect(firstTime).toEqual({
      visitType: 'new',
      suggestedFee: 1000,
      reason: 'new_or_expired',
    });
  });
});

describe('detectScheduleConflicts', () => {
  const baseRule: ScheduleRule = {
    id: 'rule-1',
    doctorId: 'doc-1',
    chamberId: 'ch-alshifa',
    weekday: 6, // Saturday
    weekOfMonth: 'all',
    biweeklyParity: 'every',
    startTime: '17:00',
    endTime: '21:00',
    onlineCapacity: 20,
    walkInCapacity: 10,
    active: true,
  };

  it('detects time overlap on the same weekday respecting weekOfMonth', () => {
    const week1Rule: ScheduleRule = {
      ...baseRule,
      id: 'rule-week1',
      chamberId: 'ch-cumilla',
      weekday: 5, // Friday
      weekOfMonth: 1,
      startTime: '10:00',
      endTime: '14:00',
    };

    // Week 1 candidate overlaps with existing week 1 rule
    const conflictWeek1 = detectScheduleConflicts([week1Rule], {
      doctorId: 'doc-1',
      chamberId: 'ch-other',
      weekday: 5,
      weekOfMonth: 1,
      biweeklyParity: 'every',
      startTime: '12:00',
      endTime: '15:00',
      onlineCapacity: 10,
      walkInCapacity: 5,
      active: true,
    });
    expect(conflictWeek1.hasConflict).toBe(true);
    expect(conflictWeek1.conflicts).toHaveLength(1);
    expect(conflictWeek1.conflicts[0]).toMatchObject({
      existingRuleId: 'rule-week1',
      type: 'overlap',
    });

    // 'all' candidate also conflicts with week 1 rule
    const conflictAll = detectScheduleConflicts([week1Rule], {
      doctorId: 'doc-1',
      chamberId: 'ch-other',
      weekday: 5,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '12:00',
      endTime: '15:00',
      onlineCapacity: 10,
      walkInCapacity: 5,
      active: true,
    });
    expect(conflictAll.hasConflict).toBe(true);
    expect(conflictAll.conflicts[0]?.type).toBe('overlap');

    // Week 2 candidate does NOT conflict with week 1 rule
    const noConflictWeek2 = detectScheduleConflicts([week1Rule], {
      doctorId: 'doc-1',
      chamberId: 'ch-other',
      weekday: 5,
      weekOfMonth: 2,
      biweeklyParity: 'every',
      startTime: '12:00',
      endTime: '15:00',
      onlineCapacity: 10,
      walkInCapacity: 5,
      active: true,
    });
    expect(noConflictWeek2.hasConflict).toBe(false);
    expect(noConflictWeek2.conflicts).toEqual([]);
  });

  it('detects < 30 min inter-chamber travel gap across different chambers', () => {
    const diagnosticRule: ScheduleRule = {
      ...baseRule,
      id: 'rule-diag',
      chamberId: 'ch-careplus',
      weekday: 0, // Sunday
      startTime: '16:00',
      endTime: '19:00',
    };

    const shortGapResult = detectScheduleConflicts([diagnosticRule], {
      doctorId: 'doc-1',
      chamberId: 'ch-alshifa',
      weekday: 0,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '19:15', // 15 min gap across different chambers
      endTime: '21:00',
      onlineCapacity: 15,
      walkInCapacity: 5,
      active: true,
    });
    expect(shortGapResult.hasConflict).toBe(true);
    expect(shortGapResult.conflicts).toHaveLength(1);
    expect(shortGapResult.conflicts[0]).toMatchObject({
      existingRuleId: 'rule-diag',
      type: 'short_travel_gap',
    });

    // >= 30 min gap across different chambers is allowed
    const okGapResult = detectScheduleConflicts([diagnosticRule], {
      doctorId: 'doc-1',
      chamberId: 'ch-alshifa',
      weekday: 0,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '19:30',
      endTime: '21:00',
      onlineCapacity: 15,
      walkInCapacity: 5,
      active: true,
    });
    expect(okGapResult.hasConflict).toBe(false);
    expect(okGapResult.conflicts).toEqual([]);
  });

  it('ignores the candidate own id when editing an existing rule', () => {
    const result = detectScheduleConflicts([baseRule], {
      id: 'rule-1',
      doctorId: 'doc-1',
      chamberId: 'ch-alshifa',
      weekday: 6,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '17:30',
      endTime: '21:00',
      onlineCapacity: 20,
      walkInCapacity: 10,
      active: true,
    });

    expect(result.hasConflict).toBe(false);
    expect(result.conflicts).toEqual([]);
  });
});

describe('getDhakaTodayDate', () => {
  it('formats dates in Asia/Dhaka (UTC+6) across UTC midnight boundaries', () => {
    // 19:30 UTC on 2026-12-24 is 01:30 BST on 2026-12-25 in Asia/Dhaka
    expect(getDhakaTodayDate(new Date('2026-12-24T19:30:00.000Z'))).toBe(
      '2026-12-25',
    );
    // 17:59 UTC on 2026-12-24 is 23:59 BST on 2026-12-24 in Asia/Dhaka
    expect(getDhakaTodayDate(new Date('2026-12-24T17:59:59.000Z'))).toBe(
      '2026-12-24',
    );
  });
});
