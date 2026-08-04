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
}

interface CalendarOutput {
  meetings: CalendarMeeting[];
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
  const date = new Date(dateString);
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

  const meetings = await calendarClient.getMeetings(targetDate);

  const output: CalendarOutput = {
    meetings: meetings.map((meeting) => ({
      title: meeting.title,
      start: meeting.startTime.toISOString(),
      end: meeting.endTime.toISOString(),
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
}

void main().catch((error) => {
  console.error('Error:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
