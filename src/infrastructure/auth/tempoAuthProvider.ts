// Proveedor de autenticación para la API de Tempo.
export interface TempoAuthProvider {
  getToken(): Promise<string>;
}

// Autenticación mediante un token de API de Tempo.
export class ApiTokenTempoAuthProvider implements TempoAuthProvider {
  constructor(private readonly apiToken: string) { }

  async getToken(): Promise<string> {
    return this.apiToken;
  }
}
