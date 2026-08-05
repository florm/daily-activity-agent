import 'dotenv/config';
import { google } from 'googleapis';
import { OAuth2GoogleAuthProvider } from '../src/infrastructure/auth/googleAuthProvider.js';
import { GoogleCalendarClient } from '../src/infrastructure/calendar/googleCalendarClient.js';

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

  const today = new Date();
  const meetings = await calendarClient.getMeetings(today);

  console.log(`Meetings for ${today.toDateString()}: ${meetings.length}\n`);

  for (const meeting of meetings) {
    console.log(`Hora inicio: ${meeting.startTime.toISOString()}`);
    console.log(`Hora fin: ${meeting.endTime.toISOString()}`);
    console.log(`Título: ${meeting.title}`);
    console.log(`Cantidad de asistentes: ${meeting.participants.length}`);
    console.log('---');
  }
}

void main().catch(console.error);
