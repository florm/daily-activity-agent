# Investigación: invocación de MCP desde código TypeScript y Devin

## Objetivo

Determinar si un proceso Node.js del proyecto `daily-activity-agent` puede invocar directamente herramientas MCP (específicamente el de Atlassian) o si las invocaciones se realizan exclusivamente desde el runtime del agente Devin.

---

## Hallazgos principales

### 1. MCP en Devin es una extensión del runtime del agente

Según la documentación oficial de Devin:

> MCP (Model Context Protocol) lets you connect external tool servers to Devin CLI, giving the agent access to APIs, databases, issue trackers, and any other service you can wrap in an MCP server. [...] When you configure an MCP server, its tools become available to the agent just like built-in tools. The agent can discover what tools are available and call them as needed.

**Referencia**: [MCP Overview - Devin Docs](https://docs.devin.ai/cli/extensibility/mcp/overview)

**Conclusión**: En Devin, el **agente** (el LLM) descubre y llama las herramientas MCP. El proceso Node.js del proyecto no tiene acceso automático a esas invocaciones.

---

### 2. Un proceso Node puede invocar MCP si implementa un cliente MCP

El SDK oficial de TypeScript (`@modelcontextprotocol/sdk/client`) permite crear clientes MCP en un proceso Node. Para ello se requiere:

- Instanciar un `Client`.
- Conectar un transporte (`StdioClientTransport`, `StreamableHTTPClientTransport` o `SSEClientTransport`).
- Llamar `client.callTool({ name, arguments })`.

Ejemplo:

```ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'my-client', version: '1.0.0' });
const transport = new StdioClientTransport({
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-example'],
});

await client.connect(transport);
const result = await client.callTool({
  name: 'search-issues',
  arguments: { cloudId: '...', jql: '...' },
});
```

**Referencias**:

- [MCP TypeScript SDK - Call tools](https://ts.sdk.modelcontextprotocol.io/v2/clients/calling.html)
- [MCP TypeScript SDK - Client](https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/client/client/client.html)
- [Build your first client](https://ts.sdk.modelcontextprotocol.io/v2/get-started/first-client.html)

**Conclusión**: Tecnicamente es posible que un proceso Node llame MCP, **pero solo si dispone de un transporte válido hacia un MCP server**. El SDK no conecta automáticamente con los servidores configurados en Devin.

---

### 3. El MCP de Atlassian en Devin no expone un endpoint consumible por Node

El `atlassian-mcp-server` que aparece en el entorno Devin no es un paquete npm ni un ejecutable local. Es un server remoto integrado en la plataforma. Para que el código Node lo use, sería necesario contar con:

- Un commando `stdio` (`npx -y @atlassian/mcp-server` u otro equivalente).
- Una URL HTTP con headers de autenticación.
- O bien, que Devin exponga el server a procesos locales (lo cual no está documentado).

La documentación de Devin muestra que los servidores MCP pueden configurarse como `stdio`, `sse` o `http` con una URL, pero el usuario/admin debe proporcionar esos datos. Si el Atlassian MCP está disponible como integración nativa, no hay URL ni comando público para usarlo desde Node.

**Referencia**: [MCP Configuration - Devin Docs](https://cognitionai.mintlify.app/cli/extensibility/mcp/configuration)

---

## Conclusión central

**El MCP de Atlassian no puede ser invocado directamente desde el proyecto TypeScript del Daily Activity Agent de forma sencilla.**

En Devin, las invocaciones a herramientas MCP son responsabilidad del runtime del agente. El agente (LLM) es quien decide llamar `mcp__atlassian-mcp-server__searchJiraIssuesUsingJql`. El proceso Node no hereda esa capacidad.

---

## Impacto en la arquitectura actual

### Componentes afectados

- `src/infrastructure/mcp/mcpExecutor.ts` (interfaz abstracta).
- `src/infrastructure/jira/atlassianMcpJiraClient.ts` (implementación que depende de `McpExecutor`).
- `src/application/defaultDailyEngine.ts` (usa `JiraClient`, pero no hay implementación real).`

### Problema

`AtlassianMcpJiraClient` y `McpExecutor` son stubs arquitectónicamente correctos, pero **no tienen un canal de ejecución real** dentro de Devin. Si el agente intenta ejecutar `DefaultDailyEngine` como un script Node, el `McpExecutor` inyectado debe ser una implementación real. Si no existe, Jira no devolverá datos.

---

## Alternativas

### A. Implementar `JiraClient` con la REST API oficial

- Re-crear `HttpJiraClient` y `BasicAuthJiraProvider` en `src/infrastructure/jira/`.
- Ventaja: el proceso Node es autosuficiente.
- Desventaja: requiere `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` y rompe con la idea de usar MCP.
- Impacto: mínimo en la arquitectura; `JiraClient` sigue siendo el contrato.

### B. No usar `JiraClient` desde el proceso Node

- El asistente Devin invoca directamente `mcp__atlassian-mcp-server__searchJiraIssuesUsingJql`.
- El asistente construye una `CollectedActivity` parcial y la pasa al `Engine`.
- Impacto: rompe la arquitectura, porque `ActivityCollector` ya no orquesta Jira. No recomendable.

### C. Implementar `McpExecutor` con el SDK oficial y conectar al server de Atlassian

- Instalar `@modelcontextprotocol/sdk`.
- Obtener una URL o comando para el server de Atlassian.
- Implementar `StdioMcpExecutor` o `HttpMcpExecutor`.
- Ventaja: mantiene la arquitectura MCP.
- Desventaja: depende de tener acceso al server. Si Atlassian MCP solo existe dentro de Devin, no es viable.

### D. Usar Devin como orquestador externo y el TypeScript como formatter

- El asistente Devin hace las llamadas a Google, Jira y Tempo.
- Los resultados se inyectan manualmente en `DailyBuilder` y `OutputFormatter`.
- Impacto: el motor no es autónomo. No es el objetivo del proyecto.

---

## Recomendación

Si el objetivo es que `daily-activity-agent` se ejecute **como un script autónomo en Node**, la opción más pragmática es:

> **Volver a implementar `HttpJiraClient` con la REST API de Jira.**

Esto permite que el agente funcione end-to-end sin depender de que Devin invoque MCP. El `McpExecutor` y `AtlassianMcpJiraClient` pueden conservarse como una implementación alternativa para cuando haya un canal MCP disponible.

Si el objetivo es que Devin sea el runtime, entonces el código Node no necesita invocar MCP; el asistente debe hacerlo. En ese caso, `AtlassianMcpJiraClient` no aporta valor y debería eliminarse o reemplazarse por una capa fina que reciba los resultados del asistente.

---

## Referencias consultadas

1. [MCP Overview - Devin Docs](https://docs.devin.ai/cli/extensibility/mcp/overview)
2. [MCP Configuration - Devin Docs](https://cognitionai.mintlify.app/cli/extensibility/mcp/configuration)
3. [MCP TypeScript SDK - Call tools](https://ts.sdk.modelcontextprotocol.io/v2/clients/calling.html)
4. [MCP TypeScript SDK - Client](https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/client/client/client.html)
5. [Build your first client - MCP TS SDK](https://ts.sdk.modelcontextprotocol.io/v2/get-started/first-client.html)
