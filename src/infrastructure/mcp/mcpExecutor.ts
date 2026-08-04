// Abstracción para invocar herramientas de un servidor MCP.
// La implementación concreta depende del runtime (por ejemplo, Devin u otro orquestador).
export interface McpExecutor {
  execute(serverName: string, toolName: string, args: unknown): Promise<unknown>;
}
