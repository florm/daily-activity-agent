import type { TimeEntry } from '../../domain/entities/timeEntry.js';



// Adaptador para consultar worklogs de Tempo.
export interface TempoClient {
  getWorklogs(date: Date): Promise<readonly TimeEntry[]>;
}
