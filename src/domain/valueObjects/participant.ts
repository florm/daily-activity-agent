// Persona que participa en una reunión o registra un worklog.
export interface Participant {
  readonly name: string;
  readonly email?: string;
}
