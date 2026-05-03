import type { DurationLikeObject } from 'luxon';
import { Duration } from 'luxon';
import { z } from 'zod';

export const ZEnvelopeReminderDurationPeriod = z.object({
  unit: z.enum(['day', 'week', 'month']),
  amount: z.number().int().min(1),
});

export const ZEnvelopeReminderDisabledPeriod = z.object({
  disabled: z.literal(true),
});

export const ZEnvelopeReminderPeriod = z.union([
  ZEnvelopeReminderDurationPeriod,
  ZEnvelopeReminderDisabledPeriod,
]);

export type TEnvelopeReminderPeriod = z.infer<typeof ZEnvelopeReminderPeriod>;
export type TEnvelopeReminderDurationPeriod = z.infer<typeof ZEnvelopeReminderDurationPeriod>;

export const ZEnvelopeReminderSettings = z.object({
  sendAfter: ZEnvelopeReminderPeriod,
  repeatEvery: ZEnvelopeReminderPeriod,
});

export type TEnvelopeReminderSettings = z.infer<typeof ZEnvelopeReminderSettings>;

export const DEFAULT_ENVELOPE_REMINDER_SETTINGS: TEnvelopeReminderSettings = {
  sendAfter: { unit: 'day', amount: 5 },
  repeatEvery: { unit: 'day', amount: 2 },
};

/**
 * Hard upper bound on the window in which automated reminders may be sent.
 * This is now measured from the expiration date, not the sent date.
 * Prevents runaway reminder chains for recipients with no expiration set.
 */
export const MAX_REMINDER_WINDOW_DAYS = 30;

const UNIT_TO_LUXON_KEY: Record<TEnvelopeReminderDurationPeriod['unit'], keyof DurationLikeObject> =
  {
    day: 'days',
    week: 'weeks',
    month: 'months',
  };

export const getEnvelopeReminderDuration = (period: TEnvelopeReminderDurationPeriod): Duration => {
  return Duration.fromObject({ [UNIT_TO_LUXON_KEY[period.unit]]: period.amount });
};

/**
 * Resolve the next reminder timestamp from the config and key dates.
 *
 * REMINDER SEMANTICS (changed from sentAt-based to expiresAt-based):
 * - `sendAfter`: Now means "N days/weeks/months BEFORE expiration", not "AFTER sentAt"
 * - `repeatEvery`: Still means "repeat every N days/weeks/months" between reminders
 *
 * For example:
 * - If expiresAt is 2026-06-30 and sendAfter is 5 days, first reminder is 2026-06-25
 * - If repeatEvery is 2 days, next reminder is 2026-06-27, etc.
 *
 * - `null` config means reminders are disabled.
 * - `{ sendAfter: { disabled: true }, ... }` means never send the first reminder.
 * - `{ repeatEvery: { disabled: true }, ... }` means don't repeat after the first reminder.
 *
 * `expiresAt` is when the signing request expires for this recipient.
 * `lastReminderSentAt` is when the last reminder was sent (null means no reminders sent yet).
 *
 * Returns the next Date the reminder should be sent, or null if no reminder should be sent.
 */
export const resolveNextReminderAt = (options: {
  config: TEnvelopeReminderSettings | null;
  expiresAt: Date | null;
  lastReminderSentAt: Date | null;
}): Date | null => {
  const { config, expiresAt, lastReminderSentAt } = options;

  if (!config) {
    return null;
  }

  // If there's no expiration date, we can't calculate "before expiration" reminders
  if (!expiresAt) {
    return null;
  }

  let candidate: Date;

  // If we haven't sent the first reminder yet, use sendAfter (now meaning "before expiration").
  if (!lastReminderSentAt) {
    if ('disabled' in config.sendAfter) {
      return null;
    }

    const delay = getEnvelopeReminderDuration(config.sendAfter);

    // First reminder = expiresAt - sendAfter (e.g., 5 days before expiration)
    candidate = new Date(expiresAt.getTime() - delay.toMillis());

    // If the candidate is in the past (e.g., expiration is sooner than sendAfter), skip
    if (candidate.getTime() <= Date.now()) {
      return null;
    }
  } else {
    // For subsequent reminders, use repeatEvery.
    if ('disabled' in config.repeatEvery) {
      return null;
    }

    const interval = getEnvelopeReminderDuration(config.repeatEvery);

    // Next reminder = lastReminderSentAt + repeatEvery
    candidate = new Date(lastReminderSentAt.getTime() + interval.toMillis());

    // Don't send reminders after the expiration date
    if (candidate.getTime() >= expiresAt.getTime()) {
      return null;
    }

    // Don't send reminders too far into the past
    if (candidate.getTime() <= Date.now()) {
      return null;
    }
  }

  // Also apply a hard cap to prevent very far future reminders
  // We use expiresAt + MAX_REMINDER_WINDOW_DAYS as an upper bound
  const maxReminderAt = new Date(
    expiresAt.getTime() + Duration.fromObject({ days: MAX_REMINDER_WINDOW_DAYS }).toMillis(),
  );

  if (candidate.getTime() > maxReminderAt.getTime()) {
    return null;
  }

  return candidate;
};
