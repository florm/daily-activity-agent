import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { google } from 'googleapis';
import { OAuth2GoogleAuthProvider } from '../src/infrastructure/auth/googleAuthProvider.js';
import { GoogleCalendarClient } from '../src/infrastructure/calendar/googleCalendarClient.js';

interface CalendarMeeting {
  title: string;
  start: string;
  end: string;
  startLocal: string;
  endLocal: string;
  timeZone: string;
}

interface CalendarOutput {
  meetings: CalendarMeeting[];
  timeZone: string;
}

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

function parseDate(dateString: string): Date {
  // Parsear la fecha como local (no UTC) para evitar problemas de zona horaria
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date format: ${dateString}`);
  }
  return date;
}

async function main(): Promise<void> {
  // Obtener la fecha del argumento o usar hoy
  const dateArg = process.argv[2];
  const targetDate = dateArg ? parseDate(dateArg) : new Date();

  const config = getGoogleAuthConfig();
  const authProvider = new OAuth2GoogleAuthProvider(config);
  const authClient = await authProvider.getClient();

  const calendarApi = google.calendar({ version: 'v3', auth: authClient });
  const calendarClient = new GoogleCalendarClient(calendarApi);

  // Obtener la zona horaria del calendario primario
  let timeZone = 'UTC';
  try {
    const { data: primaryCalendar } = await calendarApi.calendars.get({
      calendarId: 'primary',
    });
    timeZone = primaryCalendar.timeZone ?? 'UTC';
  } catch (error) {
    console.warn('Warning: Could not get calendar timezone, using UTC');
  }

  const meetings = await calendarClient.getMeetings(targetDate);

  // Función para convertir UTC a zona horaria local
  function convertToLocalTime(utcDate: Date, tz: string): string {
    const formatter = new Intl.DateTimeFormat('sv', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const parts = formatter.formatToParts(utcDate);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    const hour = parts.find((p) => p.type === 'hour')?.value;
    const minute = parts.find((p) => p.type === 'minute')?.value;
    const second = parts.find((p) => p.type === 'second')?.value;

    if (!year || !month || !day || !hour || !minute || !second) {
      return utcDate.toISOString();
    }

    return `${year}-${month}-${day}T${hour}:${minute}:${second}`;
  }

  const output: CalendarOutput = {
    timeZone,
    meetings: meetings.map((meeting) => ({
      title: meeting.title,
      start: meeting.startTime.toISOString(),
      end: meeting.endTime.toISOString(),
      startLocal: convertToLocalTime(meeting.startTime, timeZone),
      endLocal: convertToLocalTime(meeting.endTime, timeZone),
      timeZone,
    })),
  };

  // Crear directorio .tmp si no existe
  const tmpDir = path.join(process.cwd(), '.tmp');
  if (!fs.existsSync(tmpDir)) {
    fs.mkdirSync(tmpDir, { recursive: true });
  }

  // Escribir el archivo JSON
  const outputPath = path.join(tmpDir, 'calendar.json');
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log(`Calendar data written to ${outputPath}`);
  console.log(`Time zone: ${timeZone}`);
  console.log(`Meetings found: ${meetings.length}`);
}

void main().catch((error) => {
  console.error('Error:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
