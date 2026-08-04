import 'dotenv/config';
import { OAuth2GoogleAuthProvider } from '../src/infrastructure/auth/googleAuthProvider.js';

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const redirectUri = process.env.GOOGLE_REDIRECT_URI;
const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

if (!clientId || !clientSecret || !redirectUri || !refreshToken) {
  throw new Error(
    'Missing required Google OAuth environment variables. ' +
    'Make sure .env is created and GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ' +
    'GOOGLE_REDIRECT_URI and GOOGLE_REFRESH_TOKEN are set.'
  );
}

const provider = new OAuth2GoogleAuthProvider({
  clientId,
  clientSecret,
  redirectUri,
  refreshToken,
});

async function main(): Promise<void> {
  const client = await provider.getClient();

  console.log('Google OAuth client is authorized successfully.');
  console.log('Access token present:', Boolean(client.credentials.access_token));
  console.log('Token expiry date:', client.credentials.expiry_date);
}

void main().catch(console.error);
