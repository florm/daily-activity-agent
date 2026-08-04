import type { Task } from '../../domain/entities/task.js';
import type { AgentConfig } from '../../application/agentConfig.js';

// Adaptador para consultar tareas de Jira Cloud.
export interface JiraClient {
  getActiveTasks(config: AgentConfig): Promise<readonly Task[]>;
  getBlockedTasks(config: AgentConfig): Promise<readonly Task[]>;
  resolveIssueIds(ids: readonly string[], config: AgentConfig): Promise<ReadonlyMap<string, Task>>;
}
