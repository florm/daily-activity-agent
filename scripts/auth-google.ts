import 'dotenv/config';
import { google } from 'googleapis';
import http from 'node:http';
import { URL } from 'node:url';

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const redirectUri = process.env.GOOGLE_REDIRECT_URI ?? 'http://localhost:3000/oauth2callback';
const port = Number(process.env.GOOGLE_AUTH_PORT ?? '3000');

if (!clientId || !clientSecret) {
  throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required');
}

const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: ['https://www.googleapis.com/auth/calendar.readonly'],
});

console.log('Open the following URL in your browser to authorize the application:');
console.log(authUrl);

const server = http.createServer(async (req, res) => {
  if (!req.url) {
    res.end('No request URL');
    return;
  }

  const url = new URL(req.url, redirectUri);
  const code = url.searchParams.get('code');

  if (!code) {
    res.end('Authorization code not found in request');
    return;
  }

  const { tokens } = await oauth2Client.getToken(code);

  res.end('Authorization successful. You can close this tab.');
  server.close();

  console.log('\nTokens received:');
  console.log('Refresh token (save this in .env as GOOGLE_REFRESH_TOKEN):', tokens.refresh_token);
  console.log('Access token:', tokens.access_token);
  console.log('Expiry date:', tokens.expiry_date);
});

server.listen(port, () => {
  console.log(`Waiting for OAuth callback on port ${port}...`);
});
