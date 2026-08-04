import type { ActivityCollector } from './activityCollector.js';
import type { DailyRequest } from './dailyRequest.js';
import type { AgentConfig } from './agentConfig.js';
import type { CollectedActivity } from './collectedActivity.js';
import type { Task } from '../domain/entities/task.js';
import type { CalendarClient } from '../infrastructure/calendar/calendarClient.js';
import type { JiraClient } from '../infrastructure/jira/jiraClient.js';
import type { TempoClient } from '../infrastructure/tempo/tempoClient.js';

// Orquesta la recolección de datos desde los clients externos.
// No aplica reglas de negocio; solo coordina llamadas y resuelve issue.id a Task.
export class DefaultActivityCollector implements ActivityCollector {
  constructor(
    private readonly calendarClient: CalendarClient,
    private readonly jiraClient: JiraClient,
    private readonly tempoClient: TempoClient
  ) { }

  async collect(request: DailyRequest, config: AgentConfig): Promise<CollectedActivity> {
    try {
      const [meetings, activeTasks, blockedTasks, worklogs] = await Promise.all([
        this.calendarClient.getMeetings(request.targetDate),
        this.jiraClient.getActiveTasks(config),
        this.jiraClient.getBlockedTasks(config),
        this.tempoClient.getWorklogs(request.worklogDate, config),
      ]);

      const issueIds = this.extractUniqueIssueIds(worklogs);
      const resolvedTasks =
        issueIds.length > 0
          ? await this.jiraClient.resolveIssueIds(issueIds, config)
          : new Map<string, Task>();

      return {
        targetDate: request.targetDate,
        worklogDate: request.worklogDate,
        meetings,
        activeTasks,
        blockedTasks,
        worklogs,
        resolvedTasks,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Activity collection failed: ${message}`);
    }
  }

  private extractUniqueIssueIds(worklogs: readonly { taskId: string }[]): string[] {
    const ids = new Set<string>();
    for (const worklog of worklogs) {
      ids.add(worklog.taskId);
    }
    return Array.from(ids);
  }
}
