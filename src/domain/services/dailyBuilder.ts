import type { AgentConfig } from '../../application/agentConfig.js';
import type { CollectedActivity } from '../../application/collectedActivity.js';
import type { Daily } from '../entities/daily.js';

// Construye el aggregate Daily aplicando las reglas de negocio.
export interface DailyBuilder {
  build(collected: CollectedActivity, config: AgentConfig): Daily;
}
