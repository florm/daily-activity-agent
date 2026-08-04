import type { Duration } from '../valueObjects/duration.js';

// Registro de tiempo vinculado a una tarea.
// `taskId` corresponde al `issue.id` interno de Jira devuelto por Tempo;
// la resolución a `Task` con `key` y `title` es responsabilidad de JiraClient.
export interface TimeEntry {
  readonly id: string;
  readonly taskId: string;
  readonly description?: string;
  readonly startedAt: Date;
  readonly duration: Duration;
}
