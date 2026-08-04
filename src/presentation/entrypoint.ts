import type { DailyEngine } from '../application/engine.js';

// Punto de entrada del agente. Recibe comandos y entrega resultados al usuario.
export interface Entrypoint {
  run(command: string, engine: DailyEngine): Promise<void>;
}
