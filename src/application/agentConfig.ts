// Configuración del agente cargada desde agent-config.yaml.
export interface AgentConfig {
  readonly jira: {
    readonly activeStatuses: readonly string[];
    readonly blockerStatuses: readonly string[];
  };
  readonly calendar: {
    readonly excludedMeetings: readonly string[];
  };
  readonly output: {
    readonly format: string;
  };
}
