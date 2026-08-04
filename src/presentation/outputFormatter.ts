import type { Daily } from '../domain/entities/daily.js';

// Convierte el aggregate Daily en una representación textual para el usuario.
export interface OutputFormatter {
  format(daily: Daily): string;
}
