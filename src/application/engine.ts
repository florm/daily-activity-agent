import type { AgentConfig } from './agentConfig.js';

// Orquesta el flujo de generación de la Daily.
export interface DailyEngine {
  generateDailyFor(targetDate: Date, config: AgentConfig): Promise<string>;
}
