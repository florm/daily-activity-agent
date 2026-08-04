import { google } from 'googleapis';
import type { OAuth2Client } from 'google-auth-library';

// Configuración para autenticar con Google OAuth 2.0.
export interface GoogleAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  refreshToken: string;
}

// Proveedor de autenticación para Google Calendar.
export interface GoogleAuthProvider {
  getClient(): Promise<OAuth2Client>;
}

export class OAuth2GoogleAuthProvider implements GoogleAuthProvider {
  constructor(private readonly config: GoogleAuthConfig) {}

  async getClient(): Promise<OAuth2Client> {
    const client = new google.auth.OAuth2(
      this.config.clientId,
      this.config.clientSecret,
      this.config.redirectUri
    );

    client.setCredentials({
      refresh_token: this.config.refreshToken,
    });

    const { credentials } = await client.refreshAccessToken();
    client.setCredentials(credentials);

    return client;
  }
}
