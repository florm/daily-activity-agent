import type { DailyEngine } from './engine.js';
import type { AgentConfig } from './agentConfig.js';
import type { DailyRequest } from './dailyRequest.js';
import type { ActivityCollector } from './activityCollector.js';
import type { DailyBuilder } from '../domain/services/dailyBuilder.js';
import type { DailyValidator } from '../domain/services/dailyValidator.js';
import type { OutputFormatter } from '../presentation/outputFormatter.js';
import { getPreviousBusinessDay } from '../infrastructure/utils/date.js';

// Orquesta el flujo completo de generación de una Daily.
export class DefaultDailyEngine implements DailyEngine {
  constructor(
    private readonly activityCollector: ActivityCollector,
    private readonly dailyBuilder: DailyBuilder,
    private readonly dailyValidator: DailyValidator,
    private readonly outputFormatter: OutputFormatter
  ) {}

  async generateDailyFor(targetDate: Date, config: AgentConfig): Promise<string> {
    const previousBusinessDay = getPreviousBusinessDay(targetDate);
    const request: DailyRequest = {
      targetDate,
      worklogDate: previousBusinessDay,
    };

    const collected = await this.activityCollector.collect(request, config);
    const daily = this.dailyBuilder.build(collected, config);
    const validation = this.dailyValidator.validate(daily, config);

    if (!validation.valid) {
      return this.formatError(validation.errors);
    }

    if (!validation.daily) {
      return 'No se pudo generar la Daily: la validación no devolvió el agregado.';
    }

    return this.outputFormatter.format(validation.daily);
  }

  private formatError(errors: readonly string[]): string {
    return ['No se pudo generar la Daily:', ...errors.map((error) => `- ${error}`)].join('\n');
  }
}
