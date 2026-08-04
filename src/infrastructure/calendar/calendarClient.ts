import type { Meeting } from '../../domain/entities/meeting.js';

// Adaptador para consultar reuniones de un calendario externo.
export interface CalendarClient {
  getMeetings(date: Date): Promise<readonly Meeting[]>;
}
