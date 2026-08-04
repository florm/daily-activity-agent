import type { Meeting } from '../entities/meeting.js';
import type { Task } from '../entities/task.js';

// Elemento planificado para hoy: una tarea o una reunión.
export interface PlannedTask {
  readonly kind: 'task';
  readonly task: Task;
}

export interface PlannedMeeting {
  readonly kind: 'meeting';
  readonly meeting: Meeting;
}

export type PlannedItem = PlannedTask | PlannedMeeting;
