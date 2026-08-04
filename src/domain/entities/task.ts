// Tarea de trabajo. El status es un string libre para evitar acoplamiento a Jira.
export interface Task {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly status: string;
  readonly externalUrl?: string;
}
