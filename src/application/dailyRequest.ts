// DTO / Command que representa la solicitud de generar una Daily.
export interface DailyRequest {
  readonly targetDate: Date;
  readonly worklogDate: Date;
}
