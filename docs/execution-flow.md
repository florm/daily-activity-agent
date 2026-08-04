# Flujo de ejecución del Daily Activity Agent — v2

## Cambios respecto a la versión anterior

- Se introdujo `DailyRequest` con `targetDate` y `worklogDate`, eliminando la ambigüedad entre "hoy" y "último día hábil".
- `ActivityCollector` ahora solo coordina la recolección de datos externos y devuelve `CollectedActivity` sin aplicar reglas de negocio.
- Se agregó `DailyBuilder`, responsable de transformar `CollectedActivity` en el aggregate `Daily` aplicando deduplicación, agrupación, ordenamiento y construcción de `PlannedItem`.
- Se agregó `DailyValidator` entre `DailyBuilder` y `OutputFormatter` para garantizar consistencia y cumplimiento de `DAILY_RULES.md`.
- `AtlassianProvider` fue renombrado a `JiraClient` para reflejar la capacidad concreta que utiliza el agente.
- La configuración de estados activos, estados bloqueantes y reuniones excluidas se movió conceptualmente a `agent-config.yaml`; el flujo no contiene más valores hardcodeados.
- Se actualizó el diagrama de secuencia para reflejar la nueva arquitectura.

---

## Objetivo

Describir el pipeline completo desde que el usuario solicita `Generame la daily de hoy` hasta que el agente devuelve el texto final.

Cada paso indica:

- El componente responsable.
- La información de entrada.
- La información de salida.
- Las reglas de `DAILY_RULES.md` aplicadas.

---

## Componentes principales

| Componente          | Responsabilidad                                                               |
| ------------------- | ----------------------------------------------------------------------------- |
| `Entrypoint`        | Recibe el comando del usuario y dispara el motor.                             |
| `Engine`            | Calcula el `DailyRequest` y coordina el pipeline.                             |
| `DailyRequest`      | Value object con `targetDate` y `worklogDate`.                                |
| `ActivityCollector` | Invoca clients externos y devuelve `CollectedActivity` sin reglas de negocio. |
| `CalendarClient`    | Obtiene reuniones del día.                                                    |
| `JiraClient`        | Obtiene tareas activas, bloqueantes y resuelve `issue.id` a `Task`.           |
| `TempoClient`       | Obtiene worklogs de `worklogDate`.                                            |
| `DailyBuilder`      | Transforma `CollectedActivity` en `Daily` aplicando reglas de negocio.        |
| `DailyValidator`    | Valida que `Daily` cumpla con el modelo, la configuración y `DAILY_RULES.md`. |
| `OutputFormatter`   | Genera el texto final con el formato exacto.                                  |

---

## Configuración externa

Todas las reglas configurables deben provenir de `agent-config.yaml`. El flujo no contiene valores fijos.

```yaml
jira:
  activeStatuses:
    - 'En proceso'
    - 'In Progress'
  blockedStatuses:
    - 'Comentarios'
    - 'Comments'

calendar:
  excludedMeetings:
    - '[MX26955-7][GETM] The best Team'
```

### Valores que deben provenir de configuración

- Estados que definen tareas activas.
- Estados que definen tareas bloqueantes.
- Lista de reuniones excluidas.
- Límite de paginación de cada API (opcional).
- Zona horaria por defecto (opcional; si no se provee, usa la del calendario).

---

## Paso 0: El usuario solicita la Daily

**Actor**: Usuario.

**Entrada**: comando equivalente a `Generame la daily de hoy`.

**Reglas aplicables**:

- Los comandos `Generame`, `Dame`, `Haceme` y `Creame` la `daily de hoy` son equivalentes.
- El agente no responde preguntas fuera del dominio de la generación de la Daily.

**Salida**: intención reconocida y fecha objetivo (`hoy`).

---

## Paso 1: Entrypoint interpreta el comando

**Componente**: `Entrypoint`.

**Entrada**: texto del usuario.

**Proceso**:

1. Identifica el comando como `daily de hoy`.
2. Determina `targetDate = hoy`.
3. Llama a `Engine.generateDailyFor(targetDate)`.

**Salida**: llamada a `Engine`.

---

## Paso 2: Engine construye `DailyRequest`

**Componente**: `Engine`.

**Entrada**: `targetDate`.

**Proceso**:

1. Calcula `worklogDate` como el último día hábil anterior a `targetDate`.
2. No se consideran feriados en esta primera versión.

```text
DailyRequest {
  targetDate: Date     // hoy
  worklogDate: Date    // último día hábil
}
```

**Reglas aplicables**:

- Definición de **Último día hábil**.
- Tabla de mapeo (Lunes->Viernes, Martes->Lunes, etc.).

**Salida**: `DailyRequest`.

---

## Paso 3: ActivityCollector inicia la recolección

**Componente**: `ActivityCollector`.

**Entrada**: `DailyRequest` y `AgentConfig`.

**Proceso**:

1. Dispara en paralelo tres consultas independientes:
   - `CalendarClient.getMeetings(request.targetDate)`
   - `JiraClient.getActiveTasks(config)`
   - `JiraClient.getBlockedTasks(config)`
   - `TempoClient.getWorklogs(request.worklogDate, config)`
2. Espera todas las respuestas.
3. Si los worklogs contienen `issue.id` sin `key`, invoca `JiraClient.resolveIssueIds(ids, config)` para obtener `Task`.

**Responsabilidad clave**: solo coordinar la obtención de datos; no aplicar reglas de negocio.

**Salida**: `CollectedActivity`.

```text
CollectedActivity {
  meetings: Meeting[]
  activeTasks: Task[]
  blockedTasks: Task[]
  worklogs: TimeEntry[]
  resolvedTasks: Map<string, Task>   // issue.id -> Task
}
```

---

## Paso 4: CalendarClient obtiene reuniones de `targetDate`

**Componente**: `CalendarClient`.

**Entrada**: `targetDate`.

**Proceso**:

1. Autentica con `GoogleAuthProvider`.
2. Obtiene la zona horaria del calendario primario.
3. Consulta eventos entre las 00:00 y 23:59 de `targetDate`.
4. Ignora eventos cancelados.
5. Convierte los eventos a `Meeting`.

**Nota**: el filtro de reuniones excluidas se aplica en `DailyBuilder` usando `agent-config.yaml`.

**Reglas aplicables**:

- R006 - Reuniones del día.

**Salida**: `Meeting[]`.

---

## Paso 5: JiraClient obtiene tareas activas

**Componente**: `JiraClient`.

**Entrada**: `AgentConfig` con `jira.activeStatuses`.

**Proceso**:

1. Construye JQL usando los estados activos de la configuración:
   ```text
   assignee = currentUser() AND status IN ("En proceso", "In Progress")
   ```
2. Invoca el MCP de Atlassian para buscar issues.
3. Mapea los issues a `Task`.

**Reglas aplicables**:

- R005 - Trabajo planificado.
- Configuración de **Estados activos**.

**Salida**: `Task[]` activas.

---

## Paso 6: JiraClient obtiene tareas bloqueantes

**Componente**: `JiraClient`.

**Entrada**: `AgentConfig` con `jira.blockedStatuses`.

**Proceso**:

1. Construye JQL usando los estados bloqueantes de la configuración:
   ```text
   assignee = currentUser() AND status IN ("Comentarios", "Comments")
   ```
2. Invoca el MCP de Atlassian para buscar issues.
3. Mapea los issues a `Task`.

**Reglas aplicables**:

- R008 - Bloqueos.
- Configuración de **Estados bloqueantes**.

**Salida**: `Task[]` bloqueantes.

---

## Paso 7: TempoClient obtiene worklogs de `worklogDate`

**Componente**: `TempoClient`.

**Entrada**: `worklogDate` y `AgentConfig`.

**Proceso**:

1. Autentica contra `https://api.tempo.io`.
2. Consulta `GET /4/worklogs` con `from` y `to` igual a `worklogDate`.
3. Maneja paginación.
4. Filtra worklogs del usuario autenticado.
5. Convierte cada worklog a `TimeEntry`.

**Reglas aplicables**:

- R001 - Trabajo realizado.

**Salida**: `TimeEntry[]`.

---

## Paso 8: JiraClient resuelve `issue.id` -> `Task`

**Componente**: `JiraClient`.

**Entrada**: `Set<string>` con `issue.id`s extraídos de `TimeEntry[]`.

**Proceso**:

1. Agrupa los `issue.id`s únicos.
2. Invoca el MCP de Atlassian para obtener `key` y `summary` de cada uno (batch con `id in (...)` o `get_jira_issue` individual).
3. Construye `Map<string, Task>`.

**Reglas aplicables**:

- R004 - Información mostrada: `[KEY] Título`.
- Principios del agente: no inventar tareas.

**Salida**: `Map<string, Task>`.

---

## Paso 9: ActivityBuilder produce `CollectedActivity`

**Componente**: `ActivityCollector`.

**Entrada**: respuestas de los clients.

**Proceso**:

1. Agrupa `meetings`, `activeTasks`, `blockedTasks`, `worklogs` y `resolvedTasks`.
2. No modifica, filtra ni ordena datos.

**Salida**: `CollectedActivity`.

---

## Paso 10: DailyBuilder construye `Daily`

**Componente**: `DailyBuilder`.

**Entrada**: `CollectedActivity` y `AgentConfig`.

**Proceso**:

### 10.1 Construir `workDone`

1. Para cada `TimeEntry`, busca `Task` en `resolvedTasks` usando `issue.id`.
2. Agrupa `TimeEntry` por `task.key`.
3. Deduplica: cada `Task` aparece una sola vez.
4. Ordena las tareas por el `startedAt` del primer `TimeEntry` de cada una.
5. Aplica R004: la tarea se representa con `key` y `title`.

**Reglas aplicables**:

- R001 - Trabajo realizado.
- R002 - Eliminar duplicados.
- R003 - Orden del trabajo realizado.
- R004 - Información mostrada.

### 10.2 Construir `planned`

1. Toma `activeTasks`.
2. Toma `meetings`.
3. Aplica exclusión de reuniones según `agent-config.yaml`.
4. Crea `PlannedItem`:
   - Tareas activas: `kind: 'task'`, `task`.
   - Reuniones: `kind: 'meeting'`, `meeting`.

**Reglas aplicables**:

- R005 - Trabajo planificado.
- R006 - Reuniones del día.
- R007 - Exclusión de reuniones.

### 10.3 Construir `blockers`

1. Usa directamente `blockedTasks`.

**Reglas aplicables**:

- R008 - Bloqueos.

### 10.4 Construir `Daily`

```text
Daily {
  date: targetDate
  previousBusinessDay: worklogDate
  workDone: Task[]
  planned: PlannedItem[]
  blockers: Task[]
}
```

**Salida**: `Daily`.

---

## Paso 11: DailyValidator valida `Daily`

**Componente**: `DailyValidator`.

**Entrada**: `Daily` y `AgentConfig`.

**Responsabilidad**:

- Garantizar que `Daily` es consistente antes de formatear.
- Detectar errores que violen `DAILY_RULES.md`.

**Validaciones mínimas**:

1. Cada `Task` tiene `id`, `key` y `title` válidos.
2. No existen tareas duplicadas dentro de `workDone`, `planned` o `blockers`.
3. Cada `TimeEntry` tiene una tarea resuelta.
4. Ninguna tarea fue inventada (se puede trazar hasta una fuente de datos).
5. `workDone` no contiene tareas con estados de término (Done, Closed, Completed) según config.
6. Las reuniones excluidas no están presentes en `planned`.
7. Cumple con R002, R003, R004, R005, R006, R007 y R008.

**Reglas aplicables**:

- Todas las reglas de consistencia de `DAILY_RULES.md`.
- Reglas de exclusión: no inventar, no duplicar, no mostrar estados finales.

**Salida**: `Daily` válida o error de validación.

---

## Paso 12: OutputFormatter genera el texto final

**Componente**: `OutputFormatter`.

**Entrada**: `Daily` válida.

**Proceso**:

1. Genera la sección `*¿En qué trabajaste en tu anterior día de trabajo?*`:
   - Si `workDone` está vacío: `Sin actividad registrada.`
   - Si no: lista `- [KEY] Título` en el orden de `Daily.workDone`.
2. Genera la sección `*¿En qué planeas trabajar hoy?*`:
   - Lista tareas activas como `- [KEY] Título`.
   - Lista reuniones como `- [SESIONES] Nombre de la reunión`.
   - Si no hay tareas, muestra solo reuniones.
   - Si no hay nada, sección vacía.
3. Genera la sección `*¿Tienes algún bloqueo?*`:
   - Si `blockers` está vacío: `No`
   - Si no: lista `- [KEY] Título`.

**Reglas aplicables**:

- Formato exacto de salida.
- No agregar encabezados, introducciones, conclusiones, explicaciones ni emojis.
- Casos especiales: sin worklogs, sin reuniones, sin tareas activas, sin bloqueos.

**Salida**: texto final de la Daily.

---

## Paso 13: Engine recibe y retorna el resultado

**Componente**: `Engine`.

**Entrada**: texto final de `OutputFormatter`.

**Proceso**:

1. Recibe el string.
2. Lo devuelve a `Entrypoint`.

**Salida**: texto de la Daily.

---

## Paso 14: Entrypoint presenta la Daily

**Componente**: `Entrypoint`.

**Entrada**: texto final.

**Proceso**:

1. Muestra el texto sin modificarlo.
2. No agrega texto adicional.

**Reglas aplicables**:

- Formato de salida exacto.
- No inventar ni agregar contenido.

---

## Diagrama de secuencia v2

```text
Usuario
  │ "Generame la daily de hoy"
  ▼
Entrypoint
  │ determina targetDate = hoy
  ▼
Engine
  │ crea DailyRequest { targetDate, worklogDate }
  ▼
ActivityCollector
  ├─► CalendarClient.getMeetings(targetDate)            → Meeting[]
  ├─► JiraClient.getActiveTasks(config)                 → Task[]
  ├─► JiraClient.getBlockedTasks(config)                → Task[]
  └─► TempoClient.getWorklogs(worklogDate, config)      → TimeEntry[]
  │
  │ (resuelve issue.id -> Task vía JiraClient)
  │
  ▼
CollectedActivity
  │
  ▼
DailyBuilder
  │ aplica reglas de negocio
  ▼
Daily
  │
  ▼
DailyValidator
  │ valida consistencia y reglas
  ▼
Daily válida
  │
  ▼
OutputFormatter
  ▼
Engine
  ▼
Entrypoint
  ▼
Usuario
```

---

## Mapeo de reglas por componente

| Componente                   | Reglas aplicadas                                                        |
| ---------------------------- | ----------------------------------------------------------------------- |
| `Engine`                     | Definición de Último día hábil.                                         |
| `CalendarClient`             | R006 (obtención de reuniones del día).                                  |
| `JiraClient.getActiveTasks`  | R005, Estados activos.                                                  |
| `JiraClient.getBlockedTasks` | R008, Estados bloqueantes.                                              |
| `TempoClient`                | R001.                                                                   |
| `JiraClient.resolveIssueIds` | R004, Principio de no inventar.                                         |
| `DailyBuilder`               | R001, R002, R003, R004, R005, R006, R007, R008.                         |
| `DailyValidator`             | R002, R004, R007, principios de no inventar, no duplicar, consistencia. |
| `OutputFormatter`            | Formato exacto, casos especiales.                                       |
