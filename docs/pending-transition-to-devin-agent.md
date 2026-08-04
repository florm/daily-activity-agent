# Tareas pendientes para ejecutar el Daily Activity Agent como agente real en Devin

## Resumen ejecutivo

La arquitectura del agente está completa y ordenada en capas. Sin embargo, existen componentes temporales, stubs e interfaces sin implementación que impiden ejecutar el agente en producción dentro de Devin. Este informe lista las tareas pendientes por prioridad.

---

## Prioridad 1: Críticas

### 1. Implementar un `McpExecutor` real para Jira

**Archivo afectado**: `src/infrastructure/jira/atlassianMcpJiraClient.ts`

**Problema**: `AtlassianMcpJiraClient` implementa `JiraClient` pero depende de `McpExecutor`, que es solo una interfaz. No hay una implementación concreta capaz de invocar realmente el MCP de Atlassian desde el código TypeScript.

**Opciones**:

- Si Devin permite inyectar un ejecutor de MCP al runtime: implementar `DevinMcpExecutor`.
- Si el MCP se invoca directamente desde el asistente Devin (sin pasar por Node): `AtlassianMcpJiraClient` no es necesario y puede reemplazarse por una capa de invocación en Devin.
- Si se decide volver a REST: re-crear `HttpJiraClient` y `BasicAuthJiraProvider`.

**Acción recomendada**: Decidir el mecanismo de MCP en Devin e implementar el `McpExecutor` correspondiente.

---

### 2. Implementar `CollectedActivityValidator`

**Archivo afectado**: `src/application/collectedActivityValidator.ts` (interfaz solamente)

**Problema**: El flujo define una etapa `CollectedActivityValidator` entre `ActivityCollector` y `DailyBuilder`, pero no existe una implementación. Esto significa que datos incompletos o huérfanos de worklogs pueden llegar al dominio.

**Acción recomendada**: Crear `DefaultCollectedActivityValidator` que verifique:

- Cada `TimeEntry` tiene un `taskId` resuelto en `resolvedTasks`.
- Todos los `Task` tienen `id`, `key`, `title` y `status`.
- `meetings` y `worklogs` no son `undefined`.

---

### 3. Implementar `Entrypoint` para Devin

**Archivo afectado**: `src/presentation/entrypoint.ts` (interfaz solamente)

**Problema**: No hay un punto de entrada real que reciba el comando del usuario y coordine con `Engine`.

**Acción recomendada**: Crear `DevinEntrypoint` o `CliEntrypoint` que:

- Reciba el comando.
- Construya el `Engine` con todas las dependencias.
- Llame `generateDailyFor(new Date(), config)`.
- Entregue el resultado.

Para Devin, el `Entrypoint` probablemente se implemente como un wrapper que el asistente invoca cuando recibe "Generame la daily de hoy".

---

## Prioridad 2: Altas

### 4. Cargar `AgentConfig` desde `agent-config.yaml`

**Archivo afectado**: `src/application/agentConfig.ts`

**Problema**: Hoy `AgentConfig` es solo una interfaz. No existe un loader que lea `agent-config.yaml` y lo convierta en el objeto.

**Acción recomendada**: Crear `AgentConfigLoader` en Application Layer o Infrastructure que:

- Lea `agent-config.yaml`.
- Valide que `jira.activeStatuses`, `jira.blockerStatuses` y `calendar.excludedMeetings` existan.
- Devuelva un `AgentConfig`.

---

### 5. Definir el punto de entrada del paquete

**Archivo afectado**: `package.json`

**Problema**:

- `main` y `types` apuntan a `dist/application/engine.js`, que es una interfaz.
- El script `dev` apunta a `src/application/engine.ts`, que no es ejecutable.
- No existe `src/index.ts`.

**Acción recomendada**:

- Crear `src/index.ts` como punto de entrada.
- Actualizar `package.json` `main`, `types` y `dev` para apuntar a `src/index.ts`.
- El `index.ts` debe instanciar dependencias, cargar config y exportar el `Engine` o una función `generateDaily`.

---

### 6. Remover o reubicar scripts de desarrollo temporales

**Archivos afectados**:

- `scripts/auth-google.ts`
- `scripts/verify-google-auth.ts`
- `scripts/test-calendar.ts`
- `scripts/run-daily.ts` (solicitado en sesión anterior; si fue creado, contiene `NoopMcpExecutor` temporal)

**Problema**: Son scripts útiles para desarrollo, pero no forman parte del agente Devin real. `auth-google` y `verify-google-auth` pueden seguir siendo útiles, pero `test-calendar` y `run-daily` contienen stubs de Jira/MCP.

**Acción recomendada**:

- `auth-google.ts` y `verify-google-auth.ts`: reubicar a `tools/auth/` o `scripts/keep`.
- `test-calendar.ts`: eliminar o convertir en test de integración.
- `run-daily.ts`: eliminar o reemplazar cuando `McpExecutor` esté listo.

---

## Prioridad 3: Medias

### 7. Actualizar documentación obsoleta

**Archivos afectados**:

- `docs/jira-auth-setup.md`
- `docs/jira-authentication-analysis.md`

**Problema**: Estos documentos describen autenticación REST/Basic Auth de Jira, que ya no se usa. Ahora Jira va por MCP.

**Acción recomendada**:

- Archivar o eliminar `docs/jira-authentication-analysis.md`.
- Actualizar `docs/jira-auth-setup.md` para explicar cómo configurar el MCP de Atlassian en Devin.

---

### 8. Implementar `DevinMcpExecutor` si es posible

**Archivo afectado**: `src/infrastructure/mcp/mcpExecutor.ts`

**Problema**: `McpExecutor` es una abstracción con una única firma. Para que `AtlassianMcpJiraClient` sea funcional en Devin, se necesita una implementación concreta.

**Acción recomendada**: Investigar si Devin expone una forma de llamar MCP tools desde código TypeScript. Si no, considerar que `JiraClient` no se ejecute desde el proceso Node sino que el asistente Devin haga las llamadas y le pase el resultado al `Engine`.

---

### 9. Validar variables de entorno y secretos

**Archivo afectado**: `.env.example`

**Problema**: El `.env.example` ya tiene las variables necesarias, pero el `Engine` no las lee ni las valida.

**Acción recomendada**: Crear un `EnvConfig` o `SecretProvider` que lea y valide:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `TEMPO_API_TOKEN`
- `TEMPO_ACCOUNT_ID`
- `ATLASSIAN_CLOUD_ID`

Este componente puede vivir en `src/infrastructure/config/`.

---

## Prioridad 4: Bajas

### 10. Revisar `package.json` scripts de prueba

**Archivo afectado**: `package.json`

**Problema**: Eliminamos `test:jira` previamente. `test:calendar` podría quedar obsoleto si `CalendarClient` se mantiene con Google Calendar.

**Acción recomendada**: Revisar si los scripts de prueba siguen siendo útiles; si no, eliminarlos.

---

### 11. Eliminar `HttpJiraClient` y `BasicAuthJiraProvider` si no vuelven a usarse

**Estado**: Ya fueron eliminados.

**Acción recomendada**: Si definitivamente no se vuelve a REST, confirmar que no quedan referencias en git ni en docs.

---

## Conclusión

Para ejecutar el Daily Activity Agent como agente real en Devin, las tareas críticas son:

1. **Definir cómo se invoca el MCP de Jira** (¿desde el código con un `McpExecutor` real o desde el asistente Devin?).
2. **Implementar `CollectedActivityValidator` y `Entrypoint`**.
3. **Crear un loader de `AgentConfig` y un punto de entrada real (`src/index.ts`)**.
4. **Limpiar scripts temporales y documentación obsoleta**.

Sin la resolución del punto 1, el resto del pipeline no puede funcionar end-to-end con Jira.
