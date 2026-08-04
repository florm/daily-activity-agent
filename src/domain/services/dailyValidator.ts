import type { AgentConfig } from '../../application/agentConfig.js';
import type { Daily } from '../entities/daily.js';

// Valida que el aggregate Daily cumple las invariantes y reglas de negocio.
export interface DailyValidator {
  validate(daily: Daily, config: AgentConfig): DailyValidationResult;
}

export interface DailyValidationResult {
  readonly valid: boolean;
  readonly daily?: Daily;
  readonly errors: readonly string[];
}
