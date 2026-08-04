import type { Meeting } from '../domain/entities/meeting.js';
import type { Task } from '../domain/entities/task.js';
import type { TimeEntry } from '../domain/entities/timeEntry.js';

// Datos crudos recolectados desde fuentes externas antes de aplicar reglas de negocio.
export interface CollectedActivity {
  readonly targetDate: Date;
  readonly worklogDate: Date;
  readonly meetings: readonly Meeting[];
  readonly activeTasks: readonly Task[];
  readonly blockedTasks: readonly Task[];
  readonly worklogs: readonly TimeEntry[];
  readonly resolvedTasks: ReadonlyMap<string, Task>;
}
