# Análisis de integración con Tempo

## Contexto

Tempo es la fuente de datos para la sección `¿En qué trabajaste en tu anterior día de trabajo?`. La regla de negocio dice:

> Se considera trabajo realizado toda tarea que posea al menos un registro de horas (worklog) correspondiente al último día hábil.

Necesitamos obtener:

1. Todos los worklogs de un usuario para un rango de fechas (el último día hábil).
2. El issue de Jira asociado a cada worklog.
3. La información mínima para construir la sección: `KEY` y `título` de la tarea.

---

## Alternativas analizadas

### 1. MCP oficial de Tempo

**Cómo funciona**

Un MCP oficial de Tempo no existe. Tempo for Jira Cloud no publica un Model Context Protocol server propio, ni figura en la documentación oficial de Tempo.

**Autenticación**

No aplica.

**Ventajas**

- No existen ventajas si el componente no existe.

**Desventajas**

- No hay MCP oficial para Tempo en Jira Cloud.

**Nivel de mantenimiento**

No aplica.

**Compatibilidad con Devin**

No aplica.

**Conclusión**: descartado por inexistencia.

---

### 2. MCP desarrollado por la comunidad

Existen varios repositorios no oficiales que exponen Tempo como MCP server:

- `ivelin-web/tempo-mcp-server`
- `huginnnx/mcp-jira-tempo`
- `reaver89/time-tracker`
- `@esalgado/tempo-mcp-server`
- `Henry-Workshop/tempo-mcp`

**Cómo funciona**

Estos servidores actúan como adaptadores: leen variables de entorno con credenciales de Tempo y/o Jira, exponen tools como `retrieveWorklogs`, `tempo_get`, `list_worklogs` o `time_summary`, y traducen cada invocación del agente a llamadas contra `api.tempo.io` o `rest/api/3`.

**Autenticación**

- `TEMPO_API_TOKEN` o similar, obtenido desde Tempo > Settings > API Integration > New Token.
- Combinado con `JIRA_API_TOKEN`, `JIRA_EMAIL` y `JIRA_BASE_URL` en algunos casos.
- El token de Tempo se le pasa al proceso del MCP server a través de variables de entorno.

**Ventajas**

- Menos código propio.
- El agente Devin puede descubrir y llamar las tools de forma natural.
- Algunos incluyen helpers para casos comunes (resumen por semana, listado por rango).

**Desventajas**

- No son oficiales, por lo que la confiabilidad es baja para un agente productivo.
- Mantenimiento variable: algunos repositorios pueden quedar obsoletos ante cambios en la API de Tempo.
- Exposición adicional de credenciales a un proceso de terceros.
- No hay garantía de que soporten exactamente el filtro por rango de fechas y usuario que necesitamos.
- El mapeo de `issue.id` a `issue.key` sigue siendo responsabilidad del MCP o de Jira; no todos lo resuelven automáticamente.

**Nivel de mantenimiento**

Bajo a moderado. Depende de la actividad del mantenedor del repositorio.

**Compatibilidad con Devin**

Sí, siempre que se configuren en `.devin/mcp_config.local.json`. Sin embargo, como no son oficiales, no se consideran confiables según la regla de arquitectura: *"siempre que exista un MCP confiable"*.

**Conclusión**: descartados por falta de confiabilidad y mantenimiento apropiado para producción.

---

### 3. API REST oficial de Tempo

**Cómo funciona**

Tempo for Jira Cloud expone una API REST pública en `https://api.tempo.io/4/`. El endpoint relevante es:

```text
GET https://api.tempo.io/4/worklogs?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=...&offset=...
```

Parámetros clave:

- `from` y `to`: rango de fechas en formato `YYYY-MM-DD`.
- `limit`: cantidad de worklogs por página (máximo 1.000 en v3, hasta 5.000 en v4).
- `offset`: paginación.
- `project`: filtrar por proyecto (puede repetirse).
- `issue`: filtrar por `issueId` (puede repetirse).

La respuesta incluye, entre otros campos:

```json
{
  "tempoWorklogId": 3920,
  "jiraWorklogId": 14020,
  "issue": {
    "id": 10991,
    "self": "https://tempo-sales.atlassian.net/rest/api/2/issue/CTP-1"
  },
  "timeSpentSeconds": 3600,
  "billableSeconds": 3600,
  "startDate": "2019-11-27",
  "startTime": "16:11:15",
  "description": "asdf",
  "createdAt": "2019-11-27T16:11:23Z",
  "updatedAt": "2019-11-27T16:11:23Z",
  "author": {
    "accountId": "...",
    "displayName": "Taylor"
  }
}
```

> **Nota importante**: en Tempo v4, el objeto `issue` contiene únicamente `id` y `self`. El `issue.key` fue removido. Para mostrar `[KEY] Título` en la Daily es necesario obtener el `key` y el `summary` desde Jira.

**Autenticación**

- Token de API de Tempo.
- Se genera desde: **Tempo > Settings > API Integration > New Token**.
- Scope recomendado: **Worklogs**.
- Se envía en la cabecera:

```text
Authorization: Bearer {YourTempoAccessToken}
```

**Ventajas**

- API oficial, documentada y mantenida por Tempo.
- Control total sobre consultas, paginación y manejo de errores.
- No depende de mantenedores de terceros.
- Permite filtrar exactamente el rango de fechas del último día hábil.
- El token puede rotarse y revocarse desde la consola de Tempo.

**Desventajas**

- Requiere implementar cliente HTTP propio (o adaptar uno existente).
- Requiere manejar paginación.
- La respuesta v4 no incluye `issue.key`, por lo que se necesita una llamada adicional a Jira para resolver `issue.id` -> `issue.key` + `summary`.
- Requiere token de Tempo además del token de Jira.

**Nivel de mantenimiento**

Alto. Tempo mantiene y documenta la API. El riesgo es el mismo para cualquier consumidor de la API.

**Compatibilidad con Devin**

Perfecta. El agente puede llamar a un `TempoClient` implementado en TypeScript a través del código propio. No requiere MCP.

---

## Cómo obtener la información necesaria con la API REST oficial

### 1. Worklogs del usuario para un rango de fechas

Llamar a:

```text
GET https://api.tempo.io/4/worklogs?from={lastBusinessDay}&to={lastBusinessDay}&limit=100&offset=0
```

- `from` y `to` usan `YYYY-MM-DD`.
- El endpoint devuelve worklogs paginados. Iterar con `offset` hasta cubrir todos los resultados.
- Cada worklog trae `author.accountId`. Filtrar por el `accountId` del usuario autenticado si el endpoint no lo hace nativamente.

### 2. Issue de Jira asociado a cada worklog

Cada worklog contiene:

```json
"issue": { "id": 10991, "self": "..." }
```

Para construir la Daily necesitamos `key` y `summary`. Opciones:

#### Opción A: llamar Jira por cada `issue.id`

```text
GET {JIRA_BASE_URL}/rest/api/3/issue/{issueId}?fields=summary
```

- Simple pero ineficiente si hay muchos worklogs.

#### Opción B: buscar en batch con JQL

```text
POST {JIRA_BASE_URL}/rest/api/3/search
jql: id in (10991, 10992, ...)
fields: summary
```

- Más eficiente.
- Requiere agrupar `issue.id`s únicos de todos los worklogs.

#### Opción C: delegar en el MCP de Atlassian para Jira

Si el agente nativo de Devin ya usa el MCP de Atlassian, se puede invocar `get_jira_issue` para cada `issue.id` o un `search_jira_issues` con `id in (...)`. El `AtlassianProvider` puede encargarse de esta resolución.

### 3. Información mínima para la sección "Trabajo realizado"

La Daily requiere:

```text
- [KEY] Título de la tarea
```

Por tanto, para cada worklog se necesita:

- `issue.key` -> `[KEY]`
- `fields.summary` -> `título`
- `startedAt` -> para ordenar las tareas según la jornada (R003)

Una tarea puede tener varios worklogs. Se deduplica por `issue.key` y se ordena por el `startedAt` del primer worklog registrado ese día.

---

## Recomendación

### Usar la API REST oficial de Tempo

**Justificación**:

1. No existe un MCP oficial de Tempo. Los MCPs de comunidad no son confiables para un agente productivo.
2. La API oficial está documentada, soportada y permite el control directo del filtro por fechas y paginación.
3. La arquitectura del proyecto ya acepta implementar `API Providers` cuando no hay MCP adecuado.
4. El mapeo de `issue.id` a `issue.key` se puede resolver reutilizando la integración de Jira (API REST propia o MCP de Atlassian), sin acoplar Tempo al dominio.
5. El token de Tempo es de uso personal y se puede rotar fácilmente, lo que encaja con el modelo de seguridad actual del proyecto.

### Estrategia de implementación propuesta

1. Crear `TempoAuthProvider` que genere la cabecera `Authorization: Bearer {TEMPO_API_TOKEN}`.
2. Crear `TempoClient` que llame a `GET /4/worklogs` para el rango de fechas.
3. En `ActivityCollector` (o en un mapeador intermedio):
   - Extraer `issue.id` de cada worklog.
   - Llamar a Jira para resolver `issue.id` -> `issue.key` y `summary`.
   - Agrupar worklogs por `issue.key`, deduplicar y ordenar por `startedAt`.
4. Convertir el resultado a `TimeEntry` (o directamente a `Task` para `workDone`) en el dominio.

### Variables de entorno adicionales

```text
TEMPO_API_TOKEN=token-de-tempo
TEMPO_BASE_URL=https://api.tempo.io
```

`TEMPO_BASE_URL` puede ser opcional y defaultear a `https://api.tempo.io`.
