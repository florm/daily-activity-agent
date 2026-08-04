import type { TimeEntry } from '../../domain/entities/timeEntry.js';
import type { AgentConfig } from '../../application/agentConfig.js';

// Adaptador para consultar worklogs de Tempo.
export interface TempoClient {
  getWorklogs(date: Date, config: AgentConfig): Promise<readonly TimeEntry[]>;
}
