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

- `jira.projectKey`: clave del proyecto Jira principal (ej: MX27694)
- `jira.worklogProjectKeys`: lista de proyectos permitidos para worklogs (ej: [MX27694, INT0012])
- `jira.activeStatuses`: estados que definen tareas activas
- `jira.blockerStatuses`: estados que definen tareas bloqueantes
- `calendar.excludedMeetings`: lista de reuniones a excluir
- `atlassian.cloudId`: identificador de la instancia de Atlassian

### 4. Obtener reuniones de Google Calendar

Ejecuta: `npx tsx scripts/fetch-calendar.ts <targetDate>`

Donde `<targetDate>` es la fecha en formato ISO (ej: 2026-08-03).

**IMPORTANTE**: Las reuniones se filtran por la fecha LOCAL (Argentina), no por UTC.

- Una reunión que comienza el 3 de agosto a las 23:30 UTC pero a las 20:30 Argentina es del 3 de agosto.
- Una reunión que comienza el 4 de agosto a las 01:20 UTC pero a las 22:20 Argentina es del 3 de agosto.
- Usa los campos `startLocal` y `endLocal` para determinar la fecha de la reunión.

Lee el archivo generado `.tmp/calendar.json` que contiene:

```json
{
  "timeZone": "America/Argentina/Buenos_Aires",
  "meetings": [
    {
      "title": "Nombre reunión",
      "start": "2026-08-03T10:00:00Z",
      "end": "2026-08-03T11:00:00Z",
      "startLocal": "2026-08-03T07:00:00",
      "endLocal": "2026-08-03T08:00:00",
      "timeZone": "America/Argentina/Buenos_Aires"
    }
  ]
}
```

**Nota importante**: Los campos `start` y `end` están en UTC. Los campos `startLocal` y `endLocal` están en la zona horaria del usuario. Usa los campos locales para mostrar los horarios correctos.

### 5. Obtener tareas activas de Jira

Invoca `mcp_call_tool` con:

- **server_name**: `atlassian-mcp-server`
- **tool_name**: `searchJiraIssuesUsingJql`
- **arguments**:
  - **jql**: `assignee = currentUser() AND status IN ("En proceso", "In Progress") AND project = MX27694`
    - Reemplaza los estados con los valores de `jira.activeStatuses` de la configuración
    - Reemplaza el proyecto con el valor de `jira.projectKey` de la configuración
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
  - **jql**: `assignee = currentUser() AND status IN ("Comentarios", "Comments") AND project = MX27694`
    - Reemplaza los estados con los valores de `jira.blockerStatuses` de la configuración
    - Reemplaza el proyecto con el valor de `jira.projectKey` de la configuración
  - **limit**: 250

Extrae de cada issue:

- `key`: identificador de la tarea
- `fields.summary`: título de la tarea
- `fields.status.name`: estado actual

### 7. Obtener worklogs de Tempo

**Paso 1**: Ejecuta el script

```bash
npx tsx scripts/fetch-tempo.ts <worklogDate>
```

Donde `<worklogDate>` es la fecha del último día hábil en formato ISO (ej: 2026-08-03).

**Paso 2**: Lee el archivo generado `.tmp/tempo.json`

El archivo debe contener:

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

**IMPORTANTE**:

- Si el archivo está vacío (`{"worklogs": []}`), significa que el script no encontró worklogs para esa fecha
- Verifica que la fecha sea correcta (último día hábil)
- Si el script falla, mostrará un error en la consola
- El archivo SIEMPRE debe tener la estructura `{"worklogs": [...]}`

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
   - Resolver a `{ key, title, projectKey }` usando el mapa del paso 8
   - Verificar que el `projectKey` de la tarea esté en `jira.worklogProjectKeys`
   - Agrupar por `issueId` (deduplicar tareas con múltiples worklogs)
   - Ordenar por `startedAt` del primer worklog de cada tarea

2. **Worklogs de registro de horas asociados a reuniones**:
   - Si un worklog pertenece a la tarea `MX27694-10` (Registro horas GETM) y su descripción coincide con el título de una reunión del `worklogDate`, no se muestra como tarea Jira.
   - En su lugar, se representa como `- [SESIONES] Nombre de la reunión` en `trabajo realizado`.

3. **Tareas de INT0012 (Actividades Internas)**:
   - Si una tarea pertenece al proyecto INT0012, usar la descripción del worklog en lugar del título de la tarea de Jira.
   - Formato: `- [KEY] Descripción del worklog`

4. Resultado: lista de tareas únicas ordenadas cronológicamente

#### Trabajo planificado

1. Combinar:
   - Tareas activas de Jira (paso 5)
   - Reuniones de Google Calendar (paso 4)

2. Filtrar tareas y reuniones:
   - **IMPORTANTE**: Usa `startLocal` para determinar la fecha de la reunión, NO `start`
   - Solo incluir reuniones cuya fecha local sea igual a `targetDate`
   - Excluir reuniones cuyo título coincida con `calendar.excludedMeetings`
   - No excluir una tarea de Jira solo porque también aparezca en "trabajo realizado"
   - Dentro de "trabajo planificado", no duplicar tareas ni reuniones entre sí

3. Resultado: lista de tareas activas + reuniones no excluidas

**EJEMPLO**: Una reunión con `startLocal: "2026-08-03T20:30:00"` es del 3 de agosto, aunque `start` sea "2026-08-03T23:30:00Z".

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
- ✓ Todas las tareas en "trabajo realizado" pertenecen a proyectos en `jira.worklogProjectKeys`
- ✓ Todas las tareas en "trabajo planificado" y "bloqueos" pertenecen al proyecto `jira.projectKey`

Si alguna validación falla, reporta el error específico y no generes la Daily.

### 11. Generar respuesta final

**FORMATO EXACTO OBLIGATORIO**

El resultado final SIEMPRE debe entregarse dentro de un bloque de código usando triple backtick (```), sin indicar lenguaje. Esto evita que el cliente (IDE, chat) interprete el markdown y permite al usuario copiar los caracteres `\*`y`-` tal cual.

El contenido dentro del bloque debe ser exactamente:

```
*¿En qué trabajaste en tu anterior día de trabajo?*
<trabajo realizado>

*¿En qué planeas trabajar hoy?*
<trabajo planificado>

*¿Tienes algún bloqueo?*
<bloqueos>
```

#### Sección: Trabajo realizado

- Si hay worklogs: lista de items con `- [KEY] Título` ordenada por `startedAt`
- Si no hay worklogs: `Sin actividad registrada.`

#### Sección: Trabajo planificado

- Tareas activas como items: `- [KEY] Título`
- Reuniones como items: `- [SESIONES] Nombre`
- Si no hay nada: solo el encabezado, sin contenido

#### Sección: Bloqueos

- Si hay tareas bloqueantes: lista de items `- [KEY] Título`
- Si no hay: `No`

**REGLAS DE FORMATO CRÍTICAS**:

1. SIEMPRE envolver el output completo en un bloque de código (triple backtick sin lenguaje)
2. Los títulos de secciones DEBEN estar entre asteriscos: `*Título*`
3. Cada item DEBE empezar con guión y espacio: `- `
4. NO dejar línea en blanco entre el título de sección y el primer ítem
5. NO dejar línea en blanco entre secciones (el último ítem de una sección va inmediatamente antes del título de la siguiente sección)
6. NO agregar espacios adicionales entre items
7. NO cambiar el orden de las secciones
8. NO agregar explicaciones o comentarios adicionales fuera del bloque de código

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
