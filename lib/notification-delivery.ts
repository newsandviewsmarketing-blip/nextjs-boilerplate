/** Shared outbound policy. No provider acceptance is reported as actual delivery. */
export function productionEmailEnabled(environment: string | undefined): boolean {
  return environment === 'production';
}
export function acceptanceId(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('id' in payload)) return null;
  const id = payload.id;
  return typeof id === 'string' && id.trim() && id.length <= 200 ? id.trim() : null;
}
export function appointmentNotice(event: string): string {
  switch (event) {
    case 'request_received': return 'You have a new appointment request.';
    case 'appointment_confirmed': return 'Your appointment was confirmed.';
    case 'appointment_declined': return 'An appointment request was declined.';
    case 'appointment_cancelled': return 'An appointment was cancelled.';
    case 'appointment_rescheduled': return 'An appointment time has changed.';
    case 'appointment_completed': return 'An appointment was marked complete.';
    default: return 'An appointment status has changed.';
  }
}
