import type { DailyRequest } from './dailyRequest.js';
import type { AgentConfig } from './agentConfig.js';
import type { CollectedActivity } from './collectedActivity.js';

// Coordina la recolección de datos desde los clients externos.
export interface ActivityCollector {
  collect(request: DailyRequest, config: AgentConfig): Promise<CollectedActivity>;
}
