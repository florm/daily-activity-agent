import type { OutputFormatter } from './outputFormatter.js';
import type { Daily } from '../domain/entities/daily.js';
import type { Meeting } from '../domain/entities/meeting.js';
import type { Task } from '../domain/entities/task.js';
import type { PlannedItem } from '../domain/valueObjects/plannedItem.js';

// Genera el texto final de la Daily respetando el formato exacto.
export class DefaultOutputFormatter implements OutputFormatter {
  format(daily: Daily): string {
    const sections: string[] = [
      this.formatWorkDone(daily),
      this.formatPlanned(daily),
      this.formatBlockers(daily),
    ];

    return sections.join('\n\n');
  }

  private formatWorkDone(daily: Daily): string {
    const header = '*¿En qué trabajaste en tu anterior día de trabajo?*';

    if (daily.workDone.length === 0) {
      return `${header}\nSin actividad registrada.`;
    }

    const lines = daily.workDone.map((task) => this.formatTaskLine(task));
    return [header, ...lines].join('\n');
  }

  private formatPlanned(daily: Daily): string {
    const header = '*¿En qué planeas trabajar hoy?*';

    if (daily.planned.length === 0) {
      return header;
    }

    const lines = daily.planned.map((item) => this.formatPlannedItem(item));
    return [header, ...lines].join('\n');
  }

  private formatBlockers(daily: Daily): string {
    const header = '*¿Tienes algún bloqueo?*';

    if (daily.blockers.length === 0) {
      return `${header}\nNo`;
    }

    const lines = daily.blockers.map((task) => this.formatTaskLine(task));
    return [header, ...lines].join('\n');
  }

  private formatTaskLine(task: Task): string {
    return `- [${task.key}] ${task.title}`;
  }

  private formatPlannedItem(item: PlannedItem): string {
    if (item.kind === 'task') {
      return this.formatTaskLine(item.task);
    }

    return this.formatMeetingLine(item.meeting);
  }

  private formatMeetingLine(meeting: Meeting): string {
    return `- [SESIONES] ${meeting.title}`;
  }
}
