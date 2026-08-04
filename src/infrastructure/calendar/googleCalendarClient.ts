import type { calendar_v3 } from 'googleapis';
import type { Meeting } from '../../domain/entities/meeting.js';
import type { Participant } from '../../domain/valueObjects/participant.js';
import type { CalendarClient } from './calendarClient.js';
import { getDayBounds } from '../utils/date.js';

// Implementación de CalendarClient para Google Calendar.
export class GoogleCalendarClient implements CalendarClient {
  constructor(private readonly calendar: calendar_v3.Calendar) {}

  async getMeetings(date: Date): Promise<readonly Meeting[]> {
    try {
      const { data: primaryCalendar } = await this.calendar.calendars.get({
        calendarId: 'primary',
      });

      const timeZone = primaryCalendar.timeZone ?? 'UTC';
      const { start, end } = getDayBounds(date, timeZone);

      const { data } = await this.calendar.events.list({
        calendarId: 'primary',
        timeMin: start.toISOString(),
        timeMax: end.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
        showDeleted: false,
      });

      const events = data.items ?? [];

      return events
        .filter((event) => event.status !== 'cancelled')
        .map((event) => this.toDomain(event));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to fetch meetings from Google Calendar: ${message}`);
    }
  }

  private toDomain(event: calendar_v3.Schema$Event): Meeting {
    const startTime = this.parseEventDateTime(event.start);
    const endTime = this.parseEventDateTime(event.end);

    if (!startTime || !endTime) {
      throw new Error(`Event ${event.id ?? 'unknown'} is missing start or end time`);
    }

    return {
      id: event.id ?? '',
      title: event.summary ?? '',
      startTime,
      endTime,
      participants: this.toParticipants(event.attendees ?? []),
      description: event.description ?? undefined,
      calendarUrl: event.htmlLink ?? undefined,
      conferenceUrl: event.hangoutLink ?? undefined,
    };
  }

  private parseEventDateTime(
    dateTime: calendar_v3.Schema$EventDateTime | null | undefined
  ): Date | undefined {
    if (!dateTime) {
      return undefined;
    }

    if (dateTime.dateTime) {
      return new Date(dateTime.dateTime);
    }

    if (dateTime.date) {
      return new Date(`${dateTime.date}T00:00:00`);
    }

    return undefined;
  }

  private toParticipants(attendees: calendar_v3.Schema$EventAttendee[]): readonly Participant[] {
    return attendees.map((attendee) => ({
      name: attendee.displayName ?? attendee.email ?? '',
      email: attendee.email ?? undefined,
    }));
  }
}
