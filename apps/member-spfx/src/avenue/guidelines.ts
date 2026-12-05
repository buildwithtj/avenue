// "Reservation Guidelines" (client, 5 Dec 2026, Part 2 sec. 3): the six headed sections shown inside a reservation. The text is the client's, word for word.
export interface IGuideline { icon: string; heading: string; paragraphs: string[] }

export const RESERVATION_GUIDELINES: IGuideline[] = [
  { icon: 'clock-3', heading: 'Early Access', paragraphs: [
    'Members may access the facility up to 30 minutes before their scheduled reservation for preparation and setup. This time is complimentary and may not be used for production.'] },
  { icon: 'sparkles', heading: 'Post-Reservation Cleanup', paragraphs: [
    'Members have 30 complimentary minutes following their scheduled reservation to complete cleanup, sanitize equipment and restore their assigned workspace. All production activities must conclude by the scheduled reservation end time.'] },
  { icon: 'id-card', heading: 'Membership Utilization', paragraphs: [
    'Complimentary setup and cleanup periods do not count toward your monthly membership-hour allowance.'] },
  { icon: 'shield-check', heading: 'Reservation Management & Accountability', paragraphs: [
    'Members are responsible for reserving sufficient time to complete their production activities, arriving on time and adhering to their scheduled reservation period. Late arrivals and production overruns must not interfere with another member\'s reservation.',
    'Reserved time represents a commitment of facility capacity, equipment and workspace that would otherwise be available to other members. Accordingly, reservations will not be reduced, credited or refunded due to late arrival, early completion or unused reserved time.',
    'Once a reservation has commenced, requests to reduce or otherwise adjust the original reserved hours will only be considered under extenuating circumstances and are subject to facility management approval.'] },
  { icon: 'rotate-cw', heading: 'Reservation Extensions', paragraphs: [
    'Members requiring additional production time must request an extension through Avenue before their scheduled reservation ends. Extensions are subject to equipment and workspace availability and must not interfere with subsequent reservations. Applicable additional charges will be reflected on your monthly invoice.'] },
  { icon: 'x-circle', heading: 'Cancellation Policy', paragraphs: [
    'Reservations may be cancelled without penalty at least 24 hours before the scheduled start time. Cancellation requests within 24 hours are subject to facility management approval and applicable policies.'] }
];
