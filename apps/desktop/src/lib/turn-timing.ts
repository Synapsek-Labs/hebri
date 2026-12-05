/** Display metadata only: never infer a duration from gaps between messages. */
export function readTurnTiming(value: unknown): { completedAt?: number; durationS?: number } {
  if (!value || typeof value !== 'object') {
    return {}
  }
  const { completed_at: end, duration_s: duration } = value as Record<string, unknown>

  if (
    typeof end !== 'number' ||
    !Number.isFinite(end) ||
    end <= 0 ||
    Number.isNaN(new Date(end * 1000).getTime()) ||
    typeof duration !== 'number' ||
    !Number.isFinite(duration) ||
    duration < 0
  ) {
    return {}
  }

  return { completedAt: end, durationS: duration }
}
