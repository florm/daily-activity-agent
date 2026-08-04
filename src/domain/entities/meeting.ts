import type { Participant } from '../valueObjects/participant.js';

// Reunión del calendario del usuario.
export interface Meeting {
  readonly id: string;
  readonly title: string;
  readonly startTime: Date;
  readonly endTime: Date;
  readonly participants: readonly Participant[];
  readonly description?: string;
  readonly calendarUrl?: string;
  readonly conferenceUrl?: string;
}
