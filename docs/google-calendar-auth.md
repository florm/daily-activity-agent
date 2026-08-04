# Google Calendar Authentication Setup

This guide explains how to authorize `daily-activity-agent` to read your Google Calendar events.

## What you need

- A Google account.
- Access to the [Google Cloud Console](https://console.cloud.google.com/).

## Step-by-step configuration

### 1. Create a Google Cloud project

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Go to the project selector and click **New Project**.
3. Enter a name (e.g. `daily-activity-agent`) and click **Create**.
4. Make sure the new project is selected in the project selector.

### 2. Enable the Google Calendar API

1. Go to **APIs & Services > Library**.
2. Search for **Google Calendar API**.
3. Click on it and then click **Enable**.

### 3. Configure the OAuth consent screen

1. Go to **APIs & Services > OAuth consent screen**.
2. Select **External** and click **Create**.
3. Fill in the required fields:
   - **App name**: `Daily Activity Agent`
   - **User support email**: your email
   - **Developer contact information**: your email
4. Click **Save and Continue** until you reach **Back to Dashboard**.
5. Under **Test users**, click **Add users** and add your own email address.

### 4. Create OAuth 2.0 credentials

1. Go to **APIs & Services > Credentials**.
2. Click **Create Credentials > OAuth client ID**.
3. Select **Web application** as the application type.
4. Name it `daily-activity-agent`.
5. Under **Authorized redirect URIs**, add:
   ```
   http://localhost:3000/oauth2callback
   ```
6. Click **Create**.
7. Copy the **Client ID** and **Client secret**.

### 5. Configure environment variables

1. In the project root, copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in the values you copied in the previous step:
   ```
   GOOGLE_CLIENT_ID=your-client-id
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback
   GOOGLE_REFRESH_TOKEN=
   ```
   Leave `GOOGLE_REFRESH_TOKEN` empty for now.

### 6. Obtain a refresh token

1. Run the provided authorization script:
   ```bash
   npm run auth:google
   ```
2. Open the printed URL in your browser.
3. Sign in with the Google account you added as a test user and authorize the application.
4. The script will capture the authorization code and print a **Refresh token** in the terminal.
5. Copy the refresh token and paste it into your `.env` file as `GOOGLE_REFRESH_TOKEN`.

### 7. Verify authorization

Once `GOOGLE_REFRESH_TOKEN` is set, the `GoogleAuthProvider` can be used to obtain a valid `OAuth2Client`:

```typescript
import { OAuth2GoogleAuthProvider } from './src/auth/googleAuthProvider.js';

const provider = new OAuth2GoogleAuthProvider({
  clientId: process.env.GOOGLE_CLIENT_ID!,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
  redirectUri: process.env.GOOGLE_REDIRECT_URI!,
  refreshToken: process.env.GOOGLE_REFRESH_TOKEN!,
});

const client = await provider.getClient();
console.log('Google client authorized successfully');
```

If `provider.getClient()` resolves without errors, the project is authorized to access Google Calendar in read-only mode.

## Notes

- The application requests only the `calendar.readonly` scope.
- The refresh token should be stored securely and never committed to version control.
- Make sure `.env` is listed in `.gitignore`.
