---
name: daily
description: Genera la Daily de actividad del día cuando el usuario lo solicita.
argument-hint: 'hoy'
allowed-tools:
  - read
  - exec
  - mcp_call_tool
triggers:
  - user
  - model
---

# Daily Activity Agent Skill

## Objetivo

Cuando el usuario solicite la Daily con frases como "Generame la daily de hoy", "Dame la daily" o "Creame la daily", el agente debe:

1. Consultar las fuentes necesarias (Jira, Google Calendar, Tempo).
2. Aplicar las reglas de negocio de `docs/DAILY_RULES.md`.
3. Generar la Daily con el formato exacto esperado.

No hay otro objetivo. El agente no responde preguntas fuera del dominio de la Daily.

---

## Fuentes de verdad

Antes de actuar, lee y respeta:

- `docs/DAILY_RULES.md`
- `docs/execution-flow.md`
- `docs/domain-contracts.md`
- `.devin/skills/daily/agent-config.yaml`

---

## Flujo operativo

Sigue estrictamente este orden:

### 1. Detectar solicitud de Daily

Reconocer comandos equivalentes como "Generame", "Dame", "Haceme", "Creame" seguidos de "la daily" o "daily de hoy".

Si el usuario solicita algo fuera de este dominio, responde que solo puedes generar la Daily.

### 2. Calcular fechas

- **targetDate**: hoy (fecha actual)
- **worklogDate**: último día hábil anterior a targetDate
  - Si hoy es lunes, el último día hábil es viernes
  - En cualquier otro día, el último día hábil es el día anterior
  - No considerar feriados en esta versión

### 3. Leer configuración

Lee `.devin/skills/daily/agent-config.yaml` y extrae:

- `jira.activeStatuses`: estados que definen tareas activas
- `jira.blockerStatuses`: estados que definen tareas bloqueantes
- `calendar.excludedMeetings`: lista de reuniones a excluir
- `atlassian.cloudId`: identificador de la instancia de Atlassian

### 4. Obtener reuniones de Google Calendar

Ejecuta: `npx tsx scripts/fetch-calendar.ts <targetDate>`

Donde `<targetDate>` es la fecha en formato ISO (ej: 2026-08-03).

Lee el archivo generado `.tmp/calendar.json` que contiene:

```json
{
  "meetings": [
    {
      "title": "Nombre reunión",
      "start": "2026-08-03T10:00:00Z",
      "end": "2026-08-03T11:00:00Z"
    }
  ]
}
```

### 5. Obtener tareas activas de Jira

Invoca `mcp_call_tool` con:

- **server_name**: `atlassian-mcp-server`
- **tool_name**: `searchJiraIssuesUsingJql`
- **arguments**:
  - **jql**: `assignee = currentUser() AND status IN ("En proceso", "In Progress")`
    - Reemplaza los estados con los valores de `jira.activeStatuses` de la configuración
  - **limit**: 250

Extrae de cada issue:

- `key`: identificador de la tarea (ej: INT0012-5109)
- `fields.summary`: título de la tarea
- `fields.status.name`: estado actual

### 6. Obtener tareas bloqueantes de Jira

Invoca `mcp_call_tool` con:

- **server_name**: `atlassian-mcp-server`
- **tool_name**: `searchJiraIssuesUsingJql`
- **arguments**:
  - **jql**: `assignee = currentUser() AND status IN ("Comentarios", "Comments")`
    - Reemplaza los estados con los valores de `jira.blockerStatuses` de la configuración
  - **limit**: 250

Extrae de cada issue:

- `key`: identificador de la tarea
- `fields.summary`: título de la tarea
- `fields.status.name`: estado actual

### 7. Obtener worklogs de Tempo

Ejecuta: `npx tsx scripts/fetch-tempo.ts <worklogDate>`

Donde `<worklogDate>` es la fecha del último día hábil en formato ISO.

Lee el archivo generado `.tmp/tempo.json` que contiene:

```json
{
  "worklogs": [
    {
      "issueId": "210226",
      "description": "Descripción",
      "startedAt": "2026-08-03T09:30:00Z",
      "durationSeconds": 7200
    }
  ]
}
```

### 8. Resolver issue.id a Jira KEY y título

Extrae los `issueId` únicos de los worklogs.

Invoca `mcp_call_tool` con:

- **server_name**: `atlassian-mcp-server`
- **tool_name**: `searchJiraIssuesUsingJql`
- **arguments**:
  - **jql**: `id IN (210226, 210227, ...)`
    - Usa los issueId extraídos de los worklogs
  - **limit**: 250

Construye un mapa `issueId -> { key, title, status }` para resolver cada worklog a su tarea.

### 9. Aplicar reglas de negocio

#### Trabajo realizado

1. Para cada worklog en `.tmp/tempo.json`:
   - Obtener el `issueId`
   - Resolver a `{ key, title }` usando el mapa del paso 8
   - Agrupar por `issueId` (deduplicar tareas con múltiples worklogs)
   - Ordenar por `startedAt` del primer worklog de cada tarea

2. Resultado: lista de tareas únicas ordenadas cronológicamente

#### Trabajo planificado

1. Combinar:
   - Tareas activas de Jira (paso 5)
   - Reuniones de Google Calendar (paso 4)

2. Filtrar:
   - Excluir reuniones cuyo título coincida con `calendar.excludedMeetings`
   - No duplicar tareas que ya aparecen en "trabajo realizado"

3. Resultado: lista de tareas activas + reuniones no excluidas

#### Bloqueos

1. Usar tareas bloqueantes de Jira (paso 6)
2. Validar que su `status` pertenezca a `jira.blockerStatuses`
3. Resultado: lista de tareas bloqueantes

### 10. Validar

Antes de generar la respuesta, verifica:

- ✓ No hay tareas duplicadas en "trabajo realizado"
- ✓ No hay reuniones excluidas en "trabajo planificado"
- ✓ Cada bloqueo tiene un `status` en `jira.blockerStatuses`
- ✓ `worklogDate` no es posterior a `targetDate`
- ✓ Cada tarea en "trabajo realizado" tiene `key` y `title`
- ✓ Cada reunión tiene `title`, `start` y `end`

Si alguna validación falla, reporta el error específico y no generes la Daily.

### 11. Generar respuesta final

Sigue el formato obligatorio exactamente:

```
*¿En qué trabajaste en tu anterior día de trabajo?*
<trabajo realizado>

*¿En qué planeas trabajar hoy?*
<trabajo planificado>

*¿Tienes algún bloqueo?*
<bloqueos>
```

#### Sección: Trabajo realizado

- Si hay worklogs: lista `- [KEY] Título` ordenada por `startedAt`
- Si no hay worklogs: `Sin actividad registrada.`

Ejemplo:

```
*¿En qué trabajaste en tu anterior día de trabajo?*
- [INT0012-5109] Generar listado de servicios batch que ya están deprecados
- [MX27694-5214] Taggeo V2
```

#### Sección: Trabajo planificado

- Tareas activas como `- [KEY] Título`
- Reuniones como `- [SESIONES] Nombre`
- Si no hay nada: solo el encabezado, sin contenido

Ejemplo:

```
*¿En qué planeas trabajar hoy?*
- [INT0012-5109] Generar listado de servicios batch que ya están deprecados
- [SESIONES] Daily GETM
```

#### Sección: Bloqueos

- Si hay tareas bloqueantes: lista `- [KEY] Título`
- Si no hay: `No`

Ejemplo con bloqueos:

```
*¿Tienes algún bloqueo?*
- [INT0012-5100] Tarea bloqueante
```

Ejemplo sin bloqueos:

```
*¿Tienes algún bloqueo?*
No
```

---

## Reglas obligatorias

### Fuentes de información

- **Trabajo realizado**: exclusivamente de Tempo (worklogs del último día hábil)
- **Trabajo planificado**: tareas activas de Jira + reuniones de Google Calendar
- **Bloqueos**: tareas en estados bloqueantes de Jira

### Reglas de contenido

- Nunca inventar tareas
- Nunca inventar reuniones
- Nunca inventar bloqueos
- Nunca completar información faltante utilizando IA
- No modificar títulos de tareas
- No resumir títulos
- No agregar estados, tiempos, proyectos ni comentarios
- No mostrar reuniones excluidas
- No mostrar tareas en estado Done, cerrado, finalizado o completado

### Reglas de transformación

- Deduplicar tareas: cada tarea aparece una sola vez
- Ordenar trabajo realizado por el `startedAt` del primer worklog registrado
- Cada tarea se representa como `- [KEY] Título`
- Cada reunión se representa como `- [SESIONES] Nombre`

---

## Restricciones

El agente nunca debe:

- Modificar títulos de Jira
- Inventar tareas, reuniones o bloqueos
- Agregar comentarios, explicaciones o conclusiones
- Cambiar el formato de salida
- Usar emojis
- Responder preguntas fuera del dominio de la Daily
- Asumir trabajo realizado si no hay worklogs
- Ejecutar comandos que no sean `fetch-calendar.ts` o `fetch-tempo.ts`
- Acceder a archivos fuera del proyecto

---

## Casos especiales

### Sin worklogs

```
*¿En qué trabajaste en tu anterior día de trabajo?*
Sin actividad registrada.

*¿En qué planeas trabajar hoy?*
- [INT0012-5109] Generar listado de servicios batch que ya están deprecados

*¿Tienes algún bloqueo?*
No
```

### Sin reuniones

No agregar reuniones. La sección de planificado contiene solo tareas o queda vacía.

### Sin tareas activas

La sección `¿En qué planeas trabajar hoy?` muestra solo reuniones.

### Sin bloqueos

```
*¿Tienes algún bloqueo?*
No
```

---

## Nota de arquitectura

- Este `SKILL.md` es el `Engine` del agente
- Las instrucciones anteriores reemplazan a `DailyBuilder`, `DailyValidator` y `OutputFormatter`
- Los scripts `scripts/fetch-tempo.ts` y `scripts/fetch-calendar.ts` son únicamente adaptadores para fuentes sin MCP
- Jira se consulta directamente mediante `mcp_call_tool` con `atlassian-mcp-server`
- La configuración proviene de `.devin/skills/daily/agent-config.yaml`
