import type { DailyValidator, DailyValidationResult } from './dailyValidator.js';
import type { AgentConfig } from '../../application/agentConfig.js';
import type { Daily } from '../entities/daily.js';
import type { Meeting } from '../entities/meeting.js';
import type { Task } from '../entities/task.js';

// Valida que un agregado Daily cumple las invariantes del dominio y DAILY_RULES.md.
export class DefaultDailyValidator implements DailyValidator {
  validate(daily: Daily, config: AgentConfig): DailyValidationResult {
    const errors: string[] = [];

    this.validateTaskIntegrity(daily, errors);
    this.validateMeetingIntegrity(daily, errors);
    this.validatePlannedItemIntegrity(daily, errors);
    this.validateNoDuplicates(daily, errors);
    this.validateExcludedMeetings(daily, config, errors);
    this.validateBlockerStatuses(daily, config, errors);
    this.validateWorkDoneOrigin(daily, errors);
    this.validateDate(daily, errors);

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return { valid: true, daily, errors: [] };
  }

  private validateTaskIntegrity(daily: Daily, errors: string[]): void {
    for (const task of this.allTasks(daily)) {
      if (!task.id || !task.key || !task.title || !task.status) {
        errors.push(`Task integrity: task with id ${task.id ?? 'unknown'} is missing required fields`);
      }
    }
  }

  private validateMeetingIntegrity(daily: Daily, errors: string[]): void {
    for (const meeting of this.allMeetings(daily)) {
      if (!meeting.id || !meeting.title) {
        errors.push(`Meeting integrity: meeting with id ${meeting.id ?? 'unknown'} is missing required fields`);
        continue;
      }
      if (meeting.startTime >= meeting.endTime) {
        errors.push(`Meeting integrity: meeting ${meeting.title} has invalid time range`);
      }
    }
  }

  private validatePlannedItemIntegrity(daily: Daily, errors: string[]): void {
    for (const item of daily.planned) {
      if (item.kind === 'task' && (!item.task.id || !item.task.key || !item.task.title)) {
        errors.push('PlannedItem integrity: planned task has missing fields');
      }
      if (item.kind === 'meeting' && (!item.meeting.id || !item.meeting.title)) {
        errors.push('PlannedItem integrity: planned meeting has missing fields');
      }
    }
  }

  private validateNoDuplicates(daily: Daily, errors: string[]): void {
    const ids = new Set<string>();
    for (const task of daily.workDone) {
      if (ids.has(task.id)) {
        errors.push(`Duplicate task ${task.key} in workDone`);
      }
      ids.add(task.id);
    }
    for (const task of daily.blockers) {
      if (ids.has(task.id)) {
        errors.push(`Duplicate task ${task.key} in blockers`);
      }
      ids.add(task.id);
    }
    for (const item of daily.planned) {
      if (item.kind === 'task' && ids.has(item.task.id)) {
        errors.push(`Duplicate task ${item.task.key} in planned`);
      }
      if (item.kind === 'task') {
        ids.add(item.task.id);
      }
    }
  }

  private validateExcludedMeetings(daily: Daily, config: AgentConfig, errors: string[]): void {
    for (const item of daily.planned) {
      if (item.kind === 'meeting' && config.calendar.excludedMeetings.includes(item.meeting.title)) {
        errors.push(`Excluded meeting ${item.meeting.title} should not appear in planned`);
      }
    }
  }

  private validateBlockerStatuses(daily: Daily, config: AgentConfig, errors: string[]): void {
    for (const task of daily.blockers) {
      if (!config.jira.blockerStatuses.includes(task.status)) {
        errors.push(`Blocker ${task.key} has status ${task.status}, which is not a configured blocker status`);
      }
    }
  }

  private validateWorkDoneOrigin(daily: Daily, errors: string[]): void {
    for (const task of daily.workDone) {
      if (!task.id || !task.key || !task.title) {
        errors.push(`Work done task ${task.key ?? 'unknown'} has missing fields`);
      }
    }
  }

  private validateDate(daily: Daily, errors: string[]): void {
    if (daily.previousBusinessDay > daily.date) {
      errors.push('previousBusinessDay cannot be after date');
    }
  }

  private allTasks(daily: Daily): Task[] {
    const tasks = [...daily.workDone, ...daily.blockers];
    for (const item of daily.planned) {
      if (item.kind === 'task') {
        tasks.push(item.task);
      }
    }
    return tasks;
  }

  private allMeetings(daily: Daily): Meeting[] {
    return daily.planned
      .filter((item): item is { kind: 'meeting'; meeting: Meeting } => item.kind === 'meeting')
      .map((item) => item.meeting);
  }
}
