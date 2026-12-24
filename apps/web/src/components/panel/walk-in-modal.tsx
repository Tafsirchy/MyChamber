'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Loader2,
  Phone,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BD_PHONE_REGEX,
  type Chamber,
  type Gender,
  type Session,
  type VisitType,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { formatBdt, formatDigits } from '@/components/site/formatters';
import type { PatientSearchResult } from './types';

export interface WalkInModalProps {
  isOpen: boolean;
  session: Session;
  chamber: Chamber;
  cashVisible: boolean;
  onClose: () => void;
  onCreated: () => void;
}

/**
 * Walk-in and Phone serial registration modal with family/returning-patient lookup.
 */
export function WalkInModal({
  isOpen,
  session,
  chamber,
  cashVisible,
  onClose,
  onCreated,
}: WalkInModalProps) {
  const { locale } = useI18n();

  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<PatientSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [selectedPatient, setSelectedPatient] =
    useState<PatientSearchResult | null>(null);
  const [source, setSource] = useState<'walk_in' | 'phone'>('walk_in');
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [visitType, setVisitType] = useState<VisitType>('new');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [feePaid, setFeePaid] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const suggestedFeeForType = (() => {
    const chamberFees = selectedPatient?.feeSuggestions[chamber.id];
    if (chamberFees) {
      if (visitType === 'follow_up') return chamberFees.followUp.suggestedFee;
      if (visitType === 'report') return chamberFees.report.suggestedFee;
      return chamberFees.newVisit.suggestedFee;
    }
    if (visitType === 'follow_up') return chamber.fees.followUp;
    if (visitType === 'report') return chamber.fees.report;
    return chamber.fees.new;
  })();

  async function handleSearchPatients() {
    setSearching(true);
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/v1/panel/patients?q=${encodeURIComponent(lookupQuery.trim())}`,
        { cache: 'no-store' },
      );
      if (res.ok) {
        const data = (await res.json()) as { patients: PatientSearchResult[] };
        setLookupResults(data.patients.slice(0, 6));
      }
    } catch {
      // Non-fatal lookup failure
    } finally {
      setSearching(false);
    }
  }

  function handleSelectPatient(patient: PatientSearchResult) {
    setSelectedPatient(patient);
    setPatientName(patient.name);
    setPhone(patient.phone);
    setAge(String(patient.age));
    setGender(patient.gender ?? '');
    setLookupResults([]);
  }

  function handleClearSelectedPatient() {
    setSelectedPatient(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = patientName.trim();
    const trimmedPhone = phone.trim();
    const parsedAge = Number.parseInt(age, 10);

    if (trimmedName.length < 2) {
      setErrorMessage(
        locale === 'bn'
          ? 'রোগীর নাম কমপক্ষে ২ অক্ষরের হতে হবে।'
          : 'Patient name must be at least 2 characters.',
      );
      return;
    }
    if (!BD_PHONE_REGEX.test(trimmedPhone)) {
      setErrorMessage(
        locale === 'bn'
          ? 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).',
      );
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      setErrorMessage(
        locale === 'bn'
          ? 'বয়স ০ থেকে ১২০ এর মধ্যে হতে হবে।'
          : 'Age must be between 0 and 120.',
      );
      return;
    }

    let parsedFeePaid: number | undefined;
    if (cashVisible && feePaid.trim() !== '') {
      const n = Number(feePaid);
      if (!Number.isFinite(n) || n < 0) {
        setErrorMessage(
          locale === 'bn'
            ? 'ফি অবশ্যই ০ বা তার বেশি হতে হবে।'
            : 'Collected fee must be 0 or greater.',
        );
        return;
      }
      parsedFeePaid = n;
    }

    setSubmitting(true);
    try {
      const bodyPayload = {
        sessionId: session.id,
        patientName: trimmedName,
        age: parsedAge,
        ...(gender ? { gender } : {}),
        phone: trimmedPhone,
        visitType,
        source,
        ...(chiefComplaint.trim()
          ? { chiefComplaint: chiefComplaint.trim() }
          : {}),
        ...(selectedPatient ? { patientId: selectedPatient.id } : {}),
        ...(parsedFeePaid !== undefined ? { feePaid: parsedFeePaid } : {}),
      };

      const res = await fetch('/api/v1/panel/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = (await res.json()) as {
        error?: { message?: string };
      };

      if (!res.ok) {
        setErrorMessage(
          data.error?.message ??
            (locale === 'bn'
              ? 'সিরিয়াল তৈরি করা যায়নি।'
              : 'Could not register serial.'),
        );
        return;
      }

      setLookupQuery('');
      setLookupResults([]);
      setSelectedPatient(null);
      setSource('walk_in');
      setPatientName('');
      setPhone('');
      setAge('');
      setGender('');
      setVisitType('new');
      setChiefComplaint('');
      setFeePaid('');
      setErrorMessage(null);
      onCreated();
    } catch {
      setErrorMessage(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে সিরিয়াল তৈরি করা যায়নি।'
          : 'Network error while creating serial. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B3B40]/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkin-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-border bg-surface p-5 shadow-lg sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-primary">
              <UserPlus className="h-5 w-5" aria-hidden={true} />
            </span>
            <div>
              <h2
                id="walkin-modal-title"
                className="text-lg font-bold text-foreground"
              >
                {locale === 'bn'
                  ? 'ওয়াক-ইন / ফোন সিরিয়াল যোগ করুন'
                  : 'Register Walk-in / Phone Serial'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {chamber.name[locale]} ·{' '}
                {locale === 'bn' ? 'অবশিষ্ট ওয়াক-ইন:' : 'Remaining walk-in:'}{' '}
                <span className="font-semibold tabular-nums">
                  {formatDigits(
                    Math.max(0, session.walkInCapacity - session.walkInBooked),
                    locale,
                  )}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={locale === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-5 w-5" aria-hidden={true} />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-muted/60 p-3.5">
          <label
            htmlFor="walkin-patient-search"
            className="block text-xs font-semibold text-foreground"
          >
            {locale === 'bn'
              ? 'পুরোনো রোগী বা পরিবারের সদস্য খুঁজুন (ফোন বা রোগী নম্বর)'
              : 'Quick Lookup: Existing Patient or Family Member'}
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="walkin-patient-search"
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder={
                locale === 'bn'
                  ? '017XXXXXXXX বা PAT-0001'
                  : '017XXXXXXXX or PAT-0001'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
            <button
              type="button"
              onClick={() => void handleSearchPatients()}
              disabled={searching}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {searching ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
              ) : (
                <Search className="h-4 w-4" aria-hidden={true} />
              )}
              <span>{locale === 'bn' ? 'খুঁজুন' : 'Find'}</span>
            </button>
          </div>

          {lookupResults.length > 0 ? (
            <ul className="mt-2.5 divide-y divide-border rounded-lg border border-border bg-surface">
              {lookupResults.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectPatient(p)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <div>
                      <span className="font-semibold text-foreground">
                        {p.name}
                      </span>{' '}
                      <span className="text-muted-foreground">
                        ({p.patientNo}, {formatDigits(p.age, locale)}{' '}
                        {locale === 'bn' ? 'বছর' : 'yrs'})
                      </span>
                    </div>
                    <span className="font-mono text-primary">{p.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {selectedPatient ? (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface px-3 py-2 text-xs">
              <span>
                <strong className="text-primary">
                  {selectedPatient.patientNo}
                </strong>{' '}
                — {selectedPatient.name}
              </span>
              <button
                type="button"
                onClick={handleClearSelectedPatient}
                className="font-semibold text-muted-foreground underline hover:text-foreground"
              >
                {locale === 'bn' ? 'পরিষ্কার করুন' : 'Clear link'}
              </button>
            </div>
          ) : null}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden={true}
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div>
            <span className="block text-xs font-semibold text-foreground">
              {locale === 'bn' ? 'রেজিস্ট্রেশনের ধরন' : 'Registration Source'}
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSource('walk_in')}
                aria-pressed={source === 'walk_in'}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  source === 'walk_in'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-foreground hover:bg-muted'
                }`}
              >
                <UserPlus className="h-4 w-4" aria-hidden={true} />
                <span>
                  {locale === 'bn' ? 'ওয়াক-ইন (উপস্থিত)' : 'Walk-in (Arrived)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSource('phone')}
                aria-pressed={source === 'phone'}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  source === 'phone'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-foreground hover:bg-muted'
                }`}
              >
                <Phone className="h-4 w-4" aria-hidden={true} />
                <span>{locale === 'bn' ? 'ফোন সিরিয়াল' : 'Phone Serial'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="walkin-patient-name"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'রোগীর পূর্ণ নাম *' : 'Patient Full Name *'}
              </label>
              <input
                id="walkin-patient-name"
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder={
                  locale === 'bn' ? 'যেমন: করিমুল ইসলাম' : 'e.g., Karimul Islam'
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="walkin-phone"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
              </label>
              <input
                id="walkin-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="walkin-age"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'বয়স *' : 'Age *'}
                </label>
                <input
                  id="walkin-age"
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="walkin-gender"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'লিঙ্গ' : 'Gender'}
                </label>
                <select
                  id="walkin-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender | '')}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <option value="">
                    {locale === 'bn' ? 'নির্বাচন' : 'Optional'}
                  </option>
                  <option value="male">
                    {locale === 'bn' ? 'পুরুষ' : 'Male'}
                  </option>
                  <option value="female">
                    {locale === 'bn' ? 'নারী' : 'Female'}
                  </option>
                  <option value="other">
                    {locale === 'bn' ? 'অন্যান্য' : 'Other'}
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="walkin-visit-type"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'ভিজিটের ধরন' : 'Visit Type'}
              </label>
              <select
                id="walkin-visit-type"
                value={visitType}
                onChange={(e) => setVisitType(e.target.value as VisitType)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <option value="new">
                  {locale === 'bn' ? 'নতুন পরামর্শ' : 'New Consultation'} (
                  {formatBdt(chamber.fees.new, locale)})
                </option>
                <option value="follow_up">
                  {locale === 'bn' ? 'ফলো-আপ' : 'Follow-up'} (
                  {formatBdt(chamber.fees.followUp, locale)})
                </option>
                <option value="report">
                  {locale === 'bn' ? 'রিপোর্ট দেখানো' : 'Report Review'} (
                  {formatBdt(chamber.fees.report, locale)})
                </option>
              </select>
            </div>

            {cashVisible ? (
              <div>
                <label
                  htmlFor="walkin-fee-paid"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? `এখন গৃহীত ফি (প্রস্তাবিত: ${formatBdt(suggestedFeeForType, locale)})`
                    : `Fee Collected Now (Suggested: ${formatBdt(suggestedFeeForType, locale)})`}
                </label>
                <input
                  id="walkin-fee-paid"
                  type="number"
                  min={0}
                  step="1"
                  value={feePaid}
                  onChange={(e) => setFeePaid(e.target.value)}
                  placeholder="0"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>
            ) : null}

            <div className="sm:col-span-2">
              <label
                htmlFor="walkin-complaint"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn'
                  ? 'সংক্ষিপ্ত সমস্যা (ঐচ্ছিক)'
                  : 'Chief Complaint (Optional)'}
              </label>
              <input
                id="walkin-complaint"
                type="text"
                maxLength={500}
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder={
                  locale === 'bn'
                    ? 'যেমন: জ্বর, ব্লাড প্রেশার চেকআপ'
                    : 'e.g., Fever for 2 days, BP check'
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {locale === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'তৈরি হচ্ছে...' : 'Registering...'}
                  </span>
                </>
              ) : (
                <span>
                  {locale === 'bn' ? 'সিরিয়াল নিশ্চিত করুন' : 'Issue Serial'}
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
