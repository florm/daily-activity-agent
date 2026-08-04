import type { DailyBuilder } from './dailyBuilder.js';
import type { AgentConfig } from '../../application/agentConfig.js';
import type { CollectedActivity } from '../../application/collectedActivity.js';
import type { Daily } from '../entities/daily.js';
import type { Meeting } from '../entities/meeting.js';
import type { Task } from '../entities/task.js';
import type { PlannedItem } from '../valueObjects/plannedItem.js';
interface TaskFirstStart {
  task: Task;
  firstStartedAt: Date;
}

// Construye el aggregate Daily aplicando las reglas de negocio.
export class DefaultDailyBuilder implements DailyBuilder {
  build(collected: CollectedActivity, config: AgentConfig): Daily {
    return {
      date: collected.targetDate,
      previousBusinessDay: collected.worklogDate,
      workDone: this.buildWorkDone(collected),
      planned: this.buildPlanned(collected, config),
      blockers: this.buildBlockers(collected),
    };
  }

  // R001, R002, R003, R004: trabajo realizado a partir de worklogs, sin duplicados,
  // ordenado por el primer startedAt de cada tarea.
  private buildWorkDone(collected: CollectedActivity): readonly Task[] {
    const tasks = this.aggregateWorklogs(collected);
    return tasks.sort((a, b) => a.firstStartedAt.getTime() - b.firstStartedAt.getTime()).map((entry) => entry.task);
  }

  private aggregateWorklogs(collected: CollectedActivity): TaskFirstStart[] {
    const byTaskId = new Map<string, TaskFirstStart>();

    for (const worklog of collected.worklogs) {
      const task = collected.resolvedTasks.get(worklog.taskId);
      if (!task) {
        continue;
      }

      const existing = byTaskId.get(task.id);
      if (!existing || worklog.startedAt < existing.firstStartedAt) {
        byTaskId.set(task.id, { task, firstStartedAt: worklog.startedAt });
      }
    }

    return Array.from(byTaskId.values());
  }

  // R005, R006, R007: tareas activas + reuniones, excluyendo las configuradas.
  private buildPlanned(collected: CollectedActivity, config: AgentConfig): readonly PlannedItem[] {
    const items: PlannedItem[] = [];

    for (const task of collected.activeTasks) {
      items.push({ kind: 'task', task });
    }

    for (const meeting of collected.meetings) {
      if (this.isMeetingAllowed(meeting, config)) {
        items.push({ kind: 'meeting', meeting });
      }
    }

    return items;
  }

  private isMeetingAllowed(meeting: Meeting, config: AgentConfig): boolean {
    return !config.calendar.excludedMeetings.includes(meeting.title);
  }

  // R008: bloqueos obtenidos directamente de Jira.
  private buildBlockers(collected: CollectedActivity): readonly Task[] {
    return collected.blockedTasks;
  }

}
