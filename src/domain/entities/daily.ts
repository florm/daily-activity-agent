import type { Task } from './task.js';
import type { PlannedItem } from '../valueObjects/plannedItem.js';

// Aggregate root del dominio. Representa el resultado completo de la actividad diaria.
export interface Daily {
  readonly date: Date;
  readonly previousBusinessDay: Date;
  readonly workDone: readonly Task[];
  readonly planned: readonly PlannedItem[];
  readonly blockers: readonly Task[];
}
