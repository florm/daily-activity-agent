import type { AgentConfig } from './agentConfig.js';
import type { CollectedActivity } from './collectedActivity.js';

// Valida que los datos recolectados sean utilizables antes de construir Daily.
export interface CollectedActivityValidator {
  validate(collected: CollectedActivity, config: AgentConfig): CollectedActivityValidationResult;
}

export interface CollectedActivityValidationResult {
  readonly valid: boolean;
  readonly collected?: CollectedActivity;
  readonly errors: readonly string[];
}
