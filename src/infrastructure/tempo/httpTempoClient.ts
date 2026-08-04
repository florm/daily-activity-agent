import type { TimeEntry } from '../../domain/entities/timeEntry.js';
import type { AgentConfig } from '../../application/agentConfig.js';
import type { TempoAuthProvider } from '../auth/tempoAuthProvider.js';
import type { TempoClient } from './tempoClient.js';

interface TempoWorklog {
  tempoWorklogId: number;
  jiraWorklogId: number;
  issue: {
    id: number;
    self: string;
  };
  timeSpentSeconds: number;
  billableSeconds: number;
  startDate: string;
  startTime: string;
  description: string;
  author: {
    accountId: string;
    displayName: string;
  };
}

interface TempoWorklogResponse {
  results: TempoWorklog[];
  metadata?: {
    count?: number;
    next?: number;
  };
}

// Implementación de TempoClient usando la REST API v4 de Tempo.
export class HttpTempoClient implements TempoClient {
  private static readonly baseUrl = 'https://api.tempo.io';
  private static readonly limit = 1000;

  constructor(
    private readonly auth: TempoAuthProvider,
    private readonly accountId: string
  ) { }

  async getWorklogs(date: Date, _config: AgentConfig): Promise<readonly TimeEntry[]> {
    const worklogs: TempoWorklog[] = [];
    let offset = 0;

    while (true) {
      const page = await this.fetchPage(date, offset);
      worklogs.push(...page.filter((worklog) => worklog.author.accountId === this.accountId));

      if (page.length < HttpTempoClient.limit) {
        break;
      }

      offset += HttpTempoClient.limit;
    }

    return worklogs.map((worklog) => this.toDomain(worklog));
  }

  private async fetchPage(date: Date, offset: number): Promise<readonly TempoWorklog[]> {
    const token = await this.auth.getToken();
    const dateString = this.formatDate(date);

    const url = new URL('/4/worklogs', HttpTempoClient.baseUrl);
    url.searchParams.append('from', dateString);
    url.searchParams.append('to', dateString);
    url.searchParams.append('offset', offset.toString());
    url.searchParams.append('limit', HttpTempoClient.limit.toString());

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Tempo request failed: ${response.status} ${response.statusText} - ${body}`);
    }

    const data = (await response.json()) as TempoWorklogResponse;
    return data.results ?? [];
  }

  private toDomain(worklog: TempoWorklog): TimeEntry {
    return {
      id: String(worklog.tempoWorklogId),
      taskId: String(worklog.issue.id),
      description: worklog.description,
      startedAt: this.parseStartDateTime(worklog.startDate, worklog.startTime),
      duration: { totalSeconds: worklog.timeSpentSeconds },
    };
  }

  private parseStartDateTime(startDate: string, startTime: string): Date {
    const time = startTime ?? '00:00:00';
    return new Date(`${startDate}T${time}`);
  }

  private formatDate(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
