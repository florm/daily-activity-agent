import 'dotenv/config';
import { google } from 'googleapis';
import { OAuth2GoogleAuthProvider } from '../src/infrastructure/auth/googleAuthProvider.js';
import { GoogleCalendarClient } from '../src/infrastructure/calendar/googleCalendarClient.js';
import { getDayBounds } from '../src/infrastructure/utils/date.js';

function getGoogleAuthConfig(): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  refreshToken: string;
} {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !redirectUri || !refreshToken) {
    throw new Error(
      'Missing required Google OAuth environment variables. ' +
      'Check GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI and GOOGLE_REFRESH_TOKEN.'
    );
  }

  return { clientId, clientSecret, redirectUri, refreshToken };
}

async function main(): Promise<void> {
  const config = getGoogleAuthConfig();
  const authProvider = new OAuth2GoogleAuthProvider(config);
  const authClient = await authProvider.getClient();

  const calendarApi = google.calendar({ version: 'v3', auth: authClient });
  const calendarClient = new GoogleCalendarClient(calendarApi);

  console.log('=== Google Calendar Debug ===\n');

  // Obtener información del calendario primario
  const { data: primaryCalendar } = await calendarApi.calendars.get({
    calendarId: 'primary',
  });

  const timeZone = primaryCalendar.timeZone ?? 'UTC';
  console.log(`Calendar ID: ${primaryCalendar.id}`);
  console.log(`Calendar Name: ${primaryCalendar.summary}`);
  console.log(`Time Zone: ${timeZone}\n`);

  // Obtener reuniones de hoy
  const today = new Date();
  console.log(`Fetching meetings for: ${today.toDateString()}\n`);

  const meetings = await calendarClient.getMeetings(today);

  console.log(`Total meetings found: ${meetings.length}\n`);

  if (meetings.length === 0) {
    console.log('No meetings found for today.');
    return;
  }

  // Mostrar información detallada de cada reunión
  for (const meeting of meetings) {
    console.log(`Title: ${meeting.title}`);
    console.log(`Start (UTC): ${meeting.startTime.toISOString()}`);
    console.log(`End (UTC): ${meeting.endTime.toISOString()}`);

    // Convertir a zona horaria local
    const formatter = new Intl.DateTimeFormat('sv', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const startLocal = formatter.format(meeting.startTime);
    const endLocal = formatter.format(meeting.endTime);

    console.log(`Start (${timeZone}): ${startLocal}`);
    console.log(`End (${timeZone}): ${endLocal}`);
    console.log(`Participants: ${meeting.participants.length}`);
    console.log('---\n');
  }

  // Mostrar los bounds del día
  const bounds = getDayBounds(today, timeZone);
  console.log(`Day bounds for ${timeZone}:`);
  console.log(`Start: ${bounds.start.toISOString()}`);
  console.log(`End: ${bounds.end.toISOString()}`);
}

void main().catch(console.error);
