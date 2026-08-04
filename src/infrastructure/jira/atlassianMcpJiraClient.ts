import type { Task } from '../../domain/entities/task.js';
import type { AgentConfig } from '../../application/agentConfig.js';
import type { JiraClient } from './jiraClient.js';
import type { McpExecutor } from '../mcp/mcpExecutor.js';

interface McpJiraIssue {
  id: string;
  key: string;
  self: string;
  fields: {
    summary: string;
    status: {
      name: string;
    };
  };
}

interface McpSearchResponse {
  issues: McpJiraIssue[];
}

// Implementación de JiraClient que usa el MCP de Atlassian.
export class AtlassianMcpJiraClient implements JiraClient {
  private static readonly maxResults = 250;

  constructor(
    private readonly mcp: McpExecutor,
    private readonly cloudId: string
  ) { }

  async getActiveTasks(config: AgentConfig): Promise<readonly Task[]> {
    const jql = this.buildStatusJql(config.jira.activeStatuses);
    const issues = await this.search(jql);
    return issues.map((issue) => this.toDomain(issue));
  }

  async getBlockedTasks(config: AgentConfig): Promise<readonly Task[]> {
    const jql = this.buildStatusJql(config.jira.blockerStatuses);
    const issues = await this.search(jql);
    return issues.map((issue) => this.toDomain(issue));
  }

  async resolveIssueIds(
    ids: readonly string[],
    _config: AgentConfig
  ): Promise<ReadonlyMap<string, Task>> {
    const jql = `id IN (${ids.join(',')})`;
    const issues = await this.search(jql);

    const map = new Map<string, Task>();
    for (const issue of issues) {
      map.set(issue.id, this.toDomain(issue));
    }

    return map;
  }

  private buildStatusJql(statuses: readonly string[]): string {
    const list = statuses.map((status) => `"${status}"`).join(', ');
    return `assignee = currentUser() AND status IN (${list})`;
  }

  private async search(jql: string): Promise<readonly McpJiraIssue[]> {
    const result = await this.mcp.execute('atlassian-mcp-server', 'searchJiraIssuesUsingJql', {
      cloudId: this.cloudId,
      jql,
      limit: AtlassianMcpJiraClient.maxResults,
    });

    if (!this.isSearchResponse(result)) {
      throw new Error('Invalid response from Atlassian MCP: expected { issues: [...] }');
    }

    return result.issues;
  }

  private isSearchResponse(result: unknown): result is McpSearchResponse {
    return (
      typeof result === 'object' &&
      result !== null &&
      'issues' in result &&
      Array.isArray((result as { issues: unknown }).issues)
    );
  }

  private toDomain(issue: McpJiraIssue): Task {
    return {
      id: issue.id,
      key: issue.key,
      title: issue.fields.summary,
      status: issue.fields.status.name,
      externalUrl: `${issue.self.split('/rest/api')[0]}/browse/${issue.key}`,
    };
  }
}
